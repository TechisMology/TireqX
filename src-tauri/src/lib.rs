pub mod app_window;
pub mod commands;
pub mod control;
pub mod crypto;
pub mod db;
pub mod mcp;
pub mod models;

use crypto::{CryptoState, SecretCipher};
use db::{encrypt_legacy_plaintext_secrets, init_db, DbState};
use tauri::Manager;

/// Initializes the SQLite database, loads the AES-256-GCM cipher, configures the main window icon, and runs the Tauri app.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let control_port = control::control_port(std::env::args().skip(1)).unwrap_or_else(|e| {
        eprintln!("[TireqX] {e}");
        std::process::exit(2);
    });

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;

            let cipher = SecretCipher::load_or_create(&app_data_dir).map_err(|e| {
                eprintln!("[TireqX] Encryption initialization error: {e}");
                e
            })?;
            let conn = init_db(&app_data_dir).map_err(|e| {
                eprintln!("[TireqX] Database initialization error: {e}");
                e
            })?;
            encrypt_legacy_plaintext_secrets(&conn, &cipher).map_err(|e| {
                eprintln!("[TireqX] Secret migration error: {e}");
                e
            })?;

            app.manage(CryptoState(cipher));
            app.manage(app_window::PendingSends::default());
            app.manage(DbState(std::sync::Mutex::new(conn)));

            // The app stays usable without the bridge, for example when the port is taken.
            if let Some(port) = control_port {
                match app_window::start_control(app.handle().clone(), app_data_dir, port) {
                    Ok(()) => eprintln!("[TireqX] Control channel ready on 127.0.0.1:{port}"),
                    Err(e) => eprintln!("[TireqX] {e}"),
                }
            }

            if let (Some(window), Some(icon)) = (
                app.get_webview_window("main"),
                app.default_window_icon().cloned(),
            ) {
                let _ = window.set_icon(icon);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_window::complete_bridge_send,
            commands::http::send_http_request,
            commands::storage::get_collections,
            commands::storage::create_collection,
            commands::storage::rename_collection,
            commands::storage::delete_collection,
            commands::storage::save_request,
            commands::storage::rename_request,
            commands::storage::delete_request,
            commands::storage::get_environments,
            commands::storage::save_environment,
            commands::storage::set_active_environment,
            commands::storage::delete_environment,
            commands::storage::get_history,
            commands::storage::clear_history,
            commands::storage::save_export_file,
            commands::storage::get_storage_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
