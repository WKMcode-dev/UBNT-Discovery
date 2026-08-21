import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8')
const config = JSON.parse(read('backend/tauri.conf.json'))
const capability = JSON.parse(read('backend/capabilities/default.json'))
const commands = read('backend/src/commands/mod.rs')
const scanner = read('backend/src/discovery/scanner.rs')
const database = read('backend/src/persistence/database.rs')
const cargo = read('backend/Cargo.toml')
const lib = read('backend/src/lib.rs')
const networkDiagnostics = read('backend/src/network/diagnostics.rs')
const rootPackage = JSON.parse(read('package.json'))
const frontendPackage = JSON.parse(read('frontend/package.json'))

const violations = []
const check = (condition, message) => { if (!condition) violations.push(message) }

const csp = config?.app?.security?.csp
check(csp && typeof csp === 'object', 'Production CSP must be configured and must not be null.')
const cspText = JSON.stringify(csp ?? {})
check(!cspText.includes("'unsafe-eval'"), "CSP must not allow 'unsafe-eval'.")
check(!cspText.includes('https:') && !cspText.includes('http:*'), 'Production CSP must not broadly allow remote HTTP(S).')
check(config?.app?.security?.freezePrototype === true, 'freezePrototype must remain enabled.')
check(config?.app?.security?.dangerousDisableAssetCspModification === false, 'Tauri CSP asset modification must remain enabled.')

const permissions = Array.isArray(capability.permissions) ? capability.permissions.join(' ') : ''
check(Array.isArray(capability.permissions) && capability.permissions.includes('core:event:default'), 'Real-time discovery requires only the minimal core:event:default capability.')

for (const [label, pkg] of [['root', rootPackage], ['frontend', frontendPackage]]) {
  check(!pkg.dependencies?.update && !pkg.devDependencies?.update, `Legacy npm package \"update\" must not be installed in ${label}.`)
}
check(rootPackage.version === frontendPackage.version && rootPackage.version === config.version, 'Root/frontend/Tauri versions must remain aligned.')

for (const dangerous of ['shell', 'fs:', 'http:', 'process:', 'updater:']) {
  check(!permissions.includes(dangerous), `Capability unexpectedly exposes ${dangerous}.`)
}

check(!commands.includes('Command::new("cmd")'), 'Backend must not invoke cmd.exe to open device panels.')
check(!commands.includes('Command::new("powershell")'), 'Backend must not invoke PowerShell.')
check(commands.includes('state.contains(&ip)?'), 'Panel opening must be bound to the most recent discovery allow-list.')
check(commands.includes('"http" => Ok("http")') && commands.includes('"https" => Ok("https")'), 'Panel protocol allow-list is missing.')
check(scanner.includes('[0x01, 0x00, 0x00, 0x00]'), 'Discovery compatibility packet changed unexpectedly.')
check(scanner.includes('Ipv4Addr::new(233, 89, 188, 1)'), 'Legacy multicast target changed unexpectedly.')
check(scanner.includes('Ipv4Addr::BROADCAST'), 'Limited broadcast target changed unexpectedly.')
check(scanner.includes('Ipv4Addr::UNSPECIFIED'), 'Wildcard compatibility socket changed unexpectedly.')
check(scanner.includes('scan_streaming'), 'Real-time discovery entry point is missing.')
check(scanner.includes('AtomicBool') && scanner.includes('Ordering::Relaxed'), 'Cooperative discovery cancellation is missing.')
check(commands.includes('begin_scan') && commands.includes('stop_scan'), 'Single-scan/cancellation guard is missing.')
check(commands.includes('app_for_scan.emit("discovery-device"'), 'Real-time discovery event emission is missing.')
check(commands.includes('sanitize_notification_text'), 'Native notification text must be bounded in Rust.')
check(cargo.includes('tauri-plugin-notification'), 'Native notification plugin is missing.')
check(config?.bundle?.targets === 'nsis', 'Stable Windows release must target an NSIS setup.exe.')

