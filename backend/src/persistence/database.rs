use super::{
    AuditEntry, DeviceAnnotationInput, DeviceEvent, InventorySummary, ModelCount, MonitoringSample, SnapshotChange,
    SnapshotDevice, SnapshotDiff, SnapshotSummary, StorageInfo, StoredAddress, StoredDevice,
};
use crate::{device::UbntDevice, network::ServiceProbeResult};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use std::{collections::{BTreeMap, BTreeSet}, path::PathBuf};

const SCHEMA_VERSION: u32 = 3;
const RETURNED_AFTER_MS: u64 = 5 * 60 * 1000;
const DAY_MS: u64 = 24 * 60 * 60 * 1000;
const MAX_SNAPSHOTS: u64 = 200;
const MAX_AUDIT_ENTRIES: u64 = 5_000;

#[derive(Debug, Clone)]
pub struct DatabaseState {
    path: PathBuf,
    startup_warning: Option<String>,
}

impl DatabaseState {
    pub fn new(path: PathBuf) -> Self {
        let mut state = Self { path, startup_warning: None };
        if let Err(error) = state.open() {
            state.startup_warning = Some(error);
        }
        state
    }

    pub fn startup_warning(&self) -> Option<&str> {
        self.startup_warning.as_deref()
    }

    fn open(&self) -> Result<Connection, String> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| format!("Falha ao criar diretório de dados: {error}"))?;
        }
        let conn = Connection::open(&self.path)
            .map_err(|error| format!("Falha ao abrir SQLite local: {error}"))?;
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;\nPRAGMA busy_timeout = 2500;\nPRAGMA journal_mode = WAL;\nPRAGMA synchronous = NORMAL;",
        )
        .map_err(|error| format!("Falha ao configurar SQLite: {error}"))?;
        initialize_schema(&conn)?;
        Ok(conn)
    }

    pub fn record_discovery(
        &self,
        devices: &[UbntDevice],
        observed_at_ms: u64,
    ) -> Result<Vec<DeviceEvent>, String> {
        let mut conn = self.open()?;
        let transaction = conn
            .transaction()
            .map_err(|error| format!("Falha ao iniciar transação do histórico: {error}"))?;
        let events = record_devices(&transaction, devices, observed_at_ms)
            .map_err(|error| format!("Falha ao registrar discovery no histórico: {error}"))?;
        transaction
            .commit()
            .map_err(|error| format!("Falha ao confirmar histórico local: {error}"))?;
        Ok(events)
    }

    pub fn list_devices(&self) -> Result<Vec<StoredDevice>, String> {
        let conn = self.open()?;
        query_devices(&conn).map_err(|error| format!("Falha ao consultar inventário: {error}"))
    }

    pub fn list_events(
        &self,
        device_id: Option<&str>,
        limit: u32,
    ) -> Result<Vec<DeviceEvent>, String> {
        let conn = self.open()?;
        let limit = limit.clamp(1, 500) as i64;
        let result = if let Some(device_id) = device_id.filter(|value| !value.trim().is_empty()) {
            let mut statement = conn
                .prepare(
                    "SELECT id, device_id, event_type, field_name, previous_value, new_value, timestamp_ms\n                     FROM device_events WHERE device_id = ?1\n                     ORDER BY timestamp_ms DESC, id DESC LIMIT ?2",
                )
                .map_err(db_string)?;
            let device_id = sanitize_identifier(device_id)?;
            let rows = statement
                .query_map(params![device_id, limit], map_event)
                .map_err(db_string)?;
            let events = rows
                .collect::<Result<Vec<_>, _>>()
                .map_err(db_string)?;
            events
        } else {
            let mut statement = conn
                .prepare(
                    "SELECT id, device_id, event_type, field_name, previous_value, new_value, timestamp_ms\n                     FROM device_events ORDER BY timestamp_ms DESC, id DESC LIMIT ?1",
                )
                .map_err(db_string)?;
            let rows = statement
                .query_map(params![limit], map_event)
                .map_err(db_string)?;
            let events = rows
                .collect::<Result<Vec<_>, _>>()
                .map_err(db_string)?;
            events
        };
        Ok(result)
    }

    pub fn update_annotation(
        &self,
        input: DeviceAnnotationInput,
    ) -> Result<StoredDevice, String> {
        let input = sanitize_annotation(input)?;
        let conn = self.open()?;
        let changed = conn
            .execute(
                "UPDATE devices SET alias = ?2, favorite = ?3, notes = ?4, tags_json = ?5 WHERE id = ?1",
                params![
                    input.device_id,
                    input.alias,
                    bool_to_i64(input.favorite),
                    input.notes,
                    serde_json::to_string(&input.tags).unwrap_or_else(|_| "[]".to_string()),
                ],
            )
            .map_err(db_string)?;
        if changed == 0 {
            return Err("Dispositivo não existe no inventário local.".to_string());
        }
        query_device_by_id(&conn, &input.device_id)
            .map_err(db_string)?
            .ok_or_else(|| "Dispositivo não encontrado após atualização.".to_string())
    }

    pub fn summary(&self, now_ms: u64) -> Result<InventorySummary, String> {
        let conn = self.open()?;
        let total_devices = scalar_u64(&conn, "SELECT COUNT(*) FROM devices", params![])?;
        let favorites = scalar_u64(&conn, "SELECT COUNT(*) FROM devices WHERE favorite = 1", params![])?;
        let cutoff = now_ms.saturating_sub(DAY_MS) as i64;
        let seen_last_24h = scalar_u64(
            &conn,
            "SELECT COUNT(*) FROM devices WHERE last_seen_ms >= ?1",
            params![cutoff],
        )?;
        let changed_last_24h = scalar_u64(
            &conn,
            "SELECT COUNT(DISTINCT device_id) FROM device_events WHERE timestamp_ms >= ?1",
            params![cutoff],
        )?;

        let mut statement = conn
            .prepare(
                "SELECT COALESCE(NULLIF(product, ''), NULLIF(platform, ''), 'Desconhecido') AS label, COUNT(*)\n                 FROM devices GROUP BY label ORDER BY COUNT(*) DESC, label ASC LIMIT 8",
            )
            .map_err(db_string)?;
        let model_counts = statement
            .query_map([], |row| {
                Ok(ModelCount {
                    label: row.get(0)?,
                    count: i64_to_u64(row.get::<_, i64>(1)?),
                })
            })
            .map_err(db_string)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(db_string)?;

        Ok(InventorySummary {
            generated_at_ms: now_ms,
            total_devices,
            favorites,
            seen_last_24h,
            changed_last_24h,
            model_counts,
        })
    }

    pub fn storage_info(&self) -> Result<StorageInfo, String> {
        let conn = self.open()?;
        let device_count = scalar_u64(&conn, "SELECT COUNT(*) FROM devices", params![])?;
        let event_count = scalar_u64(&conn, "SELECT COUNT(*) FROM device_events", params![])?;
        let monitoring_sample_count = scalar_u64(&conn, "SELECT COUNT(*) FROM monitoring_samples", params![])?;
        let snapshot_count = scalar_u64(&conn, "SELECT COUNT(*) FROM inventory_snapshots", params![])?;
        let audit_entry_count = scalar_u64(&conn, "SELECT COUNT(*) FROM audit_log", params![])?;
        Ok(StorageInfo {
            database_path: self.path.to_string_lossy().to_string(),
            schema_version: SCHEMA_VERSION,
            device_count,
            event_count,
            monitoring_sample_count,
            snapshot_count,
            audit_entry_count,
        })
    }

    pub fn record_monitoring_probe(&self, probe: &ServiceProbeResult) -> Result<MonitoringSample, String> {
        let device_id = sanitize_identifier(&probe.device_id)?;
        let conn = self.open()?;
        conn.execute(
            "INSERT INTO monitoring_samples (device_id, ip, service_status, http_reachable, https_reachable, best_latency_ms, checked_at_ms)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                device_id,
                probe.ip,
                probe.service_status,
                bool_to_i64(probe.http.reachable),
                bool_to_i64(probe.https.reachable),
                probe.best_latency_ms.map(|value| value as i64),
                probe.checked_at_ms as i64,
            ],
        )
        .map_err(db_string)?;

        let id = conn.last_insert_rowid();
        Ok(MonitoringSample {
            id,
            device_id: probe.device_id.clone(),
            ip: probe.ip.clone(),
            service_status: probe.service_status.clone(),
            http_reachable: probe.http.reachable,
            https_reachable: probe.https.reachable,
            best_latency_ms: probe.best_latency_ms,
            checked_at_ms: probe.checked_at_ms,
        })
    }

    pub fn list_monitoring_samples(&self, device_id: &str, limit: u32) -> Result<Vec<MonitoringSample>, String> {
        let conn = self.open()?;
        let device_id = sanitize_identifier(device_id)?;
        let limit = limit.clamp(1, 500) as i64;
        let mut statement = conn
            .prepare(
                "SELECT id, device_id, ip, service_status, http_reachable, https_reachable, best_latency_ms, checked_at_ms
                 FROM monitoring_samples WHERE device_id = ?1 ORDER BY checked_at_ms DESC, id DESC LIMIT ?2",
            )
            .map_err(db_string)?;
        let rows = statement
            .query_map(params![device_id, limit], map_monitoring_sample)
            .map_err(db_string)?;
        let samples = rows.collect::<Result<Vec<_>, _>>().map_err(db_string)?;
        Ok(samples)
    }

    pub fn prune_monitoring_samples(&self, retention_days: u32, now_ms: u64) -> Result<u64, String> {
        let days = retention_days.clamp(1, 3650) as u64;
        let cutoff = now_ms.saturating_sub(days.saturating_mul(DAY_MS));
        let conn = self.open()?;
        conn.execute(
            "DELETE FROM monitoring_samples WHERE checked_at_ms < ?1",
            params![cutoff as i64],
        )
        .map(|count| count as u64)
        .map_err(db_string)
    }

    pub fn create_snapshot(&self, name: Option<&str>, created_at_ms: u64) -> Result<SnapshotSummary, String> {
        let mut conn = self.open()?;
        let name = sanitize_snapshot_name(name, created_at_ms);
        let transaction = conn
            .transaction()
            .map_err(|error| format!("Falha ao iniciar snapshot: {error}"))?;
        let snapshot_count = transaction
            .query_row("SELECT COUNT(*) FROM inventory_snapshots", [], |row| row.get::<_, i64>(0))
            .map(i64_to_u64)
            .map_err(db_string)?;
        if snapshot_count >= MAX_SNAPSHOTS {
            return Err(format!("Limite local de {MAX_SNAPSHOTS} snapshots atingido. Exclua snapshots antigos antes de criar outro."));
        }
        let device_count = transaction
            .query_row("SELECT COUNT(*) FROM devices", [], |row| row.get::<_, i64>(0))
            .map(i64_to_u64)
            .map_err(db_string)?;

        transaction
            .execute(
                "INSERT INTO inventory_snapshots (name, created_at_ms, device_count) VALUES (?1, ?2, ?3)",
                params![name, created_at_ms as i64, device_count as i64],
            )
            .map_err(db_string)?;
        let snapshot_id = transaction.last_insert_rowid();

        transaction
            .execute(
                "INSERT INTO snapshot_devices (
                    snapshot_id, device_id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name
                 )
                 SELECT ?1, id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name FROM devices",
                params![snapshot_id],
            )
            .map_err(db_string)?;

        transaction
            .commit()
            .map_err(|error| format!("Falha ao confirmar snapshot: {error}"))?;

        Ok(SnapshotSummary {
            id: snapshot_id,
            name,
            created_at_ms,
            device_count,
        })
    }

    pub fn list_snapshots(&self, limit: u32) -> Result<Vec<SnapshotSummary>, String> {
        let conn = self.open()?;
        let limit = limit.clamp(1, 200) as i64;
        let mut statement = conn
            .prepare(
                "SELECT id, name, created_at_ms, device_count
                 FROM inventory_snapshots ORDER BY created_at_ms DESC, id DESC LIMIT ?1",
            )
            .map_err(db_string)?;
        let rows = statement
            .query_map(params![limit], map_snapshot_summary)
            .map_err(db_string)?;
        let snapshots = rows.collect::<Result<Vec<_>, _>>().map_err(db_string)?;
        Ok(snapshots)
    }

    pub fn compare_snapshots(&self, left_id: i64, right_id: i64) -> Result<SnapshotDiff, String> {
        if left_id <= 0 || right_id <= 0 || left_id == right_id {
            return Err("Selecione dois snapshots diferentes e válidos para comparar.".to_string());
        }
        let conn = self.open()?;
        let left = query_snapshot_summary(&conn, left_id)?
            .ok_or_else(|| "Snapshot inicial não encontrado.".to_string())?;
        let right = query_snapshot_summary(&conn, right_id)?
            .ok_or_else(|| "Snapshot final não encontrado.".to_string())?;
        let left_devices = query_snapshot_devices(&conn, left_id)?;
        let right_devices = query_snapshot_devices(&conn, right_id)?;

        let left_map = left_devices
            .into_iter()
            .map(|device| (device.device_id.clone(), device))
            .collect::<BTreeMap<_, _>>();
        let right_map = right_devices
            .into_iter()
            .map(|device| (device.device_id.clone(), device))
            .collect::<BTreeMap<_, _>>();

        let mut added = Vec::new();
        let mut removed = Vec::new();
        let mut changed = Vec::new();

        for (device_id, right_device) in &right_map {
            match left_map.get(device_id) {
                None => added.push(snapshot_change("added", None, Some(right_device), Vec::new())),
                Some(left_device) => {
                    let fields = changed_snapshot_fields(left_device, right_device);
                    if !fields.is_empty() {
                        changed.push(snapshot_change("changed", Some(left_device), Some(right_device), fields));
                    }
                }
            }
        }

        for (device_id, left_device) in &left_map {
            if !right_map.contains_key(device_id) {
                removed.push(snapshot_change("removed", Some(left_device), None, Vec::new()));
            }
        }

        Ok(SnapshotDiff { left, right, added, removed, changed })
    }

    pub fn delete_snapshot(&self, snapshot_id: i64) -> Result<bool, String> {
        if snapshot_id <= 0 {
            return Err("Snapshot inválido.".to_string());
        }
        let conn = self.open()?;
        conn.execute("DELETE FROM inventory_snapshots WHERE id = ?1", params![snapshot_id])
            .map(|count| count > 0)
            .map_err(db_string)
    }

    pub fn record_audit(
        &self,
        action: &str,
        device_id: Option<&str>,
        detail: &str,
        timestamp_ms: u64,
    ) -> Result<AuditEntry, String> {
        let action = sanitize_audit_action(action)?;
        let device_id = match device_id.filter(|value| !value.trim().is_empty()) {
            Some(value) => Some(sanitize_identifier(value)?),
            None => None,
        };
        let detail = sanitize_text(detail, 500, true);
        let conn = self.open()?;
        conn.execute(
            "INSERT INTO audit_log (action, device_id, detail, timestamp_ms) VALUES (?1, ?2, ?3, ?4)",
            params![action, device_id, detail, timestamp_ms as i64],
        )
        .map_err(db_string)?;
        let inserted_id = conn.last_insert_rowid();
        conn.execute(
            "DELETE FROM audit_log WHERE id NOT IN (
                SELECT id FROM audit_log ORDER BY timestamp_ms DESC, id DESC LIMIT ?1
             )",
            params![MAX_AUDIT_ENTRIES as i64],
        )
        .map_err(db_string)?;
        Ok(AuditEntry {
            id: inserted_id,
            action,
            device_id,
            detail,
            timestamp_ms,
        })
    }

    pub fn list_audit_entries(&self, limit: u32) -> Result<Vec<AuditEntry>, String> {
        let conn = self.open()?;
        let limit = limit.clamp(1, 500) as i64;
        let mut statement = conn
            .prepare(
                "SELECT id, action, device_id, detail, timestamp_ms
                 FROM audit_log ORDER BY timestamp_ms DESC, id DESC LIMIT ?1",
            )
            .map_err(db_string)?;
        let rows = statement
            .query_map(params![limit], map_audit_entry)
            .map_err(db_string)?;
        let entries = rows.collect::<Result<Vec<_>, _>>().map_err(db_string)?;
        Ok(entries)
    }

    pub fn clear_history(&self) -> Result<u64, String> {
        let conn = self.open()?;
        conn.execute("DELETE FROM device_events", [])
            .map(|count| count as u64)
            .map_err(db_string)
    }

    pub fn prune_history(&self, retention_days: u32, now_ms: u64) -> Result<u64, String> {
        let days = retention_days.clamp(1, 3650) as u64;
        let cutoff = now_ms.saturating_sub(days.saturating_mul(DAY_MS));
        let conn = self.open()?;
        conn.execute(
            "DELETE FROM device_events WHERE timestamp_ms < ?1",
            params![cutoff as i64],
        )
        .map(|count| count as u64)
        .map_err(db_string)
    }
}

