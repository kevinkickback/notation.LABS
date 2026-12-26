use std::{
    env,
    ffi::OsStr,
    fs::{self, File, OpenOptions},
    io::{self, BufReader, Read},
    os::windows::{ffi::OsStrExt, fs::MetadataExt},
    path::{Path, PathBuf},
    process::{Child, Command, ExitStatus},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use windows_sys::Win32::Storage::FileSystem::{
    MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
};

const BRIDGE: &str = include_str!("../../electron/windows-handoff-bridge.txt");
const APP_EXE: &str = "Notation Labs.exe";
const RECOVERY_EXE: &str = "Notation Labs Electron Recovery.exe";
// Leave time for the profile reader's ten-minute limit and the WebView import.
const HANDOFF_PROCESS_TIMEOUT: Duration = Duration::from_secs(15 * 60);

pub fn root(identifier: &str) -> io::Result<PathBuf> {
    env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .map(|path| path.join(identifier).join("windows-transition"))
        .ok_or_else(|| io::Error::other("Windows local app data is unavailable"))
}

pub fn profile(root: &Path, verification: Option<&OsStr>) -> io::Result<PathBuf> {
    if let Some(name) = verification {
        let name = name.to_str().unwrap_or_default();
        if !name.starts_with("stage-")
            || !name
                .bytes()
                .all(|b| b.is_ascii_digit() || b == b'-' || b.is_ascii_lowercase())
        {
            return Err(io::Error::other("Invalid verification profile"));
        }
        let staged = root.join(name);
        if !staged.is_dir() {
            return Err(io::Error::other("Verification profile is missing"));
        }
        Ok(staged.join("webview"))
    } else {
        Ok(root.join("webview"))
    }
}

pub fn install(root: &Path, target: &Path) -> io::Result<()> {
    fs::create_dir_all(root)?;
    let lock = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(root.join("setup.lock"))?;
    lock.try_lock()
        .map_err(|_| io::Error::other("Another Notation Labs transition is running"))?;
    let result = install_locked(root, target, true);
    if let Err(error) = &result {
        let _ = fs::write(root.join("last-setup-error.txt"), error.to_string());
    }
    result
}

fn validate_target(target: &Path) -> io::Result<()> {
    if !target.is_absolute()
        || target.ancestors().any(|path| {
            fs::symlink_metadata(path).map_or(true, |metadata| {
                !metadata.is_dir() || metadata.file_attributes() & 0x400 != 0
            })
        })
    {
        return Err(io::Error::other(
            "The registered installation directory is not supported",
        ));
    }
    Ok(())
}

pub fn install_successor(root: &Path, target: &Path) -> io::Result<()> {
    validate_target(target)?;
    if crate::electron_profile::available() && target.join("resources/app.asar").is_file() {
        let recovery = target.join(RECOVERY_EXE);
        let installed = target.join(APP_EXE);
        if !recovery.exists() || identical(&installed, &recovery)? {
            fs::create_dir_all(root)?;
            let lock = OpenOptions::new()
                .read(true)
                .write(true)
                .create(true)
                .truncate(false)
                .open(root.join("setup.lock"))?;
            lock.try_lock()
                .map_err(|_| io::Error::other("Another Notation Labs installer is running"))?;
            return install_locked(root, target, false);
        }
    }
    install_successor_from(root, target, &env::current_exe()?)
}

fn install_successor_from(root: &Path, target: &Path, executable: &Path) -> io::Result<()> {
    validate_target(target)?;
    fs::create_dir_all(root)?;
    let lock = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(root.join("setup.lock"))?;
    lock.try_lock()
        .map_err(|_| io::Error::other("Another Notation Labs installer is running"))?;
    let installed = target.join(APP_EXE);
    if target.join("resources/app.asar").exists() {
        let recovery = target.join(RECOVERY_EXE);
        if !profile(root, None)?.is_dir()
            || !recovery.is_file()
            || identical(&installed, &recovery)?
        {
            return Err(io::Error::other(
                "Complete the Electron handoff before installing a native update",
            ));
        }
    }
    match fs::symlink_metadata(&installed) {
        Ok(metadata) if !metadata.is_file() || metadata.file_attributes() & 0x400 != 0 => {
            return Err(io::Error::other(
                "The existing app is not a regular executable",
            ))
        }
        Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
        _ => {}
    }
    let staged = target.join(format!(".notation-labs-update-{}.exe", std::process::id()));
    copy_new(executable, &staged)?;
    // The updater exits after launching Setup. Wait for Windows to release its
    // executable handle, then replace the file on the same volume.
    let mut result = replace(&staged, &installed);
    for _ in 0..40 {
        if !matches!(&result, Err(error) if matches!(error.raw_os_error(), Some(5 | 32 | 33))) {
            break;
        }
        thread::sleep(Duration::from_millis(150));
        result = replace(&staged, &installed);
    }
    if result.is_err() {
        let _ = fs::remove_file(&staged);
    } else {
        finish_electron_cleanup(root, target);
    }
    result
}

fn install_locked(root: &Path, target: &Path, use_bridge: bool) -> io::Result<()> {
    validate_target(target)?;
    let installed = target.join(APP_EXE);
    let current = env::current_exe()?;
    let active_profile = profile(root, None)?;
    let original = fs::symlink_metadata(&installed)?;
    if !original.is_file() || original.file_attributes() & 0x400 != 0 {
        return Err(io::Error::other(
            "Electron executable is not a regular file",
        ));
    }
    if active_profile.exists() {
        return if identical(&installed, &current)? {
            Ok(())
        } else {
            Err(io::Error::other(
                "A Tauri profile already exists; the Electron installation was retained",
            ))
        };
    }
    let verify = if use_bridge {
        let marker = target.join("resources/windows-handoff-bridge.txt");
        if !target.join("resources/app.asar").is_file()
            || fs::read(&marker).ok().as_deref() != Some(BRIDGE.as_bytes())
        {
            return Err(io::Error::other("The Electron bridge is missing"));
        }

        run(
            &installed,
            &[OsStr::new("--prepare-tauri-handoff")],
            "Electron capture",
        )?;
        true
    } else {
        let config = crate::electron_profile::roaming_directory()?;
        crate::electron_profile::source(&config)?.is_some()
    };
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(io::Error::other)?
        .as_nanos();
    let name = format!("stage-{}-{stamp}", std::process::id());
    let staging = root.join(&name);
    if verify {
        fs::create_dir(&staging)?;
        if let Err(error) = run(
            &current,
            &[OsStr::new("--verify-windows-transition"), OsStr::new(&name)],
            "Tauri library verification",
        ) {
            // The failed verifier only wrote to the profile created above.
            let _ = fs::remove_dir_all(&staging);
            return Err(error);
        }
    }

    let recovery = target.join(RECOVERY_EXE);
    if recovery.exists() {
        if !identical(&installed, &recovery)? {
            return Err(io::Error::other(
                "An unrelated Electron recovery executable already exists",
            ));
        }
    } else {
        copy_new(&installed, &recovery)?;
    }
    let replacement = target.join(format!(".{name}.exe"));
    copy_new(&current, &replacement)?;
    let staged_profile = staging.join("webview");
    if verify {
        if let Err(error) = move_profile(&staged_profile, &active_profile) {
            let _ = fs::remove_file(&replacement);
            return Err(error);
        }
    }

    // The installed shortcut target is the final switch. Both executables are on the same volume.
    if let Err(error) = replace(&replacement, &installed) {
        if verify {
            let _ = move_profile(&active_profile, &staged_profile);
        }
        let _ = fs::remove_file(&replacement);
        return Err(error);
    }
    let _ = fs::remove_dir(staging);
    let _ = fs::remove_file(root.join("last-setup-error.txt"));
    if !use_bridge {
        finish_electron_cleanup(root, target);
    }
    Ok(())
}

fn finish_electron_cleanup(root: &Path, target: &Path) {
    if !target.join(RECOVERY_EXE).is_file() {
        return;
    }
    // A failed migration never reaches this point. Keep the recovery marker
    // until all other files are removed so a later Setup can retry cleanup.
    let log = root.join("last-cleanup-error.txt");
    match remove_electron_files(target) {
        Ok(()) => {
            let _ = fs::remove_file(log);
        }
        Err(error) => {
            let _ = fs::write(log, error.to_string());
        }
    }
}

fn remove_electron_files(target: &Path) -> io::Result<()> {
    fn remove_file(path: &Path) -> io::Result<()> {
        match fs::symlink_metadata(path) {
            Ok(info) if info.is_file() && info.file_attributes() & 0x400 == 0 => {
                fs::remove_file(path)
            }
            Ok(_) => Err(io::Error::other(
                "Legacy installation contains an unexpected file type",
            )),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(error),
        }
    }

    for (directory, names) in [
        ("locales", "af am ar bg bn ca cs da de el en-GB en-US es-419 es et fa fi fil fr gu he hi hr hu id it ja kn ko lt lv ml mr ms nb nl pl pt-BR pt-PT ro ru sk sl sr sv sw ta te th tr uk ur vi zh-CN zh-TW"),
        ("resources", "app-update.yml elevate.exe icon.ico windows-handoff-bridge.txt app.asar"),
    ] {
        let path = target.join(directory);
        match fs::symlink_metadata(&path) {
            Ok(info) if info.is_dir() && info.file_attributes() & 0x400 == 0 => (),
            Ok(_) => return Err(io::Error::other("Legacy installation contains a redirected directory")),
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(error) => return Err(error),
        }
        for name in names.split_whitespace() {
            let file = if directory == "locales" { path.join(format!("{name}.pak")) } else { path.join(name) };
            remove_file(&file)?;
        }
        // Leave any files that aren't part of the published Electron package.
        let _ = fs::remove_dir(path);
    }
    for name in "chrome_100_percent.pak chrome_200_percent.pak d3dcompiler_47.dll dxcompiler.dll dxil.dll ffmpeg.dll icudtl.dat libEGL.dll libGLESv2.dll LICENSE.electron.txt LICENSES.chromium.html resources.pak snapshot_blob.bin v8_context_snapshot.bin vk_swiftshader_icd.json vk_swiftshader.dll vulkan-1.dll".split_whitespace() {
        remove_file(&target.join(name))?;
    }
    remove_file(&target.join(RECOVERY_EXE))
}

fn run(executable: &Path, args: &[&OsStr], description: &str) -> io::Result<()> {
    let mut child = Command::new(executable)
        .args(args)
        .env_remove("WEBVIEW2_USER_DATA_FOLDER")
        .env_remove("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS")
        .spawn()?;
    let status = wait_for_handoff_process(&mut child, HANDOFF_PROCESS_TIMEOUT, description)?;
    if !status.success() {
        return Err(io::Error::other(format!("{description} failed ({status})")));
    }
    Ok(())
}

fn wait_for_handoff_process(
    child: &mut Child,
    timeout: Duration,
    description: &str,
) -> io::Result<ExitStatus> {
    let deadline = Instant::now() + timeout;
    loop {
        if let Some(status) = child.try_wait()? {
            return Ok(status);
        }
        if Instant::now() >= deadline {
            // The child may exit between try_wait and kill. Reap it either way.
            if let Err(error) = child.kill() {
                if child.try_wait()?.is_none() {
                    return Err(io::Error::other(format!(
                        "{description} timed out and could not be stopped: {error}"
                    )));
                }
            }
            child.wait()?;
            return Err(io::Error::new(
                io::ErrorKind::TimedOut,
                format!("{description} timed out. Close Notation Labs and retry the installation."),
            ));
        }
        thread::sleep(Duration::from_millis(100));
    }
}

fn copy_new(from: &Path, to: &Path) -> io::Result<()> {
    let mut source = File::open(from)?;
    let mut destination = OpenOptions::new().write(true).create_new(true).open(to)?;
    let result = io::copy(&mut source, &mut destination).and_then(|_| destination.sync_all());
    drop(destination);
    if result.is_err() {
        let _ = fs::remove_file(to);
    }
    result
}

fn identical(left: &Path, right: &Path) -> io::Result<bool> {
    let (first, second) = (File::open(left)?, File::open(right)?);
    if first.metadata()?.len() != second.metadata()?.len() {
        return Ok(false);
    }
    let (mut first, mut second) = (BufReader::new(first), BufReader::new(second));
    let (mut a, mut b) = ([0; 8192], [0; 8192]);
    loop {
        let size = first.read(&mut a)?;
        second.read_exact(&mut b[..size])?;
        if a[..size] != b[..size] {
            return Ok(false);
        }
        if size == 0 {
            return Ok(true);
        }
    }
}

fn move_profile(from: &Path, to: &Path) -> io::Result<()> {
    for _ in 0..30 {
        match fs::rename(from, to) {
            Err(error) if matches!(error.raw_os_error(), Some(5 | 32 | 33)) => {
                thread::sleep(Duration::from_millis(150))
            }
            result => return result,
        }
    }
    fs::rename(from, to)
}

fn replace(from: &Path, to: &Path) -> io::Result<()> {
    let from: Vec<_> = from.as_os_str().encode_wide().chain([0]).collect();
    let to: Vec<_> = to.as_os_str().encode_wide().chain([0]).collect();
    // Both NUL-terminated paths remain alive for the call.
    let moved = unsafe {
        MoveFileExW(
            from.as_ptr(),
            to.as_ptr(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
        )
    };
    if moved == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

#[cfg(test)]
mod successor_tests {
    use super::*;

    #[test]
    fn stalled_handoff_process_is_stopped_and_reaped() {
        let mut child = Command::new("powershell.exe")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Start-Sleep -Seconds 30",
            ])
            .spawn()
            .unwrap();
        let error =
            wait_for_handoff_process(&mut child, Duration::from_millis(100), "Test verifier")
                .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::TimedOut);
        assert!(!child.try_wait().unwrap().unwrap().success());
    }

    #[test]
    fn native_successor_removes_electron_only_after_the_application_switch() {
        let fixture = tempfile::tempdir_in(env::current_dir().unwrap()).unwrap();
        let root = fixture.path().join("data");
        let target = fixture.path().join("install");
        let installer = fixture.path().join("new.exe");
        fs::create_dir_all(target.join("resources")).unwrap();
        fs::write(target.join("resources/app.asar"), b"Electron resources").unwrap();
        fs::write(target.join(APP_EXE), b"Electron").unwrap();
        fs::write(target.join(RECOVERY_EXE), b"Electron").unwrap();
        fs::write(target.join("resources/my-file.txt"), b"Leave this").unwrap();
        fs::write(&installer, b"New Tauri").unwrap();
        let webview = profile(&root, None).unwrap();
        fs::create_dir_all(&webview).unwrap();
        fs::write(webview.join("library"), b"Migrated test library").unwrap();

        assert!(install_successor_from(&root, &target, &installer).is_err());
        assert_eq!(fs::read(target.join(APP_EXE)).unwrap(), b"Electron");
        assert_eq!(fs::read(target.join(RECOVERY_EXE)).unwrap(), b"Electron");
        assert!(target.join("resources/app.asar").is_file());
        fs::write(target.join(APP_EXE), b"Previous Tauri").unwrap();
        install_successor_from(&root, &target, &installer).unwrap();

        assert_eq!(fs::read(target.join(APP_EXE)).unwrap(), b"New Tauri");
        assert!(!target.join(RECOVERY_EXE).exists());
        assert!(!target.join("resources/app.asar").exists());
        assert_eq!(
            fs::read(target.join("resources/my-file.txt")).unwrap(),
            b"Leave this"
        );
        assert_eq!(
            fs::read(webview.join("library")).unwrap(),
            b"Migrated test library"
        );
    }
}
