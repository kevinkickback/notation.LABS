use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    sync::Mutex,
};
use tauri::Manager;

#[derive(Default)]
pub struct WindowsHandoff(Mutex<Option<(File, Option<tempfile::TempDir>)>>);

#[tauri::command]
pub async fn open_windows_handoff(app: tauri::AppHandle) -> Result<Option<u64>, String> {
    tauri::async_runtime::spawn_blocking(move || open_handoff(&app))
        .await
        .map_err(|_| "The Electron transfer could not start")?
}

fn open_handoff(app: &tauri::AppHandle) -> Result<Option<u64>, String> {
    let state = app.state::<WindowsHandoff>();
    // An explicit snapshot belongs to the running Electron bridge. Direct
    // migrations, including Windows verification with an empty ID, read disk.
    let staged_snapshot = app
        .state::<crate::Verification>()
        .0
        .as_ref()
        .is_some_and(|id| !id.is_empty());
    if crate::electron_profile::available() && !staged_snapshot {
        #[cfg(windows)]
        let config =
            crate::electron_profile::roaming_directory().map_err(|error| error.to_string())?;
        #[cfg(not(windows))]
        let config = app.path().config_dir().map_err(|error| error.to_string())?;
        if let Some(capture) =
            crate::electron_profile::capture(&config).map_err(|error| error.to_string())?
        {
            let length = capture
                .archive
                .metadata()
                .map_err(|error| error.to_string())?
                .len();
            *state.0.lock().map_err(|_| "Transfer is unavailable")? =
                Some((capture.archive, Some(capture.workspace)));
            return Ok(Some(length));
        }
        return Ok(None);
    }
    #[cfg(target_os = "windows")]
    {
        use std::{fs::OpenOptions, io::ErrorKind, os::windows::fs::OpenOptionsExt, path::PathBuf};

        let app_data = std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .filter(|path| path.is_absolute())
            .ok_or("Windows app data is unavailable")?;
        let directory = app_data.join("notation-labs-tauri-handoff");
        let path = directory.join("library.zip");
        let mut opened = state.0.lock().map_err(|_| "Transfer is unavailable")?;
        // Hold a read-only handle without write or delete sharing during import.
        let file = match OpenOptions::new().read(true).share_mode(1).open(path) {
            Ok(file) => file,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(_) => return Err("The Electron transfer archive could not be opened".into()),
        };
        let metadata = file
            .metadata()
            .map_err(|_| "Transfer archive is unavailable")?;
        if !metadata.is_file() || metadata.len() == 0 || metadata.len() > (1u64 << 53) - 1 {
            return Err("Transfer archive has an invalid size".into());
        }
        let length = metadata.len();
        *opened = Some((file, None));
        Ok(Some(length))
    }
    #[cfg(any(target_os = "linux", target_os = "macos"))]
    {
        use std::{
            fs::OpenOptions,
            io::ErrorKind,
            os::unix::fs::{MetadataExt, OpenOptionsExt},
            path::PathBuf,
        };
        let home = || {
            std::env::var_os("HOME")
                .map(PathBuf::from)
                .filter(|path| path.is_absolute())
        };
        #[cfg(target_os = "linux")]
        let data = std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .filter(|path| path.is_absolute())
            .or_else(|| home().map(|path| path.join(".local/share")));
        #[cfg(target_os = "macos")]
        let data = home().map(|path| path.join("Library/Application Support"));
        let directory = data
            .ok_or("Desktop app data is unavailable")?
            .join("notation-labs-tauri-handoff");
        let metadata = match std::fs::symlink_metadata(&directory) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(_) => return Err("The desktop transfer directory could not be opened".into()),
        };
        // No user files are read by root, and other users cannot write the handoff directory.
        let uid = unsafe { libc::getuid() };
        if uid == 0
            || uid != unsafe { libc::geteuid() }
            || !metadata.is_dir()
            || metadata.uid() != uid
            || metadata.mode() & 0o077 != 0
        {
            return Err("The desktop transfer directory is not private".into());
        }
        let file = match OpenOptions::new()
            .read(true)
            .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
            .open(directory.join("library.zip"))
        {
            Ok(file) => file,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(_) => return Err("The Electron transfer archive could not be opened".into()),
        };
        let metadata = file
            .metadata()
            .map_err(|_| "Transfer archive is unavailable")?;
        if !metadata.is_file()
            || metadata.uid() != uid
            || metadata.len() == 0
            || metadata.len() > (1u64 << 53) - 1
        {
            return Err("Transfer archive has invalid ownership or size".into());
        }
        *state.0.lock().map_err(|_| "Transfer is unavailable")? = Some((file, None));
        Ok(Some(metadata.len()))
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    {
        let _ = state;
        Ok(None)
    }
}

#[tauri::command]
pub fn read_windows_handoff(
    offset: u64,
    length: usize,
    state: tauri::State<'_, WindowsHandoff>,
) -> Result<tauri::ipc::Response, String> {
    if length == 0 || length > 1024 * 1024 {
        return Err("Invalid transfer read size".into());
    }
    let mut opened = state.0.lock().map_err(|_| "Transfer is unavailable")?;
    let (file, _) = opened.as_mut().ok_or("Transfer is not open")?;
    let size = file
        .metadata()
        .map_err(|_| "Transfer archive is unavailable")?
        .len();
    if offset > size || length as u64 > size - offset {
        return Err("Invalid transfer offset".into());
    }
    let mut bytes = vec![0; length];
    file.seek(SeekFrom::Start(offset))
        .and_then(|_| file.read_exact(&mut bytes))
        .map_err(|_| "The transfer archive could not be read")?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub fn close_windows_handoff(state: tauri::State<'_, WindowsHandoff>) -> Result<(), String> {
    *state.0.lock().map_err(|_| "Transfer is unavailable")? = None;
    Ok(())
}
