use serde::{Deserialize, Serialize};

pub const DEFAULT_SCAN_WINDOW_MS: u64 = 5_200;
pub const DEFAULT_SEND_ROUNDS: u8 = 3;
pub const DEFAULT_RETRY_GAP_MS: u64 = 140;
pub const DEFAULT_QUIET_AFTER_FIRST_MS: u64 = 850;
pub const DEFAULT_RECEIVE_TIMEOUT_MS: u64 = 220;

const MIN_SCAN_WINDOW_MS: u64 = 2_000;
const MAX_SCAN_WINDOW_MS: u64 = 10_000;
const MIN_SEND_ROUNDS: u8 = 1;
const MAX_SEND_ROUNDS: u8 = 5;
const MIN_RETRY_GAP_MS: u64 = 50;
const MAX_RETRY_GAP_MS: u64 = 500;
const MIN_QUIET_AFTER_FIRST_MS: u64 = 300;
const MAX_QUIET_AFTER_FIRST_MS: u64 = 2_500;
const MIN_RECEIVE_TIMEOUT_MS: u64 = 100;
const MAX_RECEIVE_TIMEOUT_MS: u64 = 1_000;
const MAX_INTERFACE_NAME_LEN: usize = 128;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ScanOptions {
    pub interface_name: Option<String>,
    pub scan_window_ms: u64,
    pub send_rounds: u8,
    pub retry_gap_ms: u64,
    pub quiet_after_first_device_ms: u64,
    pub receive_timeout_ms: u64,
}

impl Default for ScanOptions {
    fn default() -> Self {
        Self {
            interface_name: None,
            scan_window_ms: DEFAULT_SCAN_WINDOW_MS,
            send_rounds: DEFAULT_SEND_ROUNDS,
            retry_gap_ms: DEFAULT_RETRY_GAP_MS,
            quiet_after_first_device_ms: DEFAULT_QUIET_AFTER_FIRST_MS,
            receive_timeout_ms: DEFAULT_RECEIVE_TIMEOUT_MS,
        }
    }
}

impl ScanOptions {
    pub fn validated(mut self) -> Result<Self, String> {
        self.interface_name = normalize_interface_name(self.interface_name)?;
        self.scan_window_ms = self
            .scan_window_ms
            .clamp(MIN_SCAN_WINDOW_MS, MAX_SCAN_WINDOW_MS);
        self.send_rounds = self.send_rounds.clamp(MIN_SEND_ROUNDS, MAX_SEND_ROUNDS);
        self.retry_gap_ms = self.retry_gap_ms.clamp(MIN_RETRY_GAP_MS, MAX_RETRY_GAP_MS);
        self.quiet_after_first_device_ms = self
            .quiet_after_first_device_ms
            .clamp(MIN_QUIET_AFTER_FIRST_MS, MAX_QUIET_AFTER_FIRST_MS)
            .min(self.scan_window_ms.saturating_sub(250).max(MIN_QUIET_AFTER_FIRST_MS));
        self.receive_timeout_ms = self
            .receive_timeout_ms
            .clamp(MIN_RECEIVE_TIMEOUT_MS, MAX_RECEIVE_TIMEOUT_MS);
        Ok(self)
    }
}

fn normalize_interface_name(value: Option<String>) -> Result<Option<String>, String> {
    let Some(value) = value else {
        return Ok(None);
    };

    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    if trimmed.len() > MAX_INTERFACE_NAME_LEN || trimmed.chars().any(char::is_control) {
        return Err("Nome da interface de rede inválido.".to_string());
    }

    Ok(Some(trimmed.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamps_combinatorial_scan_settings() {
        let windows = [0, 2_000, 5_200, 50_000];
        let rounds = [0, 1, 3, 9];
        let gaps = [0, 50, 140, 5_000];
        let quiets = [0, 300, 850, 9_000];
        let receives = [0, 100, 220, 9_000];
        let mut cases = 0usize;

        for window in windows {
            for rounds in rounds {
                for gap in gaps {
                    for quiet in quiets {
                        for receive in receives {
                            cases += 1;
                            let validated = ScanOptions {
                                interface_name: Some(" Ethernet ".into()),
                                scan_window_ms: window,
                                send_rounds: rounds,
                                retry_gap_ms: gap,
                                quiet_after_first_device_ms: quiet,
                                receive_timeout_ms: receive,
                            }
                            .validated()
                            .expect("configuration should sanitize");

                            assert!((MIN_SCAN_WINDOW_MS..=MAX_SCAN_WINDOW_MS).contains(&validated.scan_window_ms));
                            assert!((MIN_SEND_ROUNDS..=MAX_SEND_ROUNDS).contains(&validated.send_rounds));
                            assert!((MIN_RETRY_GAP_MS..=MAX_RETRY_GAP_MS).contains(&validated.retry_gap_ms));
                            assert!((MIN_QUIET_AFTER_FIRST_MS..=MAX_QUIET_AFTER_FIRST_MS).contains(&validated.quiet_after_first_device_ms));
                            assert!((MIN_RECEIVE_TIMEOUT_MS..=MAX_RECEIVE_TIMEOUT_MS).contains(&validated.receive_timeout_ms));
                            assert!(validated.quiet_after_first_device_ms < validated.scan_window_ms);
                            assert_eq!(validated.interface_name.as_deref(), Some("Ethernet"));
                        }
                    }
                }
            }
        }

        assert_eq!(cases, 4 * 4 * 4 * 4 * 4);
    }

    #[test]
    fn rejects_control_characters_and_oversized_interface_names() {
        assert!(ScanOptions {
            interface_name: Some("Ethernet\nInjected".into()),
            ..Default::default()
        }
        .validated()
        .is_err());

        assert!(ScanOptions {
            interface_name: Some("x".repeat(MAX_INTERFACE_NAME_LEN + 1)),
            ..Default::default()
        }
        .validated()
        .is_err());
    }
}
