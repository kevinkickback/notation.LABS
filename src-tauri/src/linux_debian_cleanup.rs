use gio::glib::{
    self,
    variant::{ObjectPath, ToVariant},
};
use std::{
    env, fs, io,
    path::Path,
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};

const NATIVE: &str = "/usr/bin/notation-labs-tauri";
const LEGACY: &str = "/opt/Notation Labs/notation-labs";
const RETAINED: &str = "/opt/Notation Labs/notation-labs-electron";
const LEGACY_PACKAGE: &str = "notation-labs";
const NATIVE_PACKAGE: &str = "notation-labs-tauri";
const REMOVE_FLAG: &str = "--remove-migrated-electron";
const PACKAGE_KIT: &str = "org.freedesktop.PackageKit";
const TRANSACTION: &str = "org.freedesktop.PackageKit.Transaction";

pub fn elevation_is_restricted() -> bool {
    unsafe { libc::prctl(libc::PR_GET_NO_NEW_PRIVS, 0, 0, 0, 0) == 1 }
}

fn diversion_owner() -> io::Result<String> {
    let output = Command::new("/usr/bin/dpkg-divert")
        .env_clear()
        .args(["--listpackage", LEGACY])
        .output()?;
    if !output.status.success() {
        return Err(io::Error::other(
            "Could not inspect the Electron installation",
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

fn check_electron_can_be_removed() -> io::Result<()> {
    if fs::read_link(LEGACY)? != Path::new(NATIVE) {
        return Err(io::Error::other("The Electron launcher has changed"));
    }
    for process in fs::read_dir("/proc")? {
        if let Ok(image) = fs::read_link(process?.path().join("exe")) {
            let image = image.to_string_lossy();
            let image = image.strip_suffix(" (deleted)").unwrap_or(&image);
            if matches!(image, LEGACY | RETAINED) {
                return Err(io::Error::other("Close Electron before removing it"));
            }
        }
    }
    Ok(())
}

pub fn ask_to_remove_electron() -> io::Result<()> {
    use tauri::utils::{config::BundleType, platform::bundle_type};
    if bundle_type() != Some(BundleType::Deb)
        || env::current_exe()? != Path::new(NATIVE)
        || diversion_owner()? != NATIVE_PACKAGE
    {
        return Ok(());
    }
    let Some(package_id) = installed_electron_id()? else {
        return Ok(());
    };
    check_electron_can_be_removed()?;
    // Electron's relaunch process can inherit no_new_privs. PackageKit runs
    // the removal under the system's package-manager authorization policy.
    if elevation_is_restricted() {
        return remove_with_packagekit(package_id);
    }
    if Command::new("/usr/bin/pkexec")
        .args([NATIVE, REMOVE_FLAG])
        .status()?
        .success()
    {
        Ok(())
    } else {
        Err(io::Error::other("Electron could not be removed"))
    }
}

fn installed_electron_id() -> io::Result<Option<String>> {
    let output = Command::new("/usr/bin/dpkg-query")
        .env_clear()
        .args([
            "-W",
            "-f=${db:Status-Status}\n${Version}\n${Architecture}",
            LEGACY_PACKAGE,
        ])
        .output()?;
    if !output.status.success() {
        return Ok(None);
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let mut fields = text.lines();
    match (fields.next(), fields.next(), fields.next()) {
        (Some("installed"), Some(version), Some(arch)) => {
            Ok(Some(format!("{LEGACY_PACKAGE};{version};{arch};installed")))
        }
        (Some("installed"), _, _) => Err(io::Error::other(
            "Could not identify the installed Electron package",
        )),
        _ => Ok(None),
    }
}

fn remove_with_packagekit(package_id: String) -> io::Result<()> {
    fn bus_error(error: glib::Error) -> io::Error {
        io::Error::other(error.to_string())
    }

    let context = glib::MainContext::new();
    context
        .with_thread_default(|| {
            let bus = gio::bus_get_sync(gio::BusType::System, None::<&gio::Cancellable>)
                .map_err(bus_error)?;
            let transaction = bus
                .call_sync(
                    Some(PACKAGE_KIT),
                    "/org/freedesktop/PackageKit",
                    PACKAGE_KIT,
                    "CreateTransaction",
                    None,
                    None,
                    gio::DBusCallFlags::NONE,
                    20_000,
                    None::<&gio::Cancellable>,
                )
                .map_err(bus_error)?
                .get::<(ObjectPath,)>()
                .ok_or_else(|| io::Error::other("PackageKit did not create a removal transaction"))?
                .0;
            let call = |method, parameters: &glib::Variant| {
                bus.call_sync(
                    Some(PACKAGE_KIT),
                    transaction.as_str(),
                    TRANSACTION,
                    method,
                    Some(parameters),
                    None,
                    gio::DBusCallFlags::ALLOW_INTERACTIVE_AUTHORIZATION,
                    180_000,
                    None::<&gio::Cancellable>,
                )
                .map_err(bus_error)
            };
            let main_loop = glib::MainLoop::new(Some(&context), false);
            let signal_loop = main_loop.clone();
            let success = Arc::new(AtomicBool::new(false));
            let signal_success = success.clone();
            let _subscription = bus.subscribe_to_signal(
                Some(PACKAGE_KIT),
                Some(TRANSACTION),
                Some("Finished"),
                Some(transaction.as_str()),
                None,
                gio::DBusSignalFlags::NONE,
                move |signal| {
                    signal_success.store(
                        signal
                            .parameters
                            .get::<(u32, u32)>()
                            .is_some_and(|(result, _)| result == 1),
                        Ordering::Release,
                    );
                    signal_loop.quit();
                },
            );
            call("SetHints", &(vec!["interactive=true"],).to_variant())?;
            // Remove just Electron, with dependency removal and autoremove disabled.
            call(
                "RemovePackages",
                &(0u64, vec![package_id], false, false).to_variant(),
            )?;
            let timeout_loop = main_loop.clone();
            let timeout = glib::timeout_source_new(
                Duration::from_secs(240),
                None,
                glib::Priority::DEFAULT,
                move || {
                    timeout_loop.quit();
                    glib::ControlFlow::Break
                },
            );
            timeout.attach(Some(&context));
            main_loop.run();
            timeout.destroy();
            if success.load(Ordering::Acquire) && installed_electron_id()?.is_none() {
                Ok(())
            } else {
                Err(io::Error::other("PackageKit did not remove Electron"))
            }
        })
        .map_err(|error| io::Error::other(error.to_string()))?
}

pub fn cleanup_requested() -> bool {
    env::args_os().nth(1).is_some_and(|arg| arg == REMOVE_FLAG)
}

pub fn remove_electron() -> io::Result<()> {
    if env::args_os().len() != 2
        || unsafe { libc::geteuid() } != 0
        || !env::var("PKEXEC_UID")
            .ok()
            .and_then(|uid| uid.parse::<u32>().ok())
            .is_some_and(|uid| uid > 0)
        || env::current_exe()? != Path::new(NATIVE)
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    if diversion_owner()? != NATIVE_PACKAGE {
        return Ok(());
    }
    check_electron_can_be_removed()?;
    // Keep user data and package configuration by removing the package without
    // purging it. Debian removes the retained executable through its diversion.
    if !Command::new("/usr/bin/dpkg")
        .env_clear()
        .env("PATH", "/usr/sbin:/usr/bin:/sbin:/bin")
        .current_dir("/")
        .args(["--remove", LEGACY_PACKAGE])
        .status()?
        .success()
    {
        return Err(io::Error::other("Debian could not remove Electron"));
    }
    if fs::symlink_metadata(RETAINED).is_ok() {
        return Err(io::Error::other(
            "Debian retained the old Electron executable",
        ));
    }
    // Leave the launcher in place until the package manager accepts the
    // removal. No backup or profile is ever part of this operation.
    if !Command::new("/usr/bin/dpkg-divert")
        .env_clear()
        .args([
            "--package",
            NATIVE_PACKAGE,
            "--remove",
            "--no-rename",
            "--divert",
            RETAINED,
            LEGACY,
        ])
        .status()?
        .success()
    {
        return Err(io::Error::other(
            "Could not clear the Electron launcher diversion",
        ));
    }
    match fs::read_link(LEGACY) {
        Ok(target) if target == Path::new(NATIVE) => fs::remove_file(LEGACY),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        _ => Err(io::Error::other("The Electron launcher has changed")),
    }
}
