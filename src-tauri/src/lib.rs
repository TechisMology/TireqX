pub mod adapter;
pub mod app_window;
pub mod commands;
pub mod control;
pub mod core;
pub mod mcp;
pub mod window_state;

pub use core::{cookies, crypto, db, models};

use crypto::{CryptoState, SecretCipher};
use db::{encrypt_legacy_plaintext_secrets, init_db, DbState};
use std::sync::{Arc, Mutex};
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

            let cipher = Arc::new(SecretCipher::load_or_create(&app_data_dir).map_err(|e| {
                eprintln!("[TireqX] Encryption initialization error: {e}");
                e
            })?);
            let conn = init_db(&app_data_dir).map_err(|e| {
                eprintln!("[TireqX] Database initialization error: {e}");
                e
            })?;
            encrypt_legacy_plaintext_secrets(&conn, &cipher).map_err(|e| {
                eprintln!("[TireqX] Secret migration error: {e}");
                e
            })?;

            let db = Arc::new(Mutex::new(conn));
            app.manage(CryptoState(cipher.clone()));
            app.manage(app_window::PendingSends::default());
            app.manage(DbState(db.clone()));

            // Initialize MCP live bridge from CLI `--control <port>` or saved user preference.
            let mcp_control = app_window::McpControlState::initialize(
                app.handle().clone(),
                app_data_dir.clone(),
                db,
                cipher,
                control_port,
            );
            app.manage(mcp_control);

            if let Some(window) = app.get_webview_window("main") {
                if let Some(icon) = app.default_window_icon().cloned() {
                    let _ = window.set_icon(icon);
                }
                window_state::attach_window_state(&window, app_data_dir);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_window::complete_bridge_send,
            app_window::get_mcp_bridge_status,
            app_window::update_mcp_bridge_config,
            commands::http::send_http_request,
            commands::storage::get_collections,
            commands::storage::create_collection,
            commands::storage::rename_collection,
            commands::storage::delete_collection,
            commands::storage::create_folder,
            commands::storage::rename_folder,
            commands::storage::delete_folder,
            commands::storage::save_request,
            commands::storage::rename_request,
            commands::storage::delete_request,
            commands::storage::get_environments,
            commands::storage::save_environment,
            commands::storage::set_active_environment,
            commands::storage::delete_environment,
            commands::storage::get_global_variables,
            commands::storage::save_global_variables,
            commands::storage::get_history,
            commands::storage::clear_history,
            commands::storage::get_cookies,
            commands::storage::save_cookie,
            commands::storage::delete_cookie,
            commands::storage::clear_cookies,
            commands::storage::save_export_file,
            commands::storage::get_storage_info,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
