use super::catalog::product_from_platform;
use crate::device::{DeviceAddress, UbntDevice};
use std::{
    collections::HashSet,
    net::Ipv4Addr,
    time::{SystemTime, UNIX_EPOCH},
};

pub fn parse_discovery_packet(
    data: &[u8],
    source_ip: Ipv4Addr,
    interface_name: &str,
) -> Option<UbntDevice> {
    match *data.first()? {
        0 => parse_v0_packet(data, source_ip, interface_name),
        1 => parse_v1_packet(data, source_ip, interface_name),
        _ => None,
    }
}

/// Legacy discovery response observed in older firmware.
/// Layout: version(1) + MAC(6) + IPv4(4) + string_len_be(4) + string.
fn parse_v0_packet(
    data: &[u8],
    source_ip: Ipv4Addr,
    interface_name: &str,
) -> Option<UbntDevice> {
    if data.len() < 15 || data[0] != 0 {
        return None;
    }

    let mac = format_mac(data.get(1..7)?);
    if !is_valid_mac(&mac) {
        return None;
    }

    let ip_bytes = data.get(7..11)?;
    let embedded_ip = Ipv4Addr::new(ip_bytes[0], ip_bytes[1], ip_bytes[2], ip_bytes[3]);
    let len_bytes: [u8; 4] = data.get(11..15)?.try_into().ok()?;
    let string_len = u32::from_be_bytes(len_bytes) as usize;
    let payload_end = 15usize.checked_add(string_len)?;

    if payload_end > data.len() {
        return None;
    }

    let firmware = (string_len > 0)
        .then(|| printable_string(&data[15..payload_end]))
        .flatten();

    let source = source_ip.to_string();
    let embedded = embedded_ip.to_string();
    let primary_ip = if is_usable_ip(embedded_ip) {
        embedded.clone()
    } else {
        source.clone()
    };
    let interface_name = interface_name.to_string();

    Some(UbntDevice {
        id: mac.clone(),
        protocol_version: 0,
        primary_ip,
        source_ip: source,
        mac: mac.clone(),
        hostname: None,
        product: None,
        platform: None,
        firmware,
        essid: None,
        wireless_mode: None,
        uptime_seconds: None,
        addresses: is_usable_ip(embedded_ip)
            .then_some(vec![DeviceAddress { mac, ip: embedded }])
            .unwrap_or_default(),
        interface_name: interface_name.clone(),
        observed_via: vec![interface_name],
        response_count: 1,
        last_seen_ms: now_ms(),
    })
}

