use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredAddress {
    pub mac: String,
    pub ip: String,
    pub first_seen_ms: u64,
    pub last_seen_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredDevice {
    pub id: String,
    pub mac: String,
    pub primary_ip: String,
    pub source_ip: String,
    pub hostname: Option<String>,
    pub product: Option<String>,
    pub platform: Option<String>,
    pub firmware: Option<String>,
    pub essid: Option<String>,
    pub interface_name: String,
    pub protocol_version: u8,
    pub first_seen_ms: u64,
    pub last_seen_ms: u64,
    pub seen_count: u64,
    pub favorite: bool,
    pub alias: String,
    pub notes: String,
    pub tags: Vec<String>,
    pub addresses: Vec<StoredAddress>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceEvent {
    pub id: i64,
    pub device_id: String,
    pub event_type: String,
    pub field_name: Option<String>,
    pub previous_value: Option<String>,
    pub new_value: Option<String>,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceAnnotationInput {
    pub device_id: String,
    pub alias: String,
    pub favorite: bool,
    pub notes: String,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelCount {
    pub label: String,
    pub count: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InventorySummary {
    pub generated_at_ms: u64,
    pub total_devices: u64,
    pub favorites: u64,
    pub seen_last_24h: u64,
    pub changed_last_24h: u64,
    pub model_counts: Vec<ModelCount>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub database_path: String,
    pub schema_version: u32,
    pub device_count: u64,
    pub event_count: u64,
    pub monitoring_sample_count: u64,
    pub snapshot_count: u64,
    pub audit_entry_count: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitoringSample {
    pub id: i64,
    pub device_id: String,
    pub ip: String,
    pub service_status: String,
    pub http_reachable: bool,
    pub https_reachable: bool,
    pub best_latency_ms: Option<u64>,
    pub checked_at_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotSummary {
    pub id: i64,
    pub name: String,
    pub created_at_ms: u64,
    pub device_count: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotDevice {
    pub device_id: String,
    pub mac: String,
    pub primary_ip: String,
    pub hostname: Option<String>,
    pub product: Option<String>,
    pub platform: Option<String>,
    pub firmware: Option<String>,
    pub essid: Option<String>,
    pub interface_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotChange {
    pub device_id: String,
    pub display_name: String,
    pub change_type: String,
    pub changed_fields: Vec<String>,
    pub before_ip: Option<String>,
    pub after_ip: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotDiff {
    pub left: SnapshotSummary,
    pub right: SnapshotSummary,
    pub added: Vec<SnapshotChange>,
    pub removed: Vec<SnapshotChange>,
    pub changed: Vec<SnapshotChange>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub id: i64,
    pub action: String,
    pub device_id: Option<String>,
    pub detail: String,
    pub timestamp_ms: u64,
}