fn initialize_schema(conn: &Connection) -> Result<(), String> {
    let current_version = conn
        .query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0))
        .map(i64_to_u64)
        .map_err(|error| format!("Falha ao ler versão do schema SQLite: {error}"))? as u32;

    if current_version > SCHEMA_VERSION {
        return Err(format!(
            "Banco local usa schema v{current_version}, mais novo que esta aplicação (v{SCHEMA_VERSION}). Atualize o aplicativo antes de abrir o histórico."
        ));
    }

    if current_version == 0 {
        conn.execute_batch(
            "BEGIN IMMEDIATE;\n\
             CREATE TABLE IF NOT EXISTS devices (\n\
                id TEXT PRIMARY KEY NOT NULL,\n\
                mac TEXT NOT NULL,\n\
                primary_ip TEXT NOT NULL,\n\
                source_ip TEXT NOT NULL,\n\
                hostname TEXT,\n\
                product TEXT,\n\
                platform TEXT,\n\
                firmware TEXT,\n\
                essid TEXT,\n\
                interface_name TEXT NOT NULL,\n\
                protocol_version INTEGER NOT NULL,\n\
                first_seen_ms INTEGER NOT NULL,\n\
                last_seen_ms INTEGER NOT NULL,\n\
                seen_count INTEGER NOT NULL DEFAULT 1,\n\
                favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),\n\
                alias TEXT NOT NULL DEFAULT '',\n\
                notes TEXT NOT NULL DEFAULT '',\n\
                tags_json TEXT NOT NULL DEFAULT '[]'\n\
             );\n\
             CREATE TABLE IF NOT EXISTS device_addresses (\n\
                device_id TEXT NOT NULL,\n\
                mac TEXT NOT NULL,\n\
                ip TEXT NOT NULL,\n\
                first_seen_ms INTEGER NOT NULL,\n\
                last_seen_ms INTEGER NOT NULL,\n\
                PRIMARY KEY(device_id, mac, ip),\n\
                FOREIGN KEY(device_id) REFERENCES devices(id) ON DELETE CASCADE\n\
             );\n\
             CREATE TABLE IF NOT EXISTS device_events (\n\
                id INTEGER PRIMARY KEY AUTOINCREMENT,\n\
                device_id TEXT NOT NULL,\n\
                event_type TEXT NOT NULL,\n\
                field_name TEXT,\n\
                previous_value TEXT,\n\
                new_value TEXT,\n\
                timestamp_ms INTEGER NOT NULL,\n\
                FOREIGN KEY(device_id) REFERENCES devices(id) ON DELETE CASCADE\n\
             );\n\
             CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen_ms DESC);\n\
             CREATE INDEX IF NOT EXISTS idx_events_timestamp ON device_events(timestamp_ms DESC);\n\
             CREATE INDEX IF NOT EXISTS idx_events_device ON device_events(device_id, timestamp_ms DESC);\n\
             PRAGMA user_version = 1;\n\
             COMMIT;",
        )
        .map_err(|error| format!("Falha ao aplicar migração SQLite v1: {error}"))?;
    }

    let version_after_v1 = conn
        .query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0))
        .map(i64_to_u64)
        .map_err(|error| format!("Falha ao reler versão do schema SQLite: {error}"))? as u32;

    if version_after_v1 < 2 {
        conn.execute_batch(
            "BEGIN IMMEDIATE;
             CREATE TABLE IF NOT EXISTS monitoring_samples (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                ip TEXT NOT NULL,
                service_status TEXT NOT NULL,
                http_reachable INTEGER NOT NULL CHECK(http_reachable IN (0,1)),
                https_reachable INTEGER NOT NULL CHECK(https_reachable IN (0,1)),
                best_latency_ms INTEGER,
                checked_at_ms INTEGER NOT NULL,
                FOREIGN KEY(device_id) REFERENCES devices(id) ON DELETE CASCADE
             );
             CREATE INDEX IF NOT EXISTS idx_monitoring_device ON monitoring_samples(device_id, checked_at_ms DESC);
             CREATE INDEX IF NOT EXISTS idx_monitoring_checked ON monitoring_samples(checked_at_ms DESC);
             PRAGMA user_version = 2;
             COMMIT;",
        )
        .map_err(|error| format!("Falha ao aplicar migração SQLite v2: {error}"))?;
    }

    let version_after_v2 = conn
        .query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0))
        .map(i64_to_u64)
        .map_err(|error| format!("Falha ao reler versão do schema SQLite: {error}"))? as u32;

    if version_after_v2 < 3 {
        conn.execute_batch(
            "BEGIN IMMEDIATE;
             CREATE TABLE IF NOT EXISTS inventory_snapshots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                created_at_ms INTEGER NOT NULL,
                device_count INTEGER NOT NULL
             );
             CREATE TABLE IF NOT EXISTS snapshot_devices (
                snapshot_id INTEGER NOT NULL,
                device_id TEXT NOT NULL,
                mac TEXT NOT NULL,
                primary_ip TEXT NOT NULL,
                hostname TEXT,
                product TEXT,
                platform TEXT,
                firmware TEXT,
                essid TEXT,
                interface_name TEXT NOT NULL,
                PRIMARY KEY(snapshot_id, device_id),
                FOREIGN KEY(snapshot_id) REFERENCES inventory_snapshots(id) ON DELETE CASCADE
             );
             CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action TEXT NOT NULL,
                device_id TEXT,
                detail TEXT NOT NULL,
                timestamp_ms INTEGER NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_snapshots_created ON inventory_snapshots(created_at_ms DESC);
             CREATE INDEX IF NOT EXISTS idx_snapshot_devices_snapshot ON snapshot_devices(snapshot_id, device_id);
             CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp_ms DESC);
             CREATE INDEX IF NOT EXISTS idx_audit_device ON audit_log(device_id, timestamp_ms DESC);
             PRAGMA user_version = 3;
             COMMIT;",
        )
        .map_err(|error| format!("Falha ao aplicar migração SQLite v3: {error}"))?;
    }

    Ok(())
}