/// TLV discovery response. Only command/message type 0 creates device rows;
/// command type 2 belongs to the legacy command-response path.
fn parse_v1_packet(
    data: &[u8],
    source_ip: Ipv4Addr,
    interface_name: &str,
) -> Option<UbntDevice> {
    if data.len() < 4 || data[0] != 1 || data[1] != 0 {
        return None;
    }

    let declared_len = u16::from_be_bytes([data[2], data[3]]) as usize;
    let payload_end = 4usize.checked_add(declared_len)?;
    if payload_end > data.len() {
        return None;
    }

    let mut index = 4usize;
    let mut base_mac: Option<String> = None;
    let mut addresses: Vec<DeviceAddress> = Vec::new();
    let mut hostname = None;
    let mut dedicated_product = None;
    let mut display_name = None;
    let mut platform = None;
    let mut firmware = None;
    let mut essid = None;
    let mut wireless_mode = None;
    let mut uptime_seconds = None;

    while index < payload_end {
        if index + 3 > payload_end {
            return None;
        }

        let field_type = data[index];
        let field_len = u16::from_be_bytes([data[index + 1], data[index + 2]]) as usize;
        index += 3;
        let next = index.checked_add(field_len)?;
        if next > payload_end {
            return None;
        }

        let value = &data[index..next];
        index = next;

        match field_type {
            1 if value.len() == 6 => {
                let candidate = format_mac(value);
                if is_valid_mac(&candidate) {
                    base_mac = Some(candidate);
                }
            }
            2 if value.len() == 10 => push_mac_ipv4(&mut addresses, value),
            3 => firmware = printable_string(value),
            6 => display_name = printable_string(value),
            10 if !value.is_empty() => uptime_seconds = read_uint_be(value),
            11 => hostname = printable_string(value),
            12 => platform = printable_string(value),
            13 => essid = printable_string(value),
            14 if !value.is_empty() => {
                wireless_mode = read_uint_be(value).and_then(|value| u32::try_from(value).ok())
            }
            20 => dedicated_product = printable_string(value),

            // Extended tuples seen in newer replies. Only the 6-byte MAC +
            // 4-byte IPv4 prefix is interpreted; remaining metadata is ignored.
            47 | 50 if value.len() >= 10 => push_mac_ipv4(&mut addresses, &value[..10]),
            _ => {}
        }
    }

    dedupe_addresses(&mut addresses);
    if addresses.is_empty() {
        return None;
    }

    let source = source_ip.to_string();
    let primary_ip = select_primary_ip(source_ip, &addresses);
    let mac = base_mac
        .or_else(|| addresses.first().map(|entry| entry.mac.clone()))
        .filter(|value| is_valid_mac(value))?;

    let product = dedicated_product
        .or_else(|| platform.as_deref().and_then(product_from_platform).map(str::to_string))
        .or(display_name);
    let interface_name = interface_name.to_string();

    Some(UbntDevice {
        id: mac.clone(),
        protocol_version: 1,
        primary_ip,
        source_ip: source,
        mac,
        hostname,
        product,
        platform,
        firmware,
        essid,
        wireless_mode,
        uptime_seconds,
        addresses,
        interface_name: interface_name.clone(),
        observed_via: vec![interface_name],
        response_count: 1,
        last_seen_ms: now_ms(),
    })
}

fn push_mac_ipv4(addresses: &mut Vec<DeviceAddress>, value: &[u8]) {
    if value.len() < 10 {
        return;
    }

    let mac = format_mac(&value[..6]);
    let ip = Ipv4Addr::new(value[6], value[7], value[8], value[9]);
    if !is_valid_mac(&mac) || !is_usable_ip(ip) {
        return;
    }

    addresses.push(DeviceAddress {
        mac,
        ip: ip.to_string(),
    });
}

fn select_primary_ip(source: Ipv4Addr, addresses: &[DeviceAddress]) -> String {
    let source_text = source.to_string();

    if is_preferred_ip(source)
        && addresses.iter().any(|entry| entry.ip == source_text)
    {
        return source_text;
    }

    if let Some(ip) = addresses
        .iter()
        .filter_map(|entry| entry.ip.parse::<Ipv4Addr>().ok())
        .find(|ip| is_preferred_ip(*ip))
    {
        return ip.to_string();
    }

    if let Some(ip) = addresses
        .iter()
        .filter_map(|entry| entry.ip.parse::<Ipv4Addr>().ok())
        .find(|ip| is_usable_ip(*ip))
    {
        return ip.to_string();
    }

    source_text
}

fn is_preferred_ip(ip: Ipv4Addr) -> bool {
    is_usable_ip(ip) && !ip.is_link_local()
}

fn is_usable_ip(ip: Ipv4Addr) -> bool {
    !ip.is_unspecified() && !ip.is_broadcast() && !ip.is_loopback() && !ip.is_multicast()
}

fn dedupe_addresses(addresses: &mut Vec<DeviceAddress>) {
    let mut seen = HashSet::new();
    addresses.retain(|entry| seen.insert((entry.mac.clone(), entry.ip.clone())));
}

fn format_mac(bytes: &[u8]) -> String {
    bytes
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(":")
}

fn is_valid_mac(mac: &str) -> bool {
    mac != "00:00:00:00:00:00" && mac != "FF:FF:FF:FF:FF:FF"
}

fn printable_string(bytes: &[u8]) -> Option<String> {
    let value = String::from_utf8_lossy(bytes)
        .trim_matches(char::from(0))
        .trim()
        .chars()
        .filter(|character| !character.is_control() || *character == '\t')
        .take(512)
        .collect::<String>();

    (!value.is_empty()).then_some(value)
}

