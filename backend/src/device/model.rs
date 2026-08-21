use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceAddress {
    pub mac: String,
    pub ip: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UbntDevice {
    pub id: String,
    pub protocol_version: u8,
    pub primary_ip: String,
    pub source_ip: String,
    pub mac: String,
    pub hostname: Option<String>,
    pub product: Option<String>,
    pub platform: Option<String>,
    pub firmware: Option<String>,
    pub essid: Option<String>,
    pub wireless_mode: Option<u32>,
    pub uptime_seconds: Option<u64>,
    pub addresses: Vec<DeviceAddress>,
    pub interface_name: String,
    pub observed_via: Vec<String>,
    pub response_count: u32,
    pub last_seen_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalInterface {
    pub name: String,
    pub addresses: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoverySocketTrace {
    pub label: String,
    pub local_address: String,
    pub targets: Vec<String>,
    pub packets_sent: u64,
    pub packets_received: u64,
    pub parsed_packets: u64,
    pub discarded_packets: u64,
    pub errors: Vec<String>,
    pub unknown_samples: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryDiagnostics {
    pub duration_ms: u64,
    pub sockets_opened: u64,
    pub packets_sent: u64,
    pub packets_received: u64,
    pub parsed_packets: u64,
    pub discarded_packets: u64,
    pub interfaces_scanned: Vec<String>,
    pub warnings: Vec<String>,
    pub sockets: Vec<DiscoverySocketTrace>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveryResult {
    pub devices: Vec<UbntDevice>,
    pub diagnostics: DiscoveryDiagnostics,
}