// Persistence guardrails: local-only SQLite, parameterized queries and no credential vault.
check(cargo.includes('rusqlite') && cargo.includes('"bundled"'), 'SQLite must use the bundled rusqlite backend for deterministic desktop builds.')
check(lib.includes('app_data_dir()'), 'Database must remain inside the Tauri application data directory.')
check(database.includes('PRAGMA foreign_keys = ON'), 'SQLite foreign-key enforcement must remain enabled.')
check(database.includes('PRAGMA journal_mode = WAL'), 'SQLite WAL mode must remain configured.')
check(database.includes('params!['), 'Persistence queries must remain parameterized.')
check(!database.includes('format!("SELECT') && !database.includes('format!("INSERT') && !database.includes('format!("UPDATE'), 'SQL statements must not be constructed with format!().')
check(database.includes('sanitize_annotation'), 'Renderer-controlled annotations must be sanitized again in Rust.')
check(database.includes('monitoring_samples'), 'Monitoring persistence table is missing.')
check(database.includes('inventory_snapshots') && database.includes('snapshot_devices'), 'Inventory snapshot tables are missing.')
check(database.includes('audit_log'), 'Local audit table is missing.')
check(database.includes('PRAGMA user_version = 3'), 'SQLite schema v3 migration is missing.')
check(database.includes('sanitize_snapshot_name'), 'Snapshot names must be bounded/sanitized in Rust.')
check(database.includes('sanitize_audit_action'), 'Audit actions must use a fixed Rust allow-list.')
check(database.includes('MAX_SNAPSHOTS: u64 = 200'), 'Snapshot growth limit is missing or changed unexpectedly.')
check(database.includes('MAX_AUDIT_ENTRIES: u64 = 5_000'), 'Audit growth limit is missing or changed unexpectedly.')
check(database.includes('const ALLOWED: &[&str]'), 'Audit action allow-list must remain explicit.')
check(lib.includes('create_inventory_snapshot') && lib.includes('compare_inventory_snapshots') && lib.includes('list_audit_entries'), 'v0.6 snapshot/audit commands must remain explicitly registered.')
check(networkDiagnostics.includes('TcpStream::connect_timeout'), 'Service diagnostics must use bounded TCP connect timeouts.')
check(networkDiagnostics.includes('value.clamp(MIN_PROBE_TIMEOUT_MS, MAX_PROBE_TIMEOUT_MS)'), 'Probe timeout must be bounded in Rust.')
check(commands.includes('somente um IPv4 retornado pelo último discovery real'), 'Service probes must remain bound to the latest real discovery allow-list.')
check(commands.includes('state.contains_device_ip(&device_id, &ip)?'), 'Service probes must verify device/IP ownership in the latest discovery session.')
for (const secretField of ['password TEXT', 'credential TEXT', 'secret TEXT', 'private_key TEXT']) {
  check(!database.toLowerCase().includes(secretField), `Persistent credential field detected: ${secretField}`)
}

const sourceRoots = ['frontend/src', 'backend/src']
const banned = [
  ['dangerouslySetInnerHTML', 'React dangerouslySetInnerHTML is not allowed.'],
  ['eval(', 'eval() is not allowed.'],
  ['new Function(', 'dynamic Function construction is not allowed.'],
  ['DEMO_DEVICES', 'Demo/mocked device data is not allowed in production source.'],
  ['Command::new(', 'Native process spawning is not allowed in application source.'],
  ['std::process::Command', 'Direct std::process::Command usage is not allowed.'],
]

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}

for (const sourceRoot of sourceRoots) {
  for (const file of walk(path.join(root, sourceRoot))) {
    if (!/\.(rs|ts|tsx|js|jsx)$/.test(file)) continue
    const source = fs.readFileSync(file, 'utf8')
    for (const [token, message] of banned) check(!source.includes(token), `${message} (${path.relative(root, file)})`)
  }
}

if (violations.length) {
  console.error(`Security check failed with ${violations.length} violation(s):`)
  for (const violation of violations) console.error(` - ${violation}`)
  process.exit(1)
}

console.log('Security check passed: v1.0.3 dependency hygiene, discovery invariants, real-time events/cancellation, CSP, minimal capabilities, bounded notifications/probes, SQLite schema v3, NSIS release target, snapshots and audit guardrails are intact.')