#[derive(Debug)]
struct PreviousDevice {
    primary_ip: String,
    hostname: Option<String>,
    product: Option<String>,
    platform: Option<String>,
    firmware: Option<String>,
    essid: Option<String>,
    last_seen_ms: u64,
}

fn record_devices(
    tx: &Transaction<'_>,
    devices: &[UbntDevice],
    observed_at_ms: u64,
) -> rusqlite::Result<Vec<DeviceEvent>> {
    let mut events = Vec::new();

    for device in devices {
        let previous = tx
            .query_row(
                "SELECT primary_ip, hostname, product, platform, firmware, essid, last_seen_ms FROM devices WHERE id = ?1",
                params![device.id],
                |row| {
                    Ok(PreviousDevice {
                        primary_ip: row.get(0)?,
                        hostname: row.get(1)?,
                        product: row.get(2)?,
                        platform: row.get(3)?,
                        firmware: row.get(4)?,
                        essid: row.get(5)?,
                        last_seen_ms: i64_to_u64(row.get::<_, i64>(6)?),
                    })
                },
            )
            .optional()?;

        if let Some(previous) = previous {
            if previous.primary_ip != device.primary_ip {
                events.push(insert_event(
                    tx,
                    &device.id,
                    "ip_changed",
                    Some("primaryIp"),
                    Some(&previous.primary_ip),
                    Some(&device.primary_ip),
                    observed_at_ms,
                )?);
            }
            compare_optional_field(tx, &mut events, &device.id, "hostname_changed", "hostname", previous.hostname.as_deref(), device.hostname.as_deref(), observed_at_ms)?;
            compare_optional_field(tx, &mut events, &device.id, "product_changed", "product", previous.product.as_deref(), device.product.as_deref(), observed_at_ms)?;
            compare_optional_field(tx, &mut events, &device.id, "platform_changed", "platform", previous.platform.as_deref(), device.platform.as_deref(), observed_at_ms)?;
            compare_optional_field(tx, &mut events, &device.id, "firmware_changed", "firmware", previous.firmware.as_deref(), device.firmware.as_deref(), observed_at_ms)?;
            compare_optional_field(tx, &mut events, &device.id, "essid_changed", "essid", previous.essid.as_deref(), device.essid.as_deref(), observed_at_ms)?;

            if observed_at_ms.saturating_sub(previous.last_seen_ms) >= RETURNED_AFTER_MS {
                events.push(insert_event(
                    tx,
                    &device.id,
                    "device_returned",
                    None,
                    Some(&previous.last_seen_ms.to_string()),
                    Some(&observed_at_ms.to_string()),
                    observed_at_ms,
                )?);
            }

            tx.execute(
                "UPDATE devices SET\n                    mac = ?2, primary_ip = ?3, source_ip = ?4,\n                    hostname = COALESCE(?5, hostname), product = COALESCE(?6, product),\n                    platform = COALESCE(?7, platform), firmware = COALESCE(?8, firmware),\n                    essid = COALESCE(?9, essid), interface_name = ?10, protocol_version = ?11,\n                    last_seen_ms = ?12, seen_count = seen_count + 1\n                 WHERE id = ?1",
                params![
                    device.id,
                    device.mac,
                    device.primary_ip,
                    device.source_ip,
                    device.hostname,
                    device.product,
                    device.platform,
                    device.firmware,
                    device.essid,
                    device.interface_name,
                    i64::from(device.protocol_version),
                    observed_at_ms as i64,
                ],
            )?;
        } else {
            tx.execute(
                "INSERT INTO devices (\n                    id, mac, primary_ip, source_ip, hostname, product, platform, firmware, essid,\n                    interface_name, protocol_version, first_seen_ms, last_seen_ms, seen_count\n                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, 1)",
                params![
                    device.id,
                    device.mac,
                    device.primary_ip,
                    device.source_ip,
                    device.hostname,
                    device.product,
                    device.platform,
                    device.firmware,
                    device.essid,
                    device.interface_name,
                    i64::from(device.protocol_version),
                    observed_at_ms as i64,
                ],
            )?;
            events.push(insert_event(
                tx,
                &device.id,
                "new_device",
                None,
                None,
                Some(&device.primary_ip),
                observed_at_ms,
            )?);
        }

        for address in &device.addresses {
            tx.execute(
                "INSERT INTO device_addresses (device_id, mac, ip, first_seen_ms, last_seen_ms)\n                 VALUES (?1, ?2, ?3, ?4, ?4)\n                 ON CONFLICT(device_id, mac, ip) DO UPDATE SET last_seen_ms = excluded.last_seen_ms",
                params![device.id, address.mac, address.ip, observed_at_ms as i64],
            )?;
        }
    }

    Ok(events)
}

