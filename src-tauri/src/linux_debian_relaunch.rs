use std::{
    fs,
    io::{self, Write},
    os::{
        fd::{AsRawFd, FromRawFd, OwnedFd},
        unix::{fs::FileTypeExt, process::CommandExt},
    },
    path::Path,
    process::Command,
    time::{Duration, Instant},
};

const INSTALLED: &str = "/usr/bin/notation-labs-tauri";
const LEGACY: &str = "/opt/Notation Labs/notation-labs";
const RETAINED: &str = "/opt/Notation Labs/notation-labs-electron";
const READY_FD: libc::c_int = 3;

pub fn handle_electron_restart() -> io::Result<()> {
    let mut args = std::env::args_os();
    let launcher = args.next();
    let mut args = args.peekable();
    if !args.peek().is_some_and(|arg| arg == "--type=relauncher") {
        // Keep the Electron desktop entry usable while its package is retained.
        if launcher.as_deref().is_some_and(|path| {
            path == LEGACY || path == "/usr/bin/notation-labs" || path == "notation-labs"
        }) && unsafe { libc::getuid() } != 0
            && std::env::current_exe()? == Path::new(INSTALLED)
            && fs::symlink_metadata(RETAINED).is_ok_and(|info| info.is_file())
        {
            let error = Command::new(RETAINED).arg0(LEGACY).args(args).exec();
            if error.kind() != io::ErrorKind::NotFound {
                return Err(error);
            }
        }
        return Ok(());
    }
    args.next();
    let valid = args.next().is_some_and(|arg| arg == "--no-sandbox")
        && args.next().is_some_and(|arg| arg == "---")
        && args.next().is_some_and(|arg| {
            arg == LEGACY
                || arg == INSTALLED
                || arg == "/usr/bin/notation-labs"
                || arg == "notation-labs"
        });
    if !valid
        || unsafe { libc::getuid() } == 0
        || std::env::current_exe()? != Path::new(INSTALLED)
        || !fs::metadata("/proc/self/fd/3")?.file_type().is_fifo()
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "Unrecognized Electron restart request",
        ));
    }

    // Electron waits for a NUL on fd 3 before exiting. Keep a descriptor to
    // the old process so Tauri never opens its still-locked profile.
    let parent = unsafe { libc::getppid() };
    if parent <= 1 {
        return Err(io::ErrorKind::NotConnected.into());
    }
    let pidfd = unsafe { libc::syscall(libc::SYS_pidfd_open, parent, 0) };
    if pidfd < 0 {
        return Err(io::Error::last_os_error());
    }
    let pidfd = unsafe { OwnedFd::from_raw_fd(pidfd as libc::c_int) };
    if unsafe { libc::getppid() } != parent {
        return Err(io::ErrorKind::NotConnected.into());
    }
    let mut ready = unsafe { fs::File::from_raw_fd(READY_FD) };
    ready.write_all(b"\0")?;
    drop(ready);

    let deadline = Instant::now() + Duration::from_secs(120);
    let mut poll = libc::pollfd {
        fd: pidfd.as_raw_fd(),
        events: libc::POLLIN,
        revents: 0,
    };
    loop {
        let timeout = deadline.saturating_duration_since(Instant::now());
        let result = unsafe { libc::poll(&mut poll, 1, timeout.as_millis() as i32) };
        if result > 0 && poll.revents & (libc::POLLIN | libc::POLLHUP) != 0 {
            return Err(Command::new(INSTALLED).exec());
        }
        if result >= 0 {
            return Err(io::ErrorKind::TimedOut.into());
        }
        let error = io::Error::last_os_error();
        if error.kind() != io::ErrorKind::Interrupted {
            return Err(error);
        }
    }
}
