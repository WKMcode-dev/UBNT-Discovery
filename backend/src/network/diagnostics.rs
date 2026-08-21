use if_addrs::{get_if_addrs, IfAddr};
use serde::Serialize;
use std::{
    net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const MIN_PROBE_TIMEOUT_MS: u64 = 100;
const MAX_PROBE_TIMEOUT_MS: u64 = 3_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InterfaceDiagnostic {
    pub name: String,
    pub local_ip: String,
    pub netmask: String,
    pub broadcast_ip: String,
    pub is_apipa: bool,
    pub is_private: bool,
    pub is_loopback: bool,
    pub mode_hint: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortProbe {
    pub port: u16,
    pub reachable: bool,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceProbeResult {
    pub device_id: String,
    pub ip: String,
    pub checked_at_ms: u64,
    pub timeout_ms: u64,
    pub http: PortProbe,
    pub https: PortProbe,
    pub best_latency_ms: Option<u64>,
    pub service_status: String,
    pub persistence_warning: Option<String>,
}

pub fn diagnose_interfaces() -> Result<Vec<InterfaceDiagnostic>, String> {
    let mut result = Vec::new();

    for interface in get_if_addrs().map_err(|error| format!("Falha ao enumerar interfaces: {error}"))? {
        let IfAddr::V4(v4) = interface.addr else {
            continue;
        };

        let broadcast = v4.broadcast.unwrap_or_else(|| calculate_broadcast(v4.ip, v4.netmask));
        let mode_hint = interface_mode_hint(v4.ip);

        result.push(InterfaceDiagnostic {
            name: interface.name,
            local_ip: v4.ip.to_string(),
            netmask: v4.netmask.to_string(),
            broadcast_ip: broadcast.to_string(),
            is_apipa: v4.ip.is_link_local(),
            is_private: v4.ip.is_private(),
            is_loopback: v4.ip.is_loopback(),
            mode_hint: mode_hint.to_string(),
        });
    }

    result.sort_by(|a, b| {
        rank_mode(&a.mode_hint)
            .cmp(&rank_mode(&b.mode_hint))
            .then(a.name.cmp(&b.name))
            .then(a.local_ip.cmp(&b.local_ip))
    });
    result.dedup_by(|a, b| a.name == b.name && a.local_ip == b.local_ip);
    Ok(result)
}

pub fn probe_device_services(device_id: String, ip: Ipv4Addr, timeout_ms: u64) -> ServiceProbeResult {
    let timeout_ms = sanitize_probe_timeout(timeout_ms);
    let timeout = Duration::from_millis(timeout_ms);
    let http = probe_port(ip, 80, timeout);
    let https = probe_port(ip, 443, timeout);
    let best_latency_ms = [http.latency_ms, https.latency_ms].into_iter().flatten().min();
    let service_status = match (http.reachable, https.reachable) {
        (true, true) => "http_https",
        (true, false) => "http",
        (false, true) => "https",
        (false, false) => "unavailable",
    }
    .to_string();

    ServiceProbeResult {
        device_id,
        ip: ip.to_string(),
        checked_at_ms: now_ms(),
        timeout_ms,
        http,
        https,
        best_latency_ms,
        service_status,
        persistence_warning: None,
    }
}

fn probe_port(ip: Ipv4Addr, port: u16, timeout: Duration) -> PortProbe {
    let started = Instant::now();
    let address = SocketAddr::new(IpAddr::V4(ip), port);

    match TcpStream::connect_timeout(&address, timeout) {
        Ok(stream) => {
            let _ = stream.set_read_timeout(Some(timeout));
            let _ = stream.set_write_timeout(Some(timeout));
            PortProbe {
                port,
                reachable: true,
                latency_ms: Some(started.elapsed().as_millis() as u64),
                error: None,
            }
        }
        Err(error) => PortProbe {
            port,
            reachable: false,
            latency_ms: None,
            // Bound error text before it crosses IPC. Do not expose arbitrary OS data.
            error: Some(error.to_string().chars().take(180).collect()),
        },
    }
}

fn interface_mode_hint(ip: Ipv4Addr) -> &'static str {
    if ip.is_loopback() || ip.is_unspecified() {
        "ignored"
    } else if ip.is_link_local() {
        "bench"
    } else if ip.is_private() {
        "lan"
    } else {
        "other"
    }
}

fn rank_mode(mode: &str) -> u8 {
    match mode {
        "bench" => 0,
        "lan" => 1,
        "other" => 2,
        _ => 3,
    }
}

fn calculate_broadcast(ip: Ipv4Addr, netmask: Ipv4Addr) -> Ipv4Addr {
    Ipv4Addr::from(u32::from(ip) | !u32::from(netmask))
}

fn sanitize_probe_timeout(value: u64) -> u64 {
    value.clamp(MIN_PROBE_TIMEOUT_MS, MAX_PROBE_TIMEOUT_MS)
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

    #[test]
    fn interface_hints_preserve_bench_semantics() {
        assert_eq!(interface_mode_hint(Ipv4Addr::new(169, 254, 20, 10)), "bench");
        assert_eq!(interface_mode_hint(Ipv4Addr::new(172, 20, 21, 10)), "lan");
        assert_eq!(interface_mode_hint(Ipv4Addr::new(192, 168, 1, 20)), "lan");
        assert_eq!(interface_mode_hint(Ipv4Addr::new(8, 8, 8, 8)), "other");
        assert_eq!(interface_mode_hint(Ipv4Addr::LOCALHOST), "ignored");
    }

    #[test]
    fn probe_timeout_is_bounded_combinatorially() {
        for value in [0, 1, 99, 100, 250, 800, 3_000, 3_001, 30_000, u64::MAX] {
            let sanitized = sanitize_probe_timeout(value);
            assert!((MIN_PROBE_TIMEOUT_MS..=MAX_PROBE_TIMEOUT_MS).contains(&sanitized));
        }
    }

    #[test]
    fn broadcast_math_supports_apipa_and_regular_subnets() {
        assert_eq!(
            calculate_broadcast(
                Ipv4Addr::new(169, 254, 10, 20),
                Ipv4Addr::new(255, 255, 0, 0),
            ),
            Ipv4Addr::new(169, 254, 255, 255),
        );
        assert_eq!(
            calculate_broadcast(
                Ipv4Addr::new(172, 20, 21, 10),
                Ipv4Addr::new(255, 255, 255, 0),
            ),
            Ipv4Addr::new(172, 20, 21, 255),
        );
    }
}
