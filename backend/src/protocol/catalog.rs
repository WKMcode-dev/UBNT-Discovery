/// Small clean-room catalog for common platform identifiers encountered by the
/// discovery protocol. Dedicated product TLVs always take precedence.
pub fn product_from_platform(platform: &str) -> Option<&'static str> {
    match platform.trim() {
        "LM2" => Some("NanoStation loco M2"),
        "LM5" => Some("NanoStation loco M5"),
        "N2N" => Some("NanoStation M2"),
        "N5N" => Some("NanoStation M5"),
        "R2N" => Some("Rocket M2"),
        "R5N" => Some("Rocket M5"),
        "B2N" => Some("Bullet M2"),
        "B5N" => Some("Bullet M5"),
        "AG2" => Some("AirGrid M2"),
        "AG5" | "AG5-HP" => Some("AirGrid M5"),
        "NB2" => Some("NanoBridge M2"),
        "NB5" => Some("NanoBridge M5"),
        "PB5" => Some("PowerBridge M5"),
        "RTR" => Some("EdgeRouter"),
        "ERLite-3" => Some("EdgeRouter Lite"),
        "UDRULT" => Some("Cloud Gateway Ultra"),
        "Loco5AC" => Some("NanoStation 5AC loco"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_known_platforms_without_guessing_unknown_ones() {
        assert_eq!(product_from_platform("LM5"), Some("NanoStation loco M5"));
        assert_eq!(product_from_platform(" UDRULT "), Some("Cloud Gateway Ultra"));
        assert_eq!(product_from_platform("something-new"), None);
    }
}
