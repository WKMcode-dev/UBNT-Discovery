# Relatório de inspeção — 2026-08-14

## Inputs reviewed

- current `UBNT-DISCOVERY-2026` project;
- legacy discovery behavior recovered from the original Ubiquiti JAR/decompilation available in the working session.

The newly attached `codigo-decompilado(1).zip` contains only CFR's `summary.txt`; it does not contain the Java source tree itself. Therefore, protocol/socket verification was performed against the original JAR previously supplied in this work session rather than inventing missing code.

## Root causes found

### 1. Missing wildcard socket

The legacy utility creates both interface-specific UDP sockets and an extra `0.0.0.0:0` socket. The Rust rewrite had only interface-specific sockets.

**Fix:** v0.2.0 restores the wildcard path and sends discovery through it as a compatibility fallback.

### 2. Protocol v0 was rejected

The legacy parser dispatches responses based on byte 0 and supports versions `0` and `1`. The Rust rewrite accepted only `1`.

**Fix:** v0.2.0 implements the legacy v0 structure and retains the v1 TLV parser.

### 3. No actionable network diagnostics

A zero-device result did not reveal whether no UDP response existed or whether packets were received and rejected.

**Fix:** each socket now reports TX/RX/parsed/discarded counts, send/receive errors and up to three HEX samples of unrecognized packets.

### 4. Fake browser fallback obscured field testing

The frontend returned hardcoded devices when Tauri was unavailable.

**Fix:** all demo devices/interfaces were removed. Discovery always calls the Rust backend. Browser-only mode reports that native discovery is unavailable.

### 5. Interface list could become stale

Ethernet can acquire APIPA after the application has already opened.

**Fix:** interfaces are enumerated again immediately before each scan.

## Expected field-test outcome

After a scan, the diagnostic panel should make one of these states explicit:

- **RX 0:** no UDP return reached the process;
- **RX > 0 / parsed 0:** device responded but parser needs another compatibility case; HEX sample is available;
- **parsed > 0:** device data was recognized and deduplicated into the device list.