fn compare_optional_field(
    tx: &Transaction<'_>,
    events: &mut Vec<DeviceEvent>,
    device_id: &str,
    event_type: &str,
    field_name: &str,
    previous: Option<&str>,
    current: Option<&str>,
    timestamp_ms: u64,
) -> rusqlite::Result<()> {
    let Some(current) = current.filter(|value| !value.is_empty()) else {
        return Ok(());
    };
    if previous != Some(current) {
        events.push(insert_event(
            tx,
            device_id,
            event_type,
            Some(field_name),
            previous,
            Some(current),
            timestamp_ms,
        )?);
    }
    Ok(())
}

fn insert_event(
    tx: &Transaction<'_>,
    device_id: &str,
    event_type: &str,
    field_name: Option<&str>,
    previous_value: Option<&str>,
    new_value: Option<&str>,
    timestamp_ms: u64,
) -> rusqlite::Result<DeviceEvent> {
    tx.execute(
        "INSERT INTO device_events (device_id, event_type, field_name, previous_value, new_value, timestamp_ms)\n         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![device_id, event_type, field_name, previous_value, new_value, timestamp_ms as i64],
    )?;
    Ok(DeviceEvent {
        id: tx.last_insert_rowid(),
        device_id: device_id.to_string(),
        event_type: event_type.to_string(),
        field_name: field_name.map(str::to_string),
        previous_value: previous_value.map(str::to_string),
        new_value: new_value.map(str::to_string),
        timestamp_ms,
    })
}

