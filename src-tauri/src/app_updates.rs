use serde::Serialize;
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
#[cfg(unix)]
use tauri::Manager;
use tauri::{
    async_runtime,
    ipc::Channel,
    utils::{config::BundleType, platform::bundle_type},
    AppHandle, State, Url,
};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio_util::sync::CancellationToken;

const RELEASES: &str = "/kevinkickback/notation.LABS/releases/";
const MAX_UPDATE_BYTES: usize = 256 * 1024 * 1024;
const BUSY: &str = "An update is already in progress.";

#[derive(Default)]
pub struct AppUpdates {
    offer: async_runtime::Mutex<Option<Offer>>,
    download: Mutex<Option<CancellationToken>>,
    pub installing: AtomicBool,
}

struct Offer {
    update: Update,
    bytes: Option<Arc<Vec<u8>>>,
}

#[derive(Serialize)]
pub struct UpdateInfo {
    version: String,
    notes: Option<String>,
}

#[derive(Serialize, Clone)]
pub struct Progress {
    transferred: usize,
    total: Option<u64>,
}

fn target(
    os: &str,
    arch: &str,
    package: Option<BundleType>,
    shared_windows: bool,
) -> Option<(&'static str, &'static str)> {
    match (os, arch, package) {
        ("windows", "x86_64", _) if shared_windows => {
            Some(("windows-x86_64-nsis", "-win-x64-setup.exe"))
        }
        ("linux", "x86_64", Some(BundleType::AppImage)) => {
            Some(("linux-x86_64-appimage", "-linux-x64.AppImage"))
        }
        ("linux", "x86_64", Some(BundleType::Deb)) => {
            Some(("linux-x86_64-deb", "-linux-x64.deb"))
        }
        ("macos", "aarch64", Some(BundleType::App)) => {
            Some(("darwin-aarch64-app", "-mac-universal.app.tar.gz"))
        }
        ("macos", "x86_64", Some(BundleType::App)) => {
            Some(("darwin-x86_64-app", "-mac-universal.app.tar.gz"))
        }
        _ => None,
    }
}

fn secure_host(url: &Url) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
}

fn release_url(url: &Url) -> bool {
    secure_host(url) && url.host_str() == Some("github.com") && url.path().starts_with(RELEASES)
}

fn correct_asset(url: &Url, version: &str, suffix: &str) -> bool {
    release_url(url)
        && url.path() == format!("{RELEASES}download/v{version}/Notation-Labs-{version}{suffix}")
        && url.query().is_none()
        && url.fragment().is_none()
}

fn release_client(builder: reqwest::ClientBuilder) -> reqwest::ClientBuilder {
    builder.redirect(reqwest::redirect::Policy::custom(|attempt| {
        let url = attempt.url();
        if attempt.previous().len() < 5
            && (release_url(url)
                || (secure_host(url)
                    && url.host_str() == Some("release-assets.githubusercontent.com")))
        {
            attempt.follow()
        } else {
            attempt.error("Unexpected update redirect")
        }
    }))
}

#[tauri::command]
pub async fn check_native_update(
    app: AppHandle,
    state: State<'_, AppUpdates>,
) -> Result<Option<UpdateInfo>, &'static str> {
    let identifier = app.config().identifier.as_str();
    let key = option_env!("NOTATION_UPDATER_PUBLIC_KEY").filter(|key| !key.trim().is_empty());
    let shared_windows = cfg!(all(windows, feature = "windows-transition"))
        && std::env::current_exe()
            .ok()
            .and_then(|exe| exe.file_name().map(|name| name == "Notation Labs.exe"))
            .unwrap_or(false);
    let Some(((target, suffix), key)) = target(
        std::env::consts::OS,
        std::env::consts::ARCH,
        bundle_type(),
        shared_windows,
    )
    .zip(key)
    .filter(|_| {
        !tauri::is_dev()
            && matches!(
                identifier,
                "com.notationlabs.app" | "com.notationlabs.tauri"
            )
    }) else {
        return Err("Native updates are unavailable for this build.");
    };
    let mut offer = state.offer.try_lock().map_err(|_| BUSY)?;
    let builder = app
        .updater_builder()
        .target(target)
        .pubkey(key.trim())
        .timeout(Duration::from_secs(20))
        .configure_client(release_client)
        .on_before_exit(|| {});
    #[cfg(windows)]
    let builder = builder
        .restart_after_install(false)
        .clear_installer_args()
        .installer_args(["/R"]);
    let next = builder
        .build()
        .map_err(|_| "The updater could not start.")?
        .check()
        .await
        .map_err(|_| "Could not check for updates.")?;
    let Some(update) = next else {
        *offer = None;
        return Ok(None);
    };
    if !correct_asset(&update.download_url, &update.version, suffix) {
        *offer = None;
        return Err("The update package does not match this installation.");
    }
    let info = UpdateInfo {
        version: update.version.clone(),
        notes: update.body.clone(),
    };
    *offer = Some(Offer {
        update,
        bytes: None,
    });
    Ok(Some(info))
}

