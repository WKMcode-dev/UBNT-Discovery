use crate::{
    device::{DiscoveryResult, LocalInterface},
    discovery::{self, ScanOptions},
    persistence::{
        AuditEntry, DatabaseState, DeviceAnnotationInput, DeviceEvent, InventorySummary, MonitoringSample, SnapshotDiff,
        SnapshotSummary, StorageInfo, StoredDevice,
    },
    network::{self, InterfaceDiagnostic, ServiceProbeResult},
};
use std::{
    collections::{BTreeMap, BTreeSet},
    net::Ipv4Addr,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Emitter;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

/// Runtime allow-list derived exclusively from the most recent successful scan.
/// The renderer cannot use the opener command as a generic URL launcher.
#[derive(Default)]
pub struct DiscoverySessionState {
    discovered_ips: Mutex<BTreeSet<Ipv4Addr>>,
    device_ips: Mutex<BTreeMap<String, BTreeSet<Ipv4Addr>>>,
    scan_cancel: Mutex<Option<Arc<AtomicBool>>>,
}

impl DiscoverySessionState {
    fn replace_from_result(&self, result: &DiscoveryResult) {
        let mut next = BTreeSet::new();
        let mut by_device = BTreeMap::<String, BTreeSet<Ipv4Addr>>::new();
        for device in &result.devices {
            let entry = by_device.entry(device.id.clone()).or_default();
            if let Ok(ip) = device.primary_ip.parse::<Ipv4Addr>() {
                next.insert(ip);
                entry.insert(ip);
            }
            if let Ok(ip) = device.source_ip.parse::<Ipv4Addr>() {
                next.insert(ip);
                entry.insert(ip);
            }
            for address in &device.addresses {
                if let Ok(ip) = address.ip.parse::<Ipv4Addr>() {
                    next.insert(ip);
                    entry.insert(ip);
                }
            }
        }

        if let Ok(mut current) = self.discovered_ips.lock() {
            *current = next;
        }
        if let Ok(mut current) = self.device_ips.lock() {
            *current = by_device;
        }
    }

    fn contains(&self, ip: &Ipv4Addr) -> Result<bool, String> {
        self.discovered_ips
            .lock()
            .map(|ips| ips.contains(ip))
            .map_err(|_| "Estado interno de discovery indisponível.".to_string())
    }

    fn contains_device_ip(&self, device_id: &str, ip: &Ipv4Addr) -> Result<bool, String> {
        self.device_ips
            .lock()
            .map(|devices| devices.get(device_id).is_some_and(|ips| ips.contains(ip)))
            .map_err(|_| "Estado interno de discovery indisponível.".to_string())
    }

    fn begin_scan(&self) -> Result<Arc<AtomicBool>, String> {
        let mut current = self
            .scan_cancel
            .lock()
            .map_err(|_| "Estado interno de discovery indisponível.".to_string())?;
        if current.is_some() {
            return Err("Já existe uma busca em andamento.".to_string());
        }
        let token = Arc::new(AtomicBool::new(false));
        *current = Some(token.clone());
        Ok(token)
    }

    fn stop_scan(&self) -> Result<bool, String> {
        let current = self
            .scan_cancel
            .lock()
            .map_err(|_| "Estado interno de discovery indisponível.".to_string())?;
        if let Some(token) = current.as_ref() {
            token.store(true, Ordering::Relaxed);
            Ok(true)
        } else {
            Ok(false)
        }
    }

    fn finish_scan(&self) {
        if let Ok(mut current) = self.scan_cancel.lock() {
            *current = None;
        }
    }
}

#[tauri::command]
pub async fn discover_devices(
    app: tauri::AppHandle,
    options: ScanOptions,
    state: tauri::State<'_, DiscoverySessionState>,
    database: tauri::State<'_, DatabaseState>,
) -> Result<DiscoveryResult, String> {
    let cancel = state.begin_scan()?;
    let app_for_scan = app.clone();

    let scan_result = tauri::async_runtime::spawn_blocking(move || {
        discovery::scan_streaming(options, cancel, |device| {
            let _ = app_for_scan.emit("discovery-device", device);
        })
    })
    .await
    .map_err(|error| format!("Falha interna ao aguardar o scanner: {error}"));

    state.finish_scan();
    let mut result = scan_result??;
    state.replace_from_result(&result);

    let discovery_events = match database.record_discovery(&result.devices, now_ms()) {
        Ok(events) => events,
        Err(error) => {
            result
                .diagnostics
                .warnings
                .push(format!("Discovery concluído, mas o histórico local não pôde ser atualizado: {error}"));
            Vec::new()
        }
    };

    let _ = app.emit("discovery-finished", &result);
    if !discovery_events.is_empty() {
        let _ = app.emit("inventory-events", &discovery_events);
    }

    Ok(result)
}

#[tauri::command]
pub async fn stop_discovery(
    state: tauri::State<'_, DiscoverySessionState>,
) -> Result<bool, String> {
    state.stop_scan()
}

#[tauri::command]
pub async fn list_network_interfaces() -> Result<Vec<LocalInterface>, String> {
    discovery::list_interfaces()
}

#[tauri::command]
pub async fn get_network_diagnostics() -> Result<Vec<InterfaceDiagnostic>, String> {
    tauri::async_runtime::spawn_blocking(network::diagnose_interfaces)
        .await
        .map_err(|error| format!("Falha interna ao aguardar diagnóstico de interfaces: {error}"))?
}

#[tauri::command]
pub async fn probe_device_services(
    state: tauri::State<'_, DiscoverySessionState>,
    database: tauri::State<'_, DatabaseState>,
    device_id: String,
    ip: String,
    timeout_ms: u64,
) -> Result<ServiceProbeResult, String> {
    let ip = validate_local_management_ipv4(&ip)?;
    if !state.contains(&ip)? {
        return Err("Por segurança, somente um IPv4 retornado pelo último discovery real pode ser diagnosticado.".to_string());
    }
    if !state.contains_device_ip(&device_id, &ip)? {
        return Err("O IPv4 solicitado não pertence ao dispositivo informado no último discovery real.".to_string());
    }

    let device_id_for_probe = device_id.clone();
    let mut probe = tauri::async_runtime::spawn_blocking(move || {
        network::probe_device_services(device_id_for_probe, ip, timeout_ms)
    })
    .await
    .map_err(|error| format!("Falha interna ao aguardar diagnóstico TCP: {error}"))?;

    if let Err(error) = database.record_monitoring_probe(&probe) {
        probe.persistence_warning = Some(format!("Diagnóstico concluído, mas a amostra não pôde ser salva: {error}"));
    }
    let _ = database.record_audit(
        "service_probe",
        Some(&device_id),
        &format!("IPv4 {} · HTTP={} · HTTPS={}", probe.ip, probe.http.reachable, probe.https.reachable),
        now_ms(),
    );

    Ok(probe)
}

#[tauri::command]
pub async fn list_monitoring_samples(
    database: tauri::State<'_, DatabaseState>,
    device_id: String,
    limit: Option<u32>,
) -> Result<Vec<MonitoringSample>, String> {
    database.list_monitoring_samples(&device_id, limit.unwrap_or(100))
}

#[tauri::command]
pub async fn prune_monitoring_samples(
    database: tauri::State<'_, DatabaseState>,
    retention_days: u32,
) -> Result<u64, String> {
    let removed = database.prune_monitoring_samples(retention_days, now_ms())?;
    let _ = database.record_audit(
        "monitoring_pruned",
        None,
        &format!("Retenção: {retention_days} dia(s) · removidos: {removed}"),
        now_ms(),
    );
    Ok(removed)
}

#[tauri::command]
pub async fn list_stored_devices(
    database: tauri::State<'_, DatabaseState>,
) -> Result<Vec<StoredDevice>, String> {
    database.list_devices()
}

#[tauri::command]
pub async fn list_device_events(
    database: tauri::State<'_, DatabaseState>,
    device_id: Option<String>,
    limit: Option<u32>,
) -> Result<Vec<DeviceEvent>, String> {
    database.list_events(device_id.as_deref(), limit.unwrap_or(200))
}

#[tauri::command]
pub async fn update_device_annotation(
    database: tauri::State<'_, DatabaseState>,
    input: DeviceAnnotationInput,
) -> Result<StoredDevice, String> {
    let device_id = input.device_id.clone();
    let updated = database.update_annotation(input)?;
    let _ = database.record_audit(
        "annotation_updated",
        Some(&device_id),
        "Apelido, favorito, notas ou tags foram atualizados.",
        now_ms(),
    );
    Ok(updated)
}

#[tauri::command]
pub async fn get_inventory_summary(
    database: tauri::State<'_, DatabaseState>,
) -> Result<InventorySummary, String> {
    database.summary(now_ms())
}

#[tauri::command]
pub async fn get_storage_info(
    database: tauri::State<'_, DatabaseState>,
) -> Result<StorageInfo, String> {
    database.storage_info()
}

#[tauri::command]
pub async fn clear_device_history(
    database: tauri::State<'_, DatabaseState>,
) -> Result<u64, String> {
    let removed = database.clear_history()?;
    let _ = database.record_audit("history_cleared", None, &format!("Eventos removidos: {removed}"), now_ms());
    Ok(removed)
}

#[tauri::command]
pub async fn prune_device_history(
    database: tauri::State<'_, DatabaseState>,
    retention_days: u32,
) -> Result<u64, String> {
    let removed = database.prune_history(retention_days, now_ms())?;
    let _ = database.record_audit(
        "history_pruned",
        None,
        &format!("Retenção: {retention_days} dia(s) · removidos: {removed}"),
        now_ms(),
    );
    Ok(removed)
}

#[tauri::command]
pub async fn create_inventory_snapshot(
    database: tauri::State<'_, DatabaseState>,
    name: Option<String>,
) -> Result<SnapshotSummary, String> {
    let snapshot = database.create_snapshot(name.as_deref(), now_ms())?;
    let _ = database.record_audit(
        "snapshot_created",
        None,
        &format!("Snapshot #{} · {} dispositivo(s)", snapshot.id, snapshot.device_count),
        now_ms(),
    );
    Ok(snapshot)
}

#[tauri::command]
pub async fn list_inventory_snapshots(
    database: tauri::State<'_, DatabaseState>,
    limit: Option<u32>,
) -> Result<Vec<SnapshotSummary>, String> {
    database.list_snapshots(limit.unwrap_or(50))
}

#[tauri::command]
pub async fn compare_inventory_snapshots(
    database: tauri::State<'_, DatabaseState>,
    left_id: i64,
    right_id: i64,
) -> Result<SnapshotDiff, String> {
    let diff = database.compare_snapshots(left_id, right_id)?;
    let _ = database.record_audit(
        "snapshot_compared",
        None,
        &format!("Snapshots #{} → #{}", left_id, right_id),
        now_ms(),
    );
    Ok(diff)
}

#[tauri::command]
pub async fn delete_inventory_snapshot(
    database: tauri::State<'_, DatabaseState>,
    snapshot_id: i64,
) -> Result<bool, String> {
    let deleted = database.delete_snapshot(snapshot_id)?;
    if deleted {
        let _ = database.record_audit(
            "snapshot_deleted",
            None,
            &format!("Snapshot removido: #{snapshot_id}"),
            now_ms(),
        );
    }
    Ok(deleted)
}

#[tauri::command]
pub async fn list_audit_entries(
    database: tauri::State<'_, DatabaseState>,
    limit: Option<u32>,
) -> Result<Vec<AuditEntry>, String> {
    database.list_audit_entries(limit.unwrap_or(200))
}

#[tauri::command]
pub async fn send_native_notification(
    app: tauri::AppHandle,
    title: String,
    body: String,
) -> Result<bool, String> {
    let title = sanitize_notification_text(&title, 80);
    let body = sanitize_notification_text(&body, 240);
    if title.is_empty() || body.is_empty() {
        return Err("Notificação vazia ou inválida.".to_string());
    }

    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|error| format!("Falha ao enviar notificação nativa: {error}"))?;
    Ok(true)
}