fn query_devices(conn: &Connection) -> rusqlite::Result<Vec<StoredDevice>> {
    let mut statement = conn.prepare(
        "SELECT id, mac, primary_ip, source_ip, hostname, product, platform, firmware, essid,\n                interface_name, protocol_version, first_seen_ms, last_seen_ms, seen_count, favorite, alias, notes, tags_json\n         FROM devices ORDER BY favorite DESC, last_seen_ms DESC, id ASC",
    )?;
    let rows = statement
        .query_map([], map_stored_device)?
        .collect::<Result<Vec<_>, _>>()?;
    drop(statement);

    let mut devices = rows;
    for device in &mut devices {
        device.addresses = query_addresses(conn, &device.id)?;
    }
    Ok(devices)
}

fn query_device_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<StoredDevice>> {
    let mut device = conn
        .query_row(
            "SELECT id, mac, primary_ip, source_ip, hostname, product, platform, firmware, essid,\n                    interface_name, protocol_version, first_seen_ms, last_seen_ms, seen_count, favorite, alias, notes, tags_json\n             FROM devices WHERE id = ?1",
            params![id],
            map_stored_device,
        )
        .optional()?;
    if let Some(value) = device.as_mut() {
        value.addresses = query_addresses(conn, &value.id)?;
    }
    Ok(device)
}

fn map_stored_device(row: &rusqlite::Row<'_>) -> rusqlite::Result<StoredDevice> {
    let tags_json: String = row.get(17)?;
    let tags = serde_json::from_str::<Vec<String>>(&tags_json).unwrap_or_default();
    Ok(StoredDevice {
        id: row.get(0)?,
        mac: row.get(1)?,
        primary_ip: row.get(2)?,
        source_ip: row.get(3)?,
        hostname: row.get(4)?,
        product: row.get(5)?,
        platform: row.get(6)?,
        firmware: row.get(7)?,
        essid: row.get(8)?,
        interface_name: row.get(9)?,
        protocol_version: row.get::<_, i64>(10)?.clamp(0, 255) as u8,
        first_seen_ms: i64_to_u64(row.get::<_, i64>(11)?),
        last_seen_ms: i64_to_u64(row.get::<_, i64>(12)?),
        seen_count: i64_to_u64(row.get::<_, i64>(13)?),
        favorite: row.get::<_, i64>(14)? == 1,
        alias: row.get(15)?,
        notes: row.get(16)?,
        tags,
        addresses: Vec::new(),
    })
}

