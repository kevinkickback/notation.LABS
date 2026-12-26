fn main() {
    let reader = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap())
        .join("electron-profile-reader");
    println!("cargo:rerun-if-env-changed=NOTATION_PROFILE_READER");
    if let Some(source) = std::env::var_os("NOTATION_PROFILE_READER") {
        println!(
            "cargo:rerun-if-changed={}",
            std::path::Path::new(&source).display()
        );
        std::fs::copy(source, reader).expect("could not embed the Electron profile reader");
    } else {
        std::fs::write(reader, []).expect("could not write the empty development reader");
    }
    let manifest = tauri_build::AppManifest::new().commands(&[
        "open_windows_handoff",
        "read_windows_handoff",
        "close_windows_handoff",
        "desktop_transition_verification",
        "finish_desktop_transition_verification",
        "cleanup_migrated_electron",
        "check_native_update",
        "download_native_update",
        "cancel_native_update",
        "install_native_update",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("could not build Tauri command permissions");
}
