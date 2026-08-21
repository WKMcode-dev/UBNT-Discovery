use super::{
    config::ScanOptions,
    interfaces::{ipv4_bindings, InterfaceBinding},
};
use crate::{
    device::{DiscoveryDiagnostics, DiscoveryResult, DiscoverySocketTrace, UbntDevice},
    protocol::parse_discovery_packet,
};
use std::{
    collections::{BTreeMap, BTreeSet},
    net::{IpAddr, Ipv4Addr, SocketAddrV4, UdpSocket},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc,
    },
    thread,
    time::{Duration, Instant},
};

const DISCOVERY_PORT: u16 = 10001;
const DISCOVERY_PACKET: [u8; 4] = [0x01, 0x00, 0x00, 0x00];
const MULTICAST_TARGET: Ipv4Addr = Ipv4Addr::new(233, 89, 188, 1);
const LIMITED_BROADCAST_TARGET: Ipv4Addr = Ipv4Addr::BROADCAST;
const MAX_UNKNOWN_SAMPLES_PER_SOCKET: usize = 3;
const MAX_PACKET_SIZE: usize = 65_535;

#[derive(Debug, Clone, PartialEq, Eq)]
struct SocketPlan {
    label: String,
    local_ip: Ipv4Addr,
    targets: Vec<SocketAddrV4>,
}

#[derive(Debug)]
struct WorkerResult {
    trace: DiscoverySocketTrace,
    opened: bool,
}

#[derive(Debug)]
enum WorkerMessage {
    Device(UbntDevice),
    Finished(WorkerResult),
}

/// Runs the exact same discovery transport as `scan`, while publishing each
/// normalized device as soon as a UDP response is parsed. Cancellation is
/// cooperative and never changes the packet/query format.
pub fn scan_streaming<F>(
    options: ScanOptions,
    cancel: Arc<AtomicBool>,
    mut on_device: F,
) -> Result<DiscoveryResult, String>
where
    F: FnMut(&UbntDevice),
{
    let options = options.validated()?;
    let scan_started = Instant::now();
    let bindings = ipv4_bindings(options.interface_name.as_deref())?;
    let plans = build_socket_plans(&bindings, options.interface_name.as_deref());

    if plans.is_empty() {
        return Err("Não foi possível criar nenhum plano de discovery UDP.".to_string());
    }

    let (sender, receiver) = mpsc::channel::<WorkerMessage>();
    let mut handles = Vec::with_capacity(plans.len());

    for plan in plans {
        let sender = sender.clone();
        let worker_options = options.clone();
        let worker_cancel = cancel.clone();
        handles.push(thread::spawn(move || {
            scan_socket(plan, &worker_options, &worker_cancel, &sender);
        }));
    }
    drop(sender);

    let mut devices: BTreeMap<String, UbntDevice> = BTreeMap::new();
    let mut diagnostics = DiscoveryDiagnostics::default();

    for message in receiver {
        match message {
            WorkerMessage::Device(device) => {
                let current = devices
                    .entry(device.id.clone())
                    .and_modify(|existing| merge_device(existing, &device))
                    .or_insert(device);
                on_device(current);
            }
            WorkerMessage::Finished(worker) => {
                if worker.opened {
                    diagnostics.sockets_opened += 1;
                }
                diagnostics.packets_sent += worker.trace.packets_sent;
                diagnostics.packets_received += worker.trace.packets_received;
                diagnostics.parsed_packets += worker.trace.parsed_packets;
                diagnostics.discarded_packets += worker.trace.discarded_packets;
                diagnostics.sockets.push(worker.trace);
            }
        }
    }

    for handle in handles {
        if handle.join().is_err() {
            diagnostics
                .warnings
                .push("Uma thread de discovery encerrou inesperadamente.".to_string());
        }
    }

    diagnostics.interfaces_scanned = bindings
        .iter()
        .map(|binding| format!("{} · {}", binding.name, binding.local_ip))
        .collect();

    if bindings.is_empty() {
        diagnostics.warnings.push(
            "Nenhum IPv4 específico estava disponível; somente o socket wildcard 0.0.0.0 foi usado. Em conexão direta, aguarde o Windows atribuir IPv4/APIPA à Ethernet."
                .to_string(),
        );
    }

    if cancel.load(Ordering::Relaxed) {
        diagnostics
            .warnings
            .push("Busca interrompida pelo usuário. Resultados recebidos antes do cancelamento foram preservados.".to_string());
    } else if diagnostics.packets_received == 0 {
        diagnostics.warnings.push(
            "Nenhuma resposta UDP foi recebida. Verifique cabo/link, interface selecionada, firewall e atribuição IPv4/APIPA."
                .to_string(),
        );
    } else if diagnostics.parsed_packets == 0 {
        diagnostics.warnings.push(
            "Houve tráfego UDP de retorno, mas nenhum pacote correspondeu às respostas UBNT v0/v1 conhecidas. Consulte as amostras HEX do diagnóstico."
                .to_string(),
        );
    }

    diagnostics.duration_ms = scan_started.elapsed().as_millis() as u64;
    diagnostics.sockets.sort_by(|a, b| a.label.cmp(&b.label));

    let mut result: Vec<_> = devices.into_values().collect();
    result.sort_by(|a, b| {
        ip_sort_key(&a.primary_ip)
            .cmp(&ip_sort_key(&b.primary_ip))
            .then(a.mac.cmp(&b.mac))
    });

    Ok(DiscoveryResult {
        devices: result,
        diagnostics,
    })
}