fn query_addresses(conn: &Connection, device_id: &str) -> rusqlite::Result<Vec<StoredAddress>> {
    let mut statement = conn.prepare(
        "SELECT mac, ip, first_seen_ms, last_seen_ms FROM device_addresses\n         WHERE device_id = ?1 ORDER BY last_seen_ms DESC, ip ASC",
    )?;
    let rows = statement.query_map(params![device_id], |row| {
        Ok(StoredAddress {
            mac: row.get(0)?,
            ip: row.get(1)?,
            first_seen_ms: i64_to_u64(row.get::<_, i64>(2)?),
            last_seen_ms: i64_to_u64(row.get::<_, i64>(3)?),
        })
    })?;
    let addresses = rows.collect::<Result<Vec<_>, _>>()?;
    Ok(addresses)
}

fn map_event(row: &rusqlite::Row<'_>) -> rusqlite::Result<DeviceEvent> {
    Ok(DeviceEvent {
        id: row.get(0)?,
        device_id: row.get(1)?,
        event_type: row.get(2)?,
        field_name: row.get(3)?,
        previous_value: row.get(4)?,
        new_value: row.get(5)?,
        timestamp_ms: i64_to_u64(row.get::<_, i64>(6)?),
    })
}

fn map_monitoring_sample(row: &rusqlite::Row<'_>) -> rusqlite::Result<MonitoringSample> {
    Ok(MonitoringSample {
        id: row.get(0)?,
        device_id: row.get(1)?,
        ip: row.get(2)?,
        service_status: row.get(3)?,
        http_reachable: row.get::<_, i64>(4)? != 0,
        https_reachable: row.get::<_, i64>(5)? != 0,
        best_latency_ms: row.get::<_, Option<i64>>(6)?.map(i64_to_u64),
        checked_at_ms: i64_to_u64(row.get::<_, i64>(7)?),
    })
}

fn map_snapshot_summary(row: &rusqlite::Row<'_>) -> rusqlite::Result<SnapshotSummary> {
    Ok(SnapshotSummary {
        id: row.get(0)?,
        name: row.get(1)?,
        created_at_ms: i64_to_u64(row.get::<_, i64>(2)?),
        device_count: i64_to_u64(row.get::<_, i64>(3)?),
    })
}

fn query_snapshot_summary(conn: &Connection, snapshot_id: i64) -> Result<Option<SnapshotSummary>, String> {
    conn.query_row(
        "SELECT id, name, created_at_ms, device_count FROM inventory_snapshots WHERE id = ?1",
        params![snapshot_id],
        map_snapshot_summary,
    )
    .optional()
    .map_err(db_string)
}

fn query_snapshot_devices(conn: &Connection, snapshot_id: i64) -> Result<Vec<SnapshotDevice>, String> {
    let mut statement = conn
        .prepare(
            "SELECT device_id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name
             FROM snapshot_devices WHERE snapshot_id = ?1 ORDER BY device_id ASC",
        )
        .map_err(db_string)?;
    let rows = statement
        .query_map(params![snapshot_id], map_snapshot_device)
        .map_err(db_string)?;
    let devices = rows.collect::<Result<Vec<_>, _>>().map_err(db_string)?;
    Ok(devices)
}

fn map_snapshot_device(row: &rusqlite::Row<'_>) -> rusqlite::Result<SnapshotDevice> {
    Ok(SnapshotDevice {
        device_id: row.get(0)?,
        mac: row.get(1)?,
        primary_ip: row.get(2)?,
        hostname: row.get(3)?,
        product: row.get(4)?,
        platform: row.get(5)?,
        firmware: row.get(6)?,
        essid: row.get(7)?,
        interface_name: row.get(8)?,
    })
}

fn changed_snapshot_fields(left: &SnapshotDevice, right: &SnapshotDevice) -> Vec<String> {
    let mut fields = Vec::new();
    if left.primary_ip != right.primary_ip { fields.push("primaryIp".to_string()); }
    if left.hostname != right.hostname { fields.push("hostname".to_string()); }
    if left.product != right.product { fields.push("product".to_string()); }
    if left.platform != right.platform { fields.push("platform".to_string()); }
    if left.firmware != right.firmware { fields.push("firmware".to_string()); }
    if left.essid != right.essid { fields.push("essid".to_string()); }
    if left.interface_name != right.interface_name { fields.push("interfaceName".to_string()); }
    fields
}

fn snapshot_change(
    change_type: &str,
    before: Option<&SnapshotDevice>,
    after: Option<&SnapshotDevice>,
    changed_fields: Vec<String>,
) -> SnapshotChange {
    let device = after.or(before).expect("snapshot change always has one side");
    SnapshotChange {
        device_id: device.device_id.clone(),
        display_name: snapshot_display_name(device),
        change_type: change_type.to_string(),
        changed_fields,
        before_ip: before.map(|value| value.primary_ip.clone()),
        after_ip: after.map(|value| value.primary_ip.clone()),
    }
}

fn snapshot_display_name(device: &SnapshotDevice) -> String {
    device
        .product
        .as_deref()
        .filter(|value| !value.is_empty())
        .or(device.hostname.as_deref().filter(|value| !value.is_empty()))
        .or(device.platform.as_deref().filter(|value| !value.is_empty()))
        .unwrap_or(device.mac.as_str())
        .to_string()
}

fn map_audit_entry(row: &rusqlite::Row<'_>) -> rusqlite::Result<AuditEntry> {
    Ok(AuditEntry {
        id: row.get(0)?,
        action: row.get(1)?,
        device_id: row.get(2)?,
        detail: row.get(3)?,
        timestamp_ms: i64_to_u64(row.get::<_, i64>(4)?),
    })
}

fn sanitize_snapshot_name(value: Option<&str>, created_at_ms: u64) -> String {
    let sanitized = value
        .map(|value| sanitize_text(value, 80, false))
        .unwrap_or_default();
    if sanitized.is_empty() {
        format!("Snapshot {created_at_ms}")
    } else {
        sanitized
    }
}

