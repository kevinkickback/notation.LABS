use std::{
    fs::{self, File},
    io,
    path::{Path, PathBuf},
    process::Command,
    thread,
    time::{Duration, Instant},
};

const READER: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/electron-profile-reader"));

pub struct CapturedProfile {
    pub archive: File,
    pub workspace: tempfile::TempDir,
}

pub fn available() -> bool {
    !READER.is_empty()
}

#[cfg(windows)]
pub fn roaming_directory() -> io::Result<PathBuf> {
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .ok_or_else(|| io::Error::other("Windows roaming application data is unavailable"))
}

pub fn source(config: &Path) -> io::Result<Option<PathBuf>> {
    let mut sources = Vec::new();
    for profile in ["Notation Labs", "notation-labs"] {
        let source = config
            .join(profile)
            .join("IndexedDB/file__0.indexeddb.leveldb");
        match fs::symlink_metadata(&source) {
            Ok(_) => {
                if !sources.contains(&source) {
                    sources.push(source);
                }
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => (),
            Err(error) => return Err(error),
        }
    }
    if sources.len() > 1 {
        return Err(io::Error::other("More than one Electron library was found"));
    }
    Ok(sources.pop())
}

pub fn capture(config: &Path) -> io::Result<Option<CapturedProfile>> {
    if !available() {
        return Ok(None);
    }
    #[cfg(unix)]
    if unsafe { libc::getuid() } == 0 || unsafe { libc::getuid() } != unsafe { libc::geteuid() } {
        return Err(io::Error::other(
            "Open Notation Labs as your usual desktop user",
        ));
    }
    let Some(source) = source(config)? else {
        return Ok(None);
    };
    let workspace = tempfile::tempdir()?;
    let filename = if cfg!(windows) {
        "reader.exe"
    } else {
        "reader"
    };
    let reader = workspace.path().join(filename);
    fs::write(&reader, READER)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&reader, fs::Permissions::from_mode(0o700))?;
    }
    let archive = workspace.path().join("library.zip");
    let mut command = Command::new(&reader);
    command
        .args([source.as_os_str(), archive.as_os_str()])
        .current_dir(workspace.path())
        .env("TMP", workspace.path())
        .env("TEMP", workspace.path())
        .env("TMPDIR", workspace.path())
        .env_remove("PYTHONHOME")
        .env_remove("PYTHONPATH")
        .env_remove("LD_PRELOAD")
        .env_remove("LD_LIBRARY_PATH")
        .env_remove("DYLD_LIBRARY_PATH")
        .env_remove("DYLD_INSERT_LIBRARIES")
        .stdout(std::process::Stdio::null())
        .stderr(File::create(workspace.path().join("reader.log"))?);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let mut child = command.spawn()?;
    let deadline = Instant::now() + Duration::from_secs(600);
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err(io::Error::other("Reading the Electron library timed out"));
        }
        thread::sleep(Duration::from_millis(100));
    };
    match status.code() {
        Some(0) => Ok(Some(CapturedProfile {
            archive: File::open(archive)?,
            workspace,
        })),
        _ => Err(io::Error::other(
            "The Electron library could not be read. Close Electron, then retry the transfer.",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovers_only_the_released_electron_file_origin() {
        let config = tempfile::tempdir().unwrap();
        let indexed_db = config.path().join("notation-labs/IndexedDB");
        fs::create_dir_all(indexed_db.join("http_localhost_5173.indexeddb.leveldb")).unwrap();
        assert!(source(config.path()).unwrap().is_none());

        let released = indexed_db.join("file__0.indexeddb.leveldb");
        fs::create_dir(&released).unwrap();
        assert_eq!(source(config.path()).unwrap(), Some(released));

        fs::create_dir_all(
            config
                .path()
                .join("Notation Labs/IndexedDB/file__0.indexeddb.leveldb"),
        )
        .unwrap();
        assert!(source(config.path()).is_err());
    }
}