fn sanitize_notification_text(value: &str, limit: usize) -> String {
    value
        .chars()
        .filter(|character| !character.is_control() || *character == ' ')
        .take(limit)
        .collect::<String>()
        .trim()
        .to_string()
}

#[tauri::command]
pub async fn open_device_panel(
    app: tauri::AppHandle,
    state: tauri::State<'_, DiscoverySessionState>,
    database: tauri::State<'_, DatabaseState>,
    ip: String,
    protocol: Option<String>,
) -> Result<(), String> {
    let ip = validate_local_management_ipv4(&ip)?;
    if !state.contains(&ip)? {
        return Err("Por segurança, o painel só pode ser aberto para um IPv4 retornado pelo último discovery real.".to_string());
    }

    let protocol = validate_panel_protocol(protocol.as_deref())?;
    let url = format!("{protocol}://{ip}");

    app.opener()
        .open_url(url.clone(), None::<&str>)
        .map_err(|error| format!("Falha ao abrir o navegador padrão: {error}"))?;
    let _ = database.record_audit("open_panel", None, &format!("Painel aberto: {url}"), now_ms());
    Ok(())
}

fn validate_panel_protocol(protocol: Option<&str>) -> Result<&'static str, String> {
    match protocol.unwrap_or("http") {
        "http" => Ok("http"),
        "https" => Ok("https"),
        _ => Err("Protocolo do painel inválido. Somente HTTP ou HTTPS são aceitos.".to_string()),
    }
}

