# Protocol fixtures

Deterministic binary fixtures used by parser regression tests.

- `nanostation-loco-m5-v1.bin` reproduces the **field structure** needed for a v1 NanoStation-style reply using synthetic MAC/IP/hostname/ESSID values.
- `nanostation-5ac-multi-ip-v1.bin` exercises configured private IPv4 + APIPA/link-local using synthetic identifiers.
- `legacy-v0.bin` exercises the legacy v0 response layout with synthetic identifiers.

The fixtures intentionally contain **no production MAC addresses, internal company IPv4s, credentials, authentication material or proprietary source code**. They encode only the minimum discovery-response structure needed for interoperability regression testing.