fn sanitize_audit_action(value: &str) -> Result<String, String> {
    const ALLOWED: &[&str] = &[
        "open_panel",
        "service_probe",
        "annotation_updated",
        "history_cleared",
        "history_pruned",
        "monitoring_pruned",
        "snapshot_created",
        "snapshot_deleted",
        "snapshot_compared",
    ];
    if ALLOWED.contains(&value) {
        Ok(value.to_string())
    } else {
        Err("Ação de auditoria não permitida.".to_string())
    }
}

fn sanitize_annotation(input: DeviceAnnotationInput) -> Result<DeviceAnnotationInput, String> {
    let device_id = sanitize_identifier(&input.device_id)?;
    let alias = sanitize_text(&input.alias, 80, false);
    let notes = sanitize_text(&input.notes, 1200, true);
    let mut seen = BTreeSet::new();
    let tags = input
        .tags
        .into_iter()
        .map(|value| sanitize_text(&value, 32, false))
        .filter(|value| !value.is_empty())
        .filter(|value| seen.insert(value.to_lowercase()))
        .take(12)
        .collect();
    Ok(DeviceAnnotationInput {
        device_id,
        alias,
        favorite: input.favorite,
        notes,
        tags,
    })
}

fn sanitize_identifier(value: &str) -> Result<String, String> {
    let value = sanitize_text(value, 128, false);
    if value.is_empty() {
        Err("Identificador do dispositivo inválido.".to_string())
    } else {
        Ok(value)
    }
}

fn sanitize_text(value: &str, max_chars: usize, allow_newlines: bool) -> String {
    value
        .trim()
        .chars()
        .filter(|character| {
            if *character == '\n' || *character == '\r' || *character == '\t' {
                return allow_newlines || *character == '\t';
            }
            !character.is_control()
        })
        .take(max_chars)
        .collect()
}

fn scalar_u64<P: rusqlite::Params>(conn: &Connection, sql: &str, params: P) -> Result<u64, String> {
    conn.query_row(sql, params, |row| row.get::<_, i64>(0))
        .map(i64_to_u64)
        .map_err(db_string)
}

fn i64_to_u64(value: i64) -> u64 {
    value.max(0) as u64
}

fn bool_to_i64(value: bool) -> i64 {
    if value { 1 } else { 0 }
}