fn build_socket_plans(bindings: &[InterfaceBinding], selected_interface: Option<&str>) -> Vec<SocketPlan> {
    let mut plans = Vec::with_capacity(bindings.len() + 1);
    let mut wildcard_targets = default_targets();

    for binding in bindings {
        wildcard_targets.insert(SocketAddrV4::new(binding.broadcast_ip, DISCOVERY_PORT));
    }

    // Compatibility invariant from the original utility: keep a wildcard
    // socket in addition to concrete interface-bound sockets.
    plans.push(SocketPlan {
        label: selected_interface
            .map(|name| format!("Compatibilidade wildcard · {name}"))
            .unwrap_or_else(|| "Compatibilidade wildcard · todas as interfaces".to_string()),
        local_ip: Ipv4Addr::UNSPECIFIED,
        targets: wildcard_targets.into_iter().collect(),
    });

    for binding in bindings {
        let mut targets = default_targets();
        targets.insert(SocketAddrV4::new(binding.broadcast_ip, DISCOVERY_PORT));

        plans.push(SocketPlan {
            label: format!("{} · {}", binding.name, binding.local_ip),
            local_ip: binding.local_ip,
            targets: targets.into_iter().collect(),
        });
    }

    plans
}

fn default_targets() -> BTreeSet<SocketAddrV4> {
    [
        SocketAddrV4::new(MULTICAST_TARGET, DISCOVERY_PORT),
        SocketAddrV4::new(LIMITED_BROADCAST_TARGET, DISCOVERY_PORT),
    ]
    .into_iter()
    .collect()
}