async fn download(update: &Update, progress: Channel<Progress>) -> Result<Vec<u8>, &'static str> {
    let failed = "Could not download the update.";
    let size_limit = "The update exceeds the supported download size.";
    let client = release_client(reqwest::Client::builder())
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|_| failed)?;
    let mut response = client
        .get(update.download_url.clone())
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(|_| failed)?;
    let total = response.content_length();
    if total.is_some_and(|size| size > MAX_UPDATE_BYTES as u64) {
        return Err(size_limit);
    }
    let mut bytes = Vec::new();
    let mut reported = 0;
    while let Some(chunk) = response.chunk().await.map_err(|_| failed)? {
        if chunk.len() > MAX_UPDATE_BYTES - bytes.len() {
            return Err(size_limit);
        }
        bytes.extend_from_slice(&chunk);
        if bytes.len() - reported >= 256 * 1024 {
            reported = bytes.len();
            let _ = progress.send(Progress {
                transferred: reported,
                total,
            });
        }
    }
    update
        .verify(&bytes)
        .map_err(|_| "The update signature could not be verified.")?;
    Ok(bytes)
}

#[tauri::command]
pub async fn download_native_update(
    version: String,
    progress: Channel<Progress>,
    state: State<'_, AppUpdates>,
) -> Result<bool, &'static str> {
    let mut offer = state.offer.try_lock().map_err(|_| BUSY)?;
    let offer = offer
        .as_mut()
        .filter(|offer| offer.update.version == version)
        .ok_or("Check for the update again before downloading.")?;
    if offer.bytes.is_some() {
        return Ok(true);
    }
    let token = CancellationToken::new();
    *state.download.lock().map_err(|_| BUSY)? = Some(token.clone());
    let result = tokio::select! {
        biased;
        _ = token.cancelled() => Ok(None),
        result = download(&offer.update, progress) => result.map(Some),
    };
    *state.download.lock().map_err(|_| BUSY)? = None;
    offer.bytes = result?.map(Arc::new);
    Ok(offer.bytes.is_some())
}

#[tauri::command]
pub fn cancel_native_update(state: State<'_, AppUpdates>) -> bool {
    state
        .download
        .lock()
        .ok()
        .and_then(|active| active.as_ref().cloned())
        .is_some_and(|token| {
            token.cancel();
            true
        })
}

#[tauri::command]
pub async fn install_native_update(
    version: String,
    app: AppHandle,
    state: State<'_, AppUpdates>,
) -> Result<(), &'static str> {
    #[cfg(target_os = "linux")]
    if bundle_type() == Some(BundleType::Deb)
        && crate::linux_debian_cleanup::elevation_is_restricted()
    {
        return Err(
            "Close Notation Labs and reopen it from the app menu before installing this update.",
        );
    }
    let offer = state.offer.try_lock().map_err(|_| BUSY)?;
    let valid = offer
        .as_ref()
        .filter(|offer| offer.update.version == version)
        .and_then(|offer| Some((offer.update.clone(), offer.bytes.clone()?)))
        .ok_or("Download the update before installing it.")?;
    // The bridge passes a one-shot verification flag and closes its readiness
    // pipe after acceptance. A successor must start with neither.
    #[cfg(unix)]
    let clean_restart = if app.state::<crate::Verification>().0.is_some() {
        Some(
            tauri::process::current_binary(&app.env())
                .map_err(|_| "Could not find the executable for the updated app.")?,
        )
    } else {
        None
    };
    state.installing.store(true, Ordering::Release);
    let result = async_runtime::spawn_blocking(move || valid.0.install(valid.1.as_slice())).await;
    state.installing.store(false, Ordering::Release);
    match result {
        Ok(Ok(())) => {
            #[cfg(unix)]
            if let Some(executable) = clean_restart {
                use std::process::{Command, Stdio};
                Command::new(executable)
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()
                    .map_err(|_| "The update installed. Reopen Notation Labs from the app menu.")?;
                app.exit(0);
                return Ok(());
            }
            app.restart()
        }
        _ => Err("Could not install the verified update."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routes_packages_and_preserves_the_windows_transition_installation_type() {
        assert_eq!(
            target("linux", "x86_64", Some(BundleType::Deb), false)
                .unwrap()
                .0,
            "linux-x86_64-deb"
        );
        assert_eq!(
            target("linux", "x86_64", Some(BundleType::AppImage), false)
                .unwrap()
                .0,
            "linux-x86_64-appimage"
        );
        assert!(target("windows", "x86_64", None, false).is_none());
        assert!(target("windows", "x86_64", None, true).is_some());
        assert!(target("macos", "aarch64", Some(BundleType::App), false).is_some());
    }

    #[test]
    fn accepts_only_the_release_asset_for_the_requested_version_and_package() {
        let url = Url::parse("https://github.com/kevinkickback/notation.LABS/releases/download/v1.10.0/Notation-Labs-1.10.0-linux-x64.deb").unwrap();
        assert!(correct_asset(&url, "1.10.0", "-linux-x64.deb"));
        assert!(!correct_asset(&url, "1.10.1", "-linux-x64.deb"));
        assert!(!correct_asset(&url, "1.10.0", "-linux-x64.AppImage"));
    }
}