fn db_string(error: rusqlite::Error) -> String {
    error.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::device::{DeviceAddress, UbntDevice};

    fn device(ip: &str, firmware: &str) -> UbntDevice {
        UbntDevice {
            id: "02:11:22:33:44:55".to_string(),
            protocol_version: 1,
            primary_ip: ip.to_string(),
            source_ip: ip.to_string(),
            mac: "02:11:22:33:44:55".to_string(),
            hostname: Some("LAB001".to_string()),
            product: Some("NanoStation loco M5".to_string()),
            platform: Some("LM5".to_string()),
            firmware: Some(firmware.to_string()),
            essid: Some("LAB-NET".to_string()),
            wireless_mode: Some(2),
            uptime_seconds: Some(100),
            addresses: vec![DeviceAddress { mac: "02:11:22:33:44:55".to_string(), ip: ip.to_string() }],
            interface_name: "Ethernet".to_string(),
            observed_via: vec!["Ethernet".to_string()],
            response_count: 1,
            last_seen_ms: 0,
        }
    }

    fn memory_connection() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        initialize_schema(&conn).unwrap();
        conn
    }

    #[test]
    fn discovery_is_persisted_and_changes_become_events() {
        let mut conn = memory_connection();
        let tx = conn.transaction().unwrap();
        let first = record_devices(&tx, &[device("192.168.50.20", "6.3.1")], 1_000).unwrap();
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].event_type, "new_device");
        tx.commit().unwrap();

        let tx = conn.transaction().unwrap();
        let changed = record_devices(&tx, &[device("192.168.50.21", "6.3.2")], 2_000).unwrap();
        let kinds = changed.iter().map(|event| event.event_type.as_str()).collect::<BTreeSet<_>>();
        assert!(kinds.contains("ip_changed"));
        assert!(kinds.contains("firmware_changed"));
        tx.commit().unwrap();

        let stored = query_devices(&conn).unwrap();
        assert_eq!(stored.len(), 1);
        assert_eq!(stored[0].primary_ip, "192.168.50.21");
        assert_eq!(stored[0].seen_count, 2);
        assert_eq!(stored[0].addresses.len(), 2);
    }

    #[test]
    fn annotations_are_bounded_and_parameterized() {
        let mut conn = memory_connection();
        let tx = conn.transaction().unwrap();
        record_devices(&tx, &[device("192.168.50.20", "6.3.2")], 1_000).unwrap();
        tx.commit().unwrap();

        let input = sanitize_annotation(DeviceAnnotationInput {
            device_id: "02:11:22:33:44:55".to_string(),
            alias: "  Bancada ' OR 1=1 --  ".to_string(),
            favorite: true,
            notes: "linha 1\nlinha 2\u{0000}".to_string(),
            tags: vec!["LAB".to_string(), "lab".to_string(), "Teste".to_string()],
        }).unwrap();
        assert_eq!(input.tags.len(), 2);
        assert!(input.notes.contains("linha 2"));
        assert!(input.alias.contains("' OR 1=1 --")); // safe because SQL is parameterized
    }

    #[test]
    fn combinatorial_annotation_limits_never_expand_unbounded() {
        for alias_len in [0usize, 1, 79, 80, 81, 500] {
            for note_len in [0usize, 1, 1199, 1200, 1201, 5000] {
                for tag_count in [0usize, 1, 11, 12, 13, 50] {
                    let result = sanitize_annotation(DeviceAnnotationInput {
                        device_id: "AA:BB:CC:DD:EE:FF".to_string(),
                        alias: "a".repeat(alias_len),
                        favorite: false,
                        notes: "n".repeat(note_len),
                        tags: (0..tag_count).map(|index| format!("tag-{index}-{}", "x".repeat(64))).collect(),
                    }).unwrap();
                    assert!(result.alias.chars().count() <= 80);
                    assert!(result.notes.chars().count() <= 1200);
                    assert!(result.tags.len() <= 12);
                    assert!(result.tags.iter().all(|tag| tag.chars().count() <= 32));
                }
            }
        }
    }


    #[test]
    fn monitoring_samples_are_persisted_and_bounded() {
        let mut conn = memory_connection();
        let tx = conn.transaction().unwrap();
        record_devices(&tx, &[device("192.168.50.20", "6.3.2")], 1_000).unwrap();
        tx.commit().unwrap();

        // Exercise the row mapping using the same schema without depending on filesystem state.
        conn.execute(
            "INSERT INTO monitoring_samples (device_id, ip, service_status, http_reachable, https_reachable, best_latency_ms, checked_at_ms) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params!["02:11:22:33:44:55", "192.168.50.20", "http", 1, 0, 12, 2_000],
        ).unwrap();
        let mut statement = conn.prepare(
            "SELECT id, device_id, ip, service_status, http_reachable, https_reachable, best_latency_ms, checked_at_ms FROM monitoring_samples",
        ).unwrap();
        let rows = statement.query_map([], map_monitoring_sample).unwrap();
        let samples = rows.collect::<Result<Vec<_>, _>>().unwrap();
        assert_eq!(samples.len(), 1);
        assert!(samples[0].http_reachable);
        assert!(!samples[0].https_reachable);
        assert_eq!(samples[0].best_latency_ms, Some(12));
    }

    #[test]
    fn schema_migrates_to_v3_without_losing_previous_tables() {
        let conn = Connection::open_in_memory().unwrap();
        initialize_schema(&conn).unwrap();
        let version = conn.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0)).unwrap();
        assert_eq!(version, 3);
        let monitoring_table: i64 = conn.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'monitoring_samples'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(monitoring_table, 1);
        for table in ["inventory_snapshots", "snapshot_devices", "audit_log"] {
            let count: i64 = conn.query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                params![table],
                |row| row.get(0),
            ).unwrap();
            assert_eq!(count, 1, "missing table {table}");
        }
    }

    #[test]
    fn snapshots_capture_inventory_and_compare_changes() {
        let mut conn = memory_connection();
        let tx = conn.transaction().unwrap();
        record_devices(&tx, &[device("192.168.50.20", "6.3.1")], 1_000).unwrap();
        tx.commit().unwrap();

        conn.execute(
            "INSERT INTO inventory_snapshots (name, created_at_ms, device_count) VALUES ('Antes', 1100, 1)",
            [],
        ).unwrap();
        let left_id = conn.last_insert_rowid();
        conn.execute(
            "INSERT INTO snapshot_devices (snapshot_id, device_id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name)
             SELECT ?1, id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name FROM devices",
            params![left_id],
        ).unwrap();

        let tx = conn.transaction().unwrap();
        record_devices(&tx, &[device("192.168.50.21", "6.3.2")], 2_000).unwrap();
        tx.commit().unwrap();
        conn.execute(
            "INSERT INTO inventory_snapshots (name, created_at_ms, device_count) VALUES ('Depois', 2100, 1)",
            [],
        ).unwrap();
        let right_id = conn.last_insert_rowid();
        conn.execute(
            "INSERT INTO snapshot_devices (snapshot_id, device_id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name)
             SELECT ?1, id, mac, primary_ip, hostname, product, platform, firmware, essid, interface_name FROM devices",
            params![right_id],
        ).unwrap();

        let left = query_snapshot_summary(&conn, left_id).unwrap().unwrap();
        let right = query_snapshot_summary(&conn, right_id).unwrap().unwrap();
        assert_eq!(left.name, "Antes");
        assert_eq!(right.name, "Depois");
        let left_devices = query_snapshot_devices(&conn, left_id).unwrap();
        let right_devices = query_snapshot_devices(&conn, right_id).unwrap();
        let fields = changed_snapshot_fields(&left_devices[0], &right_devices[0]);
        assert!(fields.contains(&"primaryIp".to_string()));
        assert!(fields.contains(&"firmware".to_string()));
    }

    #[test]
    fn audit_actions_are_fixed_and_details_are_bounded() {
        for allowed in [
            "open_panel", "service_probe", "annotation_updated", "history_cleared", "history_pruned",
            "monitoring_pruned", "snapshot_created", "snapshot_deleted", "snapshot_compared",
        ] {
            assert_eq!(sanitize_audit_action(allowed).unwrap(), allowed);
        }
        for denied in ["shell", "reboot", "exec", "../../cmd", ""] {
            assert!(sanitize_audit_action(denied).is_err());
        }
        assert_eq!(sanitize_text(&"x".repeat(700), 500, true).chars().count(), 500);
    }

    #[test]
    fn operations_storage_limits_are_explicit_and_bounded() {
        assert_eq!(MAX_SNAPSHOTS, 200);
        assert_eq!(MAX_AUDIT_ENTRIES, 5_000);
        assert!(MAX_SNAPSHOTS < MAX_AUDIT_ENTRIES);
    }

    #[test]
    fn future_schema_is_rejected_instead_of_being_downgraded() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA user_version = 99;").unwrap();
        let error = initialize_schema(&conn).unwrap_err();
        assert!(error.contains("mais novo"));
        let version = conn.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0)).unwrap();
        assert_eq!(version, 99);
    }

    #[test]
    fn observable_identity_changes_emit_distinct_events() {
        let mut conn = memory_connection();
        let tx = conn.transaction().unwrap();
        record_devices(&tx, &[device("192.168.50.20", "6.3.1")], 1_000).unwrap();
        tx.commit().unwrap();

        let mut changed_device = device("192.168.50.21", "6.3.2");
        changed_device.hostname = Some("447999".to_string());
        changed_device.product = Some("NanoStation 5AC loco".to_string());
        changed_device.platform = Some("Loco5AC".to_string());
        changed_device.essid = Some("nova-rede".to_string());

        let tx = conn.transaction().unwrap();
        let events = record_devices(&tx, &[changed_device], 2_000).unwrap();
        let kinds = events.iter().map(|event| event.event_type.as_str()).collect::<BTreeSet<_>>();
        for expected in [
            "ip_changed", "hostname_changed", "product_changed", "platform_changed",
            "firmware_changed", "essid_changed",
        ] {
            assert!(kinds.contains(expected), "missing {expected}");
        }
        tx.commit().unwrap();
    }

}
