#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{webview::NewWindowResponse, Manager};

mod app_updates;
mod electron_profile;
#[cfg(target_os = "linux")]
mod linux_debian_cleanup;
#[cfg(target_os = "linux")]
mod linux_debian_relaunch;
mod windows_handoff;
#[cfg(all(windows, feature = "windows-transition"))]
mod windows_transition;

struct Verification(Option<String>, AtomicBool);

fn is_external_web_link(url: &tauri::Url) -> bool {
    url.scheme() == "https"
        && url.host_str().is_some_and(|host| host != "tauri.localhost")
        && url.username().is_empty()
        && url.password().is_none()
}

fn is_youtube_demo(url: &tauri::Url) -> bool {
    is_external_web_link(url)
        && url.host_str() == Some("www.youtube-nocookie.com")
        && url.port().is_none()
        && url.path().strip_prefix("/embed/").is_some_and(|id| {
            id.len() == 11
                && id
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
        })
}

#[tauri::command]
async fn cleanup_migrated_electron() -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        return tauri::async_runtime::spawn_blocking(linux_debian_cleanup::ask_to_remove_electron)
            .await
            .map_err(|error| error.to_string())?
            .map_err(|error| error.to_string());
    }
    #[cfg(not(target_os = "linux"))]
    Ok(())
}

#[tauri::command]
fn desktop_transition_verification(mode: tauri::State<'_, Verification>) -> Option<String> {
    mode.0.clone()
}

#[tauri::command]
fn finish_desktop_transition_verification(
    app: tauri::AppHandle,
    mode: tauri::State<'_, Verification>,
    success: bool,
    error: Option<String>,
) -> Result<(), String> {
    if let Some(_snapshot_id) = &mode.0 {
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        if success {
            use std::io::Write;
            use tauri::Manager;
            mode.1.store(false, Ordering::Release);
            app.get_webview_window("main")
                .ok_or("Missing main window")?
                .show()
                .map_err(|err| err.to_string())?;
            let _ = app
                .get_webview_window("main")
                .and_then(|window| window.set_focus().ok());
            let mut output = std::io::stdout().lock();
            writeln!(output, "notation-labs-ready:{_snapshot_id}")
                .and_then(|_| output.flush())
                .map_err(|err| err.to_string())?;
            return Ok(());
        }
        #[cfg(any(target_os = "linux", target_os = "macos"))]
        if let Some(error) = &error {
            eprintln!("Library transfer: {error}");
        }
        #[cfg(all(windows, feature = "windows-transition"))]
        if let Some(error) = error {
            if let Ok(root) = windows_transition::root(&app.config().identifier) {
                let _ = std::fs::write(
                    root.join("last-verification-error.txt"),
                    error.chars().take(512).collect::<String>(),
                );
            }
        }
        #[cfg(not(all(windows, feature = "windows-transition")))]
        let _ = error;
        app.exit(if success { 0 } else { 1 });
    }
    Ok(())
}