fn validate_local_management_ipv4(value: &str) -> Result<Ipv4Addr, String> {
    let ip: Ipv4Addr = value
        .parse()
        .map_err(|_| "Endereço IPv4 inválido.".to_string())?;

    let allowed = ip.is_private() || ip.is_link_local();
    if !allowed || ip.is_unspecified() || ip.is_broadcast() || ip.is_loopback() || ip.is_multicast() {
        return Err("Por segurança, somente IPv4 privado ou link-local descoberto na rede local pode ser aberto.".to_string());
    }

    Ok(ip)
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::device::{DeviceAddress, UbntDevice};

    #[test]
    fn panel_protocol_is_allowlisted() {
        assert_eq!(validate_panel_protocol(None).unwrap(), "http");
        assert_eq!(validate_panel_protocol(Some("http")).unwrap(), "http");
        assert_eq!(validate_panel_protocol(Some("https")).unwrap(), "https");
        for invalid in ["file", "javascript", "data", "ftp", "HTTP", "http://x"] {
            assert!(validate_panel_protocol(Some(invalid)).is_err(), "{invalid} must be rejected");
        }
    }

    #[test]
    fn combinatorial_management_ip_policy() {
        let cases = [
            ("192.168.15.6", true),
            ("192.168.50.20", true),
            ("192.168.1.254", true),
            ("169.254.50.21", true),
            ("127.0.0.1", false),
            ("0.0.0.0", false),
            ("255.255.255.255", false),
            ("224.0.0.1", false),
            ("8.8.8.8", false),
            ("1.1.1.1", false),
            ("not-an-ip", false),
        ];

        for (ip, expected) in cases {
            assert_eq!(validate_local_management_ipv4(ip).is_ok(), expected, "policy mismatch for {ip}");
        }
    }

    #[test]
    fn notification_text_is_bounded_and_removes_control_characters() {
        let input = "  Nova\nantenna\t".to_string() + &"x".repeat(120);
        let sanitized = sanitize_notification_text(&input, 32);

        assert!(!sanitized.is_empty());
        assert!(sanitized.chars().count() <= 32);
        assert!(!sanitized.chars().any(char::is_control));
        assert!(!sanitized.starts_with(' '));
        assert!(!sanitized.ends_with(' '));
    }

    #[test]
    fn session_allowlist_is_replaced_by_real_scan_results() {
        let state = DiscoverySessionState::default();
        let mut result = DiscoveryResult { devices: Vec::new(), diagnostics: Default::default() };
        result.devices.push(UbntDevice {
            id: "02:11:22:33:44:55".to_string(),
            protocol_version: 1,
            primary_ip: "192.168.50.20".to_string(),
            source_ip: "192.168.50.20".to_string(),
            mac: "02:11:22:33:44:55".to_string(),
            hostname: None,
            product: None,
            platform: None,
            firmware: None,
            essid: None,
            wireless_mode: None,
            uptime_seconds: None,
            addresses: vec![DeviceAddress { mac: "02:11:22:33:44:55".to_string(), ip: "169.254.50.21".to_string() }],
            interface_name: "Ethernet".to_string(),
            observed_via: vec!["Ethernet".to_string()],
            response_count: 1,
            last_seen_ms: 0,
        });

        state.replace_from_result(&result);
        assert!(state.contains(&Ipv4Addr::new(192, 168, 50, 20)).unwrap());
        assert!(state.contains(&Ipv4Addr::new(169, 254, 50, 21)).unwrap());
        assert!(!state.contains(&Ipv4Addr::new(10, 0, 0, 1)).unwrap());
        assert!(state.contains_device_ip("02:11:22:33:44:55", &Ipv4Addr::new(192, 168, 50, 20)).unwrap());
        assert!(state.contains_device_ip("02:11:22:33:44:55", &Ipv4Addr::new(169, 254, 50, 21)).unwrap());
        assert!(!state.contains_device_ip("AA:BB:CC:DD:EE:FF", &Ipv4Addr::new(192, 168, 50, 20)).unwrap());

        state.replace_from_result(&DiscoveryResult { devices: Vec::new(), diagnostics: Default::default() });
        assert!(!state.contains(&Ipv4Addr::new(192, 168, 50, 20)).unwrap());
        assert!(!state.contains_device_ip("02:11:22:33:44:55", &Ipv4Addr::new(192, 168, 50, 20)).unwrap());
    }
}
