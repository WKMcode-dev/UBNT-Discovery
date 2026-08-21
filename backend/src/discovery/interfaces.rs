use crate::device::LocalInterface;
use if_addrs::{get_if_addrs, IfAddr};
use std::{collections::BTreeMap, net::Ipv4Addr};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InterfaceBinding {
    pub name: String,
    pub local_ip: Ipv4Addr,
    pub broadcast_ip: Ipv4Addr,
}

pub fn list_interfaces() -> Result<Vec<LocalInterface>, String> {
    let mut grouped: BTreeMap<String, Vec<String>> = BTreeMap::new();

    for interface in get_if_addrs().map_err(|error| error.to_string())? {
        let IfAddr::V4(v4) = interface.addr else {
            continue;
        };

        if should_ignore(v4.ip) {
            continue;
        }

        grouped
            .entry(interface.name)
            .or_default()
            .push(v4.ip.to_string());
    }

    Ok(grouped
        .into_iter()
        .map(|(name, mut addresses)| {
            addresses.sort();
            addresses.dedup();
            LocalInterface { name, addresses }
        })
        .collect())
}

pub fn ipv4_bindings(selected_interface: Option<&str>) -> Result<Vec<InterfaceBinding>, String> {
    let mut bindings = Vec::new();

    for interface in get_if_addrs().map_err(|error| error.to_string())? {
        if selected_interface.is_some_and(|selected| selected != interface.name.as_str()) {
            continue;
        }

        let IfAddr::V4(v4) = interface.addr else {
            continue;
        };

        if should_ignore(v4.ip) {
            continue;
        }

        // `if-addrs` normally exposes the broadcast address supplied by the OS.
        // If Windows does not report one, calculate it from IP + netmask.
        let broadcast_ip = v4
            .broadcast
            .unwrap_or_else(|| calculate_broadcast(v4.ip, v4.netmask));

        bindings.push(InterfaceBinding {
            name: interface.name,
            local_ip: v4.ip,
            broadcast_ip,
        });
    }

    bindings.sort_by(|a, b| {
        a.name
            .cmp(&b.name)
            .then(a.local_ip.octets().cmp(&b.local_ip.octets()))
    });
    bindings.dedup();
    Ok(bindings)
}

fn calculate_broadcast(ip: Ipv4Addr, netmask: Ipv4Addr) -> Ipv4Addr {
    let ip = u32::from(ip);
    let mask = u32::from(netmask);
    Ipv4Addr::from(ip | !mask)
}

fn should_ignore(ip: Ipv4Addr) -> bool {
    // Deliberately DO NOT ignore 169.254.0.0/16 (APIPA/link-local).
    // A notebook connected directly to an unconfigured radio often receives
    // an address in this range, and that is precisely a discovery use-case.
    ip.is_loopback() || ip.is_unspecified()
}

#[cfg(test)]
mod tests {
    use super::calculate_broadcast;
    use std::net::Ipv4Addr;

    #[test]
    fn calculates_regular_subnet_broadcast() {
        assert_eq!(
            calculate_broadcast(
                Ipv4Addr::new(172, 20, 21, 10),
                Ipv4Addr::new(255, 255, 255, 0),
            ),
            Ipv4Addr::new(172, 20, 21, 255)
        );
    }

    #[test]
    fn calculates_apipa_broadcast() {
        assert_eq!(
            calculate_broadcast(
                Ipv4Addr::new(169, 254, 187, 201),
                Ipv4Addr::new(255, 255, 0, 0),
            ),
            Ipv4Addr::new(169, 254, 255, 255)
        );
    }
}
