mod commands;
mod device;
mod discovery;
mod persistence;
mod protocol;
mod network;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::DiscoverySessionState::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("UBNT-Discovery-2026"));
            let database = persistence::DatabaseState::new(data_dir.join("ubnt-discovery-2026.sqlite3"));
            if let Some(warning) = database.startup_warning() {
                eprintln!("[UBNT Discovery] Histórico local indisponível no startup: {warning}");
            }
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::discover_devices,
            commands::stop_discovery,
            commands::send_native_notification,
            commands::list_network_interfaces,
            commands::get_network_diagnostics,
            commands::probe_device_services,
            commands::list_monitoring_samples,
            commands::prune_monitoring_samples,
            commands::list_stored_devices,
            commands::list_device_events,
            commands::update_device_annotation,
            commands::get_inventory_summary,
            commands::get_storage_info,
            commands::clear_device_history,
            commands::prune_device_history,
            commands::create_inventory_snapshot,
            commands::list_inventory_snapshots,
            commands::compare_inventory_snapshots,
            commands::delete_inventory_snapshot,
            commands::list_audit_entries,
            commands::open_device_panel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running UBNT Discovery 2026");
}