fn main() {
    #[cfg(target_os = "linux")]
    if linux_debian_cleanup::cleanup_requested() {
        if let Err(error) = linux_debian_cleanup::remove_electron() {
            eprintln!("{error}");
            std::process::exit(1);
        }
        return;
    }
    #[cfg(target_os = "linux")]
    if let Err(error) = linux_debian_relaunch::handle_electron_restart() {
        eprintln!("Could not restart Notation Labs after the update: {error}");
        std::process::exit(1);
    }
    let context = tauri::generate_context!();
    #[cfg(all(windows, feature = "windows-transition"))]
    let (data_directory, verification) = {
        use std::{ffi::OsStr, path::Path};
        let mut args = std::env::args_os().skip(1);
        let action = args.next();
        let root = windows_transition::root(&context.config().identifier)
            .expect("Windows local application data is unavailable");
        if action.as_deref() == Some(OsStr::new("--install-windows-transition")) {
            let result = args
                .next()
                .ok_or_else(|| std::io::Error::other("Missing installation directory"))
                .and_then(|directory| windows_transition::install(&root, Path::new(&directory)));
            if let Err(error) = &result {
                eprintln!("Windows transition: {error}");
            }
            std::process::exit(if result.is_ok() { 0 } else { 1 });
        }
        if action.as_deref() == Some(OsStr::new("--install-windows-successor")) {
            let result = args
                .next()
                .ok_or_else(|| std::io::Error::other("Missing installation directory"))
                .and_then(|directory| {
                    windows_transition::install_successor(&root, Path::new(&directory))
                });
            if let Err(error) = &result {
                let _ = std::fs::write(root.join("last-update-error.txt"), error.to_string());
            }
            std::process::exit(if result.is_ok() { 0 } else { 1 });
        }
        let verifying = action.as_deref() == Some(OsStr::new("--verify-windows-transition"));
        let stage = if verifying {
            Some(args.next().expect("Missing verification profile"))
        } else {
            None
        };
        (
            windows_transition::profile(&root, stage.as_deref())
                .expect("Invalid Windows transition profile"),
            verifying.then(String::new),
        )
    };
    #[cfg(any(target_os = "linux", target_os = "macos"))]
    let verification = {
        let mut args = std::env::args().skip(1);
        let flag = if cfg!(target_os = "macos") {
            "--verify-macos-transition"
        } else {
            "--verify-linux-transition"
        };
        if args.next().as_deref() == Some(flag) {
            let snapshot = args.next().filter(|value| {
                value.len() == 36
                    && value
                        .bytes()
                        .all(|byte| byte.is_ascii_hexdigit() || byte == b'-')
            });
            if snapshot.is_none() {
                std::process::exit(1);
            }
            snapshot
        } else {
            None
        }
    };
    #[cfg(not(any(
        all(windows, feature = "windows-transition"),
        target_os = "linux",
        target_os = "macos"
    )))]
    let verification = None;
    let verifying = verification.is_some();

    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(app_updates::AppUpdates::default())
        .manage(Verification(verification, AtomicBool::new(verifying)))
        .manage(windows_handoff::WindowsHandoff::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window
                    .state::<app_updates::AppUpdates>()
                    .installing
                    .load(Ordering::Acquire)
                {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            windows_handoff::open_windows_handoff,
            windows_handoff::read_windows_handoff,
            windows_handoff::close_windows_handoff,
            desktop_transition_verification,
            finish_desktop_transition_verification,
            cleanup_migrated_electron,
            app_updates::check_native_update,
            app_updates::download_native_update,
            app_updates::cancel_native_update,
            app_updates::install_native_update,
        ])
        .setup(move |app| {
            let config = &app.config().app.windows[0];
            let dev_origin = app.config().build.dev_url.as_ref().map(|url| url.origin());
            let window = tauri::WebviewWindowBuilder::from_config(app, config)?.visible(!verifying);
            #[cfg(all(windows, feature = "windows-transition"))]
            let window = window.data_directory(data_directory);
            #[cfg(target_os = "macos")]
            let window = window.on_download(|_, event| {
                if let tauri::webview::DownloadEvent::Requested { url, destination } = event {
                    return url.scheme() == "blob"
                        && (url.path().starts_with("tauri://localhost/")
                            || url.path().starts_with("null/"))
                        && destination
                            .extension()
                            .is_some_and(|extension| extension == "zip" || extension == "json");
                }
                true
            });
            let handle = app.handle().clone();
            window
                .on_navigation(move |url| {
                    if cfg!(all(debug_assertions, not(feature = "custom-protocol")))
                        && dev_origin.as_ref() == Some(&url.origin())
                    {
                        return true;
                    }

                    let (scheme, host) = if cfg!(target_os = "windows") {
                        ("https", "tauri.localhost")
                    } else {
                        ("tauri", "localhost")
                    };
                    (url.scheme() == scheme && url.host_str() == Some(host) && url.port().is_none())
                        || is_youtube_demo(url)
                })
                .on_new_window(move |url, _| {
                    if !handle.state::<Verification>().1.load(Ordering::Acquire)
                        && is_external_web_link(&url)
                    {
                        if let Err(error) = open::that_detached(url.as_str()) {
                            eprintln!("Could not open the link in the system browser: {error}");
                        }
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .build(context)
        .expect("could not start notation.LABS")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if app
                    .state::<app_updates::AppUpdates>()
                    .installing
                    .load(Ordering::Acquire)
                {
                    api.prevent_exit();
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_external_https_links_without_credentials() {
        let allowed = |url| is_external_web_link(&tauri::Url::parse(url).unwrap());
        assert!(allowed("https://github.com/kevinkickback/notation.LABS"));
        assert!(!allowed("https://tauri.localhost/"));
        assert!(!allowed("https://user:secret@example.org/"));
        assert!(!allowed("http://example.org/"));
        assert!(!allowed("file:///tmp/example.html"));
    }

    #[test]
    fn allows_the_exact_privacy_enhanced_youtube_embed_path() {
        let allowed = |url| is_youtube_demo(&tauri::Url::parse(url).unwrap());
        assert!(allowed(
            "https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?autoplay=1"
        ));
        assert!(!allowed(
            "https://www.youtube-nocookie.com/watch?v=M7lc1UVf-VE"
        ));
        assert!(!allowed(
            "https://www.youtube-nocookie.com/embed/M7lc1UVf-VE/other"
        ));
        assert!(!allowed("https://example.org/embed/M7lc1UVf-VE"));
    }
}