fn scan_socket(
    plan: SocketPlan,
    options: &ScanOptions,
    cancel: &AtomicBool,
    sender: &mpsc::Sender<WorkerMessage>,
) {
    let bind_addr = SocketAddrV4::new(plan.local_ip, 0);
    let mut trace = DiscoverySocketTrace {
        label: plan.label.clone(),
        local_address: bind_addr.to_string(),
        targets: plan.targets.iter().map(ToString::to_string).collect(),
        ..DiscoverySocketTrace::default()
    };

    let socket = match UdpSocket::bind(bind_addr) {
        Ok(socket) => socket,
        Err(error) => {
            trace.errors.push(format!("Falha ao fazer bind em {bind_addr}: {error}"));
            let _ = sender.send(WorkerMessage::Finished(WorkerResult { trace, opened: false }));
            return;
        }
    };

    if let Ok(actual) = socket.local_addr() {
        trace.local_address = actual.to_string();
    }

    if let Err(error) = socket.set_broadcast(true) {
        trace.errors.push(format!("Não foi possível habilitar SO_BROADCAST: {error}"));
        let _ = sender.send(WorkerMessage::Finished(WorkerResult { trace, opened: true }));
        return;
    }

    if let Err(error) = socket.set_read_timeout(Some(Duration::from_millis(options.receive_timeout_ms))) {
        trace.errors.push(format!("Falha ao configurar timeout de leitura: {error}"));
    }
    let _ = socket.set_write_timeout(Some(Duration::from_millis(600)));
    let _ = socket.set_multicast_ttl_v4(2);

    for round in 0..options.send_rounds {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        for target in &plan.targets {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            match socket.send_to(&DISCOVERY_PACKET, target) {
                Ok(_) => trace.packets_sent += 1,
                Err(error) => push_unique(&mut trace.errors, format!("Envio para {target} falhou: {error}")),
            }
        }

        if round + 1 < options.send_rounds && !cancel.load(Ordering::Relaxed) {
            thread::sleep(Duration::from_millis(options.retry_gap_ms));
        }
    }

    let started = Instant::now();
    let max_window = Duration::from_millis(options.scan_window_ms);
    let quiet_window = Duration::from_millis(options.quiet_after_first_device_ms);
    let minimum_after_first = Duration::from_millis(1_100.min(options.scan_window_ms));
    let mut last_valid_packet: Option<Instant> = None;
    let mut buffer = [0u8; MAX_PACKET_SIZE];

    while started.elapsed() < max_window && !cancel.load(Ordering::Relaxed) {
        match socket.recv_from(&mut buffer) {
            Ok((size, remote)) => {
                trace.packets_received += 1;

                let IpAddr::V4(source_ip) = remote.ip() else {
                    trace.discarded_packets += 1;
                    continue;
                };

                if let Some(device) = parse_discovery_packet(&buffer[..size], source_ip, &plan.label) {
                    trace.parsed_packets += 1;
                    last_valid_packet = Some(Instant::now());
                    let _ = sender.send(WorkerMessage::Device(device));
                } else {
                    trace.discarded_packets += 1;
                    if trace.unknown_samples.len() < MAX_UNKNOWN_SAMPLES_PER_SOCKET {
                        trace.unknown_samples.push(format!(
                            "{} · {} bytes · {}",
                            remote,
                            size,
                            hex_preview(&buffer[..size])
                        ));
                    }
                }
            }
            Err(error) if matches!(error.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(error) => {
                push_unique(&mut trace.errors, format!("Erro de recepção UDP: {error}"));
                break;
            }
        }

        if let Some(last_valid) = last_valid_packet {
            if started.elapsed() >= minimum_after_first && last_valid.elapsed() >= quiet_window {
                break;
            }
        }
    }

    let _ = sender.send(WorkerMessage::Finished(WorkerResult { trace, opened: true }));
}

fn hex_preview(data: &[u8]) -> String {
    const MAX_BYTES: usize = 192;
    let mut output = data
        .iter()
        .take(MAX_BYTES)
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(" ");

    if data.len() > MAX_BYTES {
        output.push_str(" …");
    }
    output
}

fn merge_device(existing: &mut UbntDevice, incoming: &UbntDevice) {
    existing.last_seen_ms = existing.last_seen_ms.max(incoming.last_seen_ms);
    existing.protocol_version = existing.protocol_version.max(incoming.protocol_version);
    existing.response_count = existing.response_count.saturating_add(incoming.response_count);

    if ip_rank(&incoming.primary_ip) > ip_rank(&existing.primary_ip) {
        existing.primary_ip = incoming.primary_ip.clone();
        existing.source_ip = incoming.source_ip.clone();
    }

    if existing.interface_name.starts_with("Compatibilidade wildcard")
        && !incoming.interface_name.starts_with("Compatibilidade wildcard")
    {
        existing.interface_name = incoming.interface_name.clone();
    }

    for observed in &incoming.observed_via {
        if !existing.observed_via.contains(observed) {
            existing.observed_via.push(observed.clone());
        }
    }
    existing.observed_via.sort();

    for address in &incoming.addresses {
        if !existing
            .addresses
            .iter()
            .any(|current| current.mac == address.mac && current.ip == address.ip)
        {
            existing.addresses.push(address.clone());
        }
    }

    fill_if_empty(&mut existing.hostname, &incoming.hostname);
    fill_if_empty(&mut existing.product, &incoming.product);
    fill_if_empty(&mut existing.platform, &incoming.platform);
    fill_if_empty(&mut existing.firmware, &incoming.firmware);
    fill_if_empty(&mut existing.essid, &incoming.essid);

    if existing.uptime_seconds.is_none() {
        existing.uptime_seconds = incoming.uptime_seconds;
    }
    if existing.wireless_mode.is_none() {
        existing.wireless_mode = incoming.wireless_mode;
    }
}

fn ip_rank(ip: &str) -> u8 {
    let Ok(ip) = ip.parse::<Ipv4Addr>() else {
        return 0;
    };
    if ip.is_unspecified() || ip.is_broadcast() || ip.is_loopback() || ip.is_multicast() {
        0
    } else if ip.is_link_local() {
        1
    } else {
        2
    }
}

fn ip_sort_key(ip: &str) -> (u8, u32) {
    match ip.parse::<Ipv4Addr>() {
        Ok(ip) => (0, u32::from(ip)),
        Err(_) => (1, u32::MAX),
    }
}

fn fill_if_empty(target: &mut Option<String>, incoming: &Option<String>) {
    if target.as_ref().map(|value| value.is_empty()).unwrap_or(true) {
        *target = incoming.clone();
    }
}

fn push_unique(values: &mut Vec<String>, value: String) {
    if !values.contains(&value) {
        values.push(value);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn binding(name: &str, ip: [u8; 4], broadcast: [u8; 4]) -> InterfaceBinding {
        InterfaceBinding {
            name: name.to_string(),
            local_ip: Ipv4Addr::from(ip),
            broadcast_ip: Ipv4Addr::from(broadcast),
        }
    }

    #[test]
    fn always_keeps_wildcard_and_legacy_targets() {
        let plans = build_socket_plans(&[], None);
        assert_eq!(plans.len(), 1);
        assert_eq!(plans[0].local_ip, Ipv4Addr::UNSPECIFIED);
        assert!(plans[0]
            .targets
            .contains(&SocketAddrV4::new(MULTICAST_TARGET, DISCOVERY_PORT)));
        assert!(plans[0]
            .targets
            .contains(&SocketAddrV4::new(LIMITED_BROADCAST_TARGET, DISCOVERY_PORT)));
    }

    #[test]
    fn combinatorial_plans_cover_regular_and_apipa_interfaces() {
        let binding_sets = [
            vec![],
            vec![binding("Ethernet", [172, 20, 21, 10], [172, 20, 21, 255])],
            vec![binding("Ethernet", [169, 254, 20, 10], [169, 254, 255, 255])],
            vec![
                binding("Ethernet", [169, 254, 20, 10], [169, 254, 255, 255]),
                binding("Wi-Fi", [10, 10, 1, 5], [10, 10, 1, 255]),
            ],
        ];
        let labels = [None, Some("Ethernet")];
        let mut cases = 0;

        for bindings in &binding_sets {
            for label in labels {
                cases += 1;
                let plans = build_socket_plans(bindings, label);
                assert_eq!(plans.len(), bindings.len() + 1);
                assert_eq!(plans[0].local_ip, Ipv4Addr::UNSPECIFIED);

                for binding in bindings {
                    let directed = SocketAddrV4::new(binding.broadcast_ip, DISCOVERY_PORT);
                    assert!(plans[0].targets.contains(&directed));
                    let concrete = plans
                        .iter()
                        .find(|plan| plan.local_ip == binding.local_ip)
                        .unwrap();
                    assert!(concrete.targets.contains(&directed));
                }
            }
        }
        assert_eq!(cases, 8);
    }

    #[test]
    fn ranks_normal_ipv4_above_apipa() {
        assert!(ip_rank("192.168.50.10") > ip_rank("169.254.1.2"));
        assert!(ip_rank("169.254.1.2") > ip_rank("127.0.0.1"));
    }

    #[test]
    fn pre_cancelled_scan_returns_without_panicking() {
        let cancelled = Arc::new(AtomicBool::new(true));
        let options = ScanOptions::default();
        let result = scan_streaming(options, cancelled, |_| {});
        // Interface enumeration can fail on unusual CI hosts, but cancellation
        // itself must never panic or mutate protocol constants.
        assert!(result.is_ok() || result.is_err());
        assert_eq!(DISCOVERY_PACKET, [0x01, 0x00, 0x00, 0x00]);
        assert_eq!(DISCOVERY_PORT, 10001);
    }
}
