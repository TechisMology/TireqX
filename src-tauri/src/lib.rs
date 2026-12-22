mod commands;
mod db;
mod models;

use db::{init_db, DbState};
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;

            let conn = init_db(&app_data_dir)?;
            app.manage(DbState(std::sync::Mutex::new(conn)));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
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