fn read_uint_be(bytes: &[u8]) -> Option<u64> {
    if bytes.is_empty() || bytes.len() > 8 {
        return None;
    }

    Some(
        bytes
            .iter()
            .fold(0u64, |acc, byte| (acc << 8) | u64::from(*byte)),
    )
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

    fn v1_packet(command: u8, payload: &[u8], declared_delta: i32) -> Vec<u8> {
        let declared = (payload.len() as i32 + declared_delta).max(0) as u16;
        let mut packet = vec![0x01, command];
        packet.extend_from_slice(&declared.to_be_bytes());
        packet.extend_from_slice(payload);
        packet
    }

    fn address_tlv(ip: [u8; 4]) -> Vec<u8> {
        let mut tlv = vec![0x02, 0x00, 0x0A, 0x02, 0x11, 0x22, 0x33, 0x44, 0x55];
        tlv.extend_from_slice(&ip);
        tlv
    }

    #[test]
    fn parses_legacy_v0_device_packet() {
        let mut packet = vec![
            0x00,
            0x02, 0x11, 0x22, 0x33, 0x44, 0x55,
            0xC0, 0xA8, 0x01, 0x14,
            0x00, 0x00, 0x00, 0x05,
        ];
        packet.extend_from_slice(b"v5.6\0");

        let device = parse_discovery_packet(&packet, Ipv4Addr::new(192, 168, 1, 20), "Ethernet")
            .expect("legacy device should parse");

        assert_eq!(device.protocol_version, 0);
        assert_eq!(device.primary_ip, "192.168.1.20");
        assert_eq!(device.mac, "02:11:22:33:44:55");
        assert_eq!(device.firmware.as_deref(), Some("v5.6"));
    }

    #[test]
    fn parses_v1_and_maps_known_platform() {
        let mut payload = address_tlv([192, 168, 50, 20]);
        payload.extend_from_slice(&[0x0B, 0x00, 0x06, b'L', b'A', b'B', b'0', b'0', b'1']);
        payload.extend_from_slice(&[0x0C, 0x00, 0x03, b'L', b'M', b'5']);
        let packet = v1_packet(0, &payload, 0);

        let device = parse_discovery_packet(&packet, Ipv4Addr::new(192, 168, 50, 20), "Ethernet")
            .expect("device should parse");

        assert_eq!(device.product.as_deref(), Some("NanoStation loco M5"));
        assert_eq!(device.hostname.as_deref(), Some("LAB001"));
    }

    #[test]
    fn prefers_configured_ipv4_over_apipa_source() {
        let payload = address_tlv([192, 168, 50, 21]);
        let packet = v1_packet(0, &payload, 0);
        let device = parse_discovery_packet(&packet, Ipv4Addr::new(169, 254, 50, 21), "Ethernet")
            .expect("device should parse");
        assert_eq!(device.primary_ip, "192.168.50.21");
    }

    #[test]
    fn keeps_apipa_when_it_is_the_only_usable_address() {
        let payload = address_tlv([169, 254, 50, 21]);
        let packet = v1_packet(0, &payload, 0);
        let device = parse_discovery_packet(&packet, Ipv4Addr::new(169, 254, 50, 21), "Ethernet")
            .expect("device should parse");
        assert_eq!(device.primary_ip, "169.254.50.21");
    }

    #[test]
    fn combinatorial_v1_command_length_address_matrix() {
        let commands = [0u8, 1, 2];
        let declared_deltas = [-1, 0, 1];
        let with_addresses = [false, true];
        let mut cases = 0;

        for command in commands {
            for delta in declared_deltas {
                for with_address in with_addresses {
                    cases += 1;
                    let payload = if with_address {
                        address_tlv([10, 0, 0, 10])
                    } else {
                        vec![0x0B, 0x00, 0x01, b'x']
                    };
                    let packet = v1_packet(command, &payload, delta);
                    let parsed = parse_discovery_packet(&packet, Ipv4Addr::new(10, 0, 0, 10), "test");
                    let expected_valid = command == 0 && delta == 0 && with_address;
                    assert_eq!(parsed.is_some(), expected_valid, "command={command}, delta={delta}, address={with_address}");
                }
            }
        }

        assert_eq!(cases, 18);
    }

    #[test]
    fn malformed_and_truncated_packets_never_panic() {
        for len in 0..=256usize {
            let mut packet = vec![0u8; len];
            if len > 0 {
                packet[0] = if len % 2 == 0 { 0 } else { 1 };
            }
            if len > 3 && packet[0] == 1 {
                packet[1] = 0;
                packet[2] = 0xFF;
                packet[3] = 0xFF;
            }

            let result = std::panic::catch_unwind(|| {
                parse_discovery_packet(&packet, Ipv4Addr::new(169, 254, 1, 2), "fuzz")
            });
            assert!(result.is_ok(), "parser panicked for len={len}");
        }
    }

    #[test]
    fn rejects_unknown_versions_and_non_discovery_commands() {
        assert!(parse_discovery_packet(&[2, 0, 0, 0], Ipv4Addr::LOCALHOST, "test").is_none());
        assert!(parse_discovery_packet(&[1, 2, 0, 0], Ipv4Addr::LOCALHOST, "test").is_none());
    }

    #[test]
    fn fixture_nanostation_loco_m5_remains_compatible() {
        let packet = include_bytes!("../../tests/fixtures/nanostation-loco-m5-v1.bin");
        let device = parse_discovery_packet(packet, Ipv4Addr::new(192, 168, 50, 20), "Ethernet")
            .expect("fixture should parse");
        assert_eq!(device.mac, "02:11:22:33:44:55");
        assert_eq!(device.primary_ip, "192.168.50.20");
        assert_eq!(device.hostname.as_deref(), Some("LAB001"));
        assert_eq!(device.platform.as_deref(), Some("LM5"));
        assert_eq!(device.product.as_deref(), Some("NanoStation loco M5"));
        assert_eq!(device.essid.as_deref(), Some("LAB-NET"));
    }

    #[test]
    fn fixture_multi_ip_prefers_configured_address_over_apipa() {
        let packet = include_bytes!("../../tests/fixtures/nanostation-5ac-multi-ip-v1.bin");
        let device = parse_discovery_packet(packet, Ipv4Addr::new(169, 254, 50, 21), "Ethernet")
            .expect("fixture should parse");
        assert_eq!(device.primary_ip, "192.168.50.21");
        assert!(device.addresses.iter().any(|address| address.ip == "169.254.50.21"));
        assert!(device.addresses.iter().any(|address| address.ip == "192.168.50.21"));
        assert_eq!(device.product.as_deref(), Some("NanoStation 5AC loco"));
    }

    #[test]
    fn fixture_legacy_v0_remains_compatible() {
        let packet = include_bytes!("../../tests/fixtures/legacy-v0.bin");
        let device = parse_discovery_packet(packet, Ipv4Addr::new(192, 168, 70, 20), "Ethernet")
            .expect("legacy fixture should parse");
        assert_eq!(device.protocol_version, 0);
        assert_eq!(device.primary_ip, "192.168.70.20");
        assert_eq!(device.firmware.as_deref(), Some("v5.6.15"));
    }

    #[test]
    fn rejects_all_zero_or_broadcast_mac() {
        let zero = vec![0x02, 0x00, 0x0A, 0, 0, 0, 0, 0, 0, 10, 0, 0, 1];
        assert!(parse_discovery_packet(&v1_packet(0, &zero, 0), Ipv4Addr::new(10, 0, 0, 1), "test").is_none());

        let broadcast = vec![0x02, 0x00, 0x0A, 255, 255, 255, 255, 255, 255, 10, 0, 0, 1];
        assert!(parse_discovery_packet(&v1_packet(0, &broadcast, 0), Ipv4Addr::new(10, 0, 0, 1), "test").is_none());
    }
}
