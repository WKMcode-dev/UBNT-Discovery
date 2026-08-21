import { invoke } from '@tauri-apps/api/core'
import type { PanelProtocol } from '../config/settings'
import type { DiscoveryResult, LocalInterface, ScanOptionsInput } from '../types/device'
import type { InterfaceDiagnostic, MonitoringSample, ServiceProbeResult } from '../types/diagnostics'
import type {
  AuditEntry,
  DeviceAnnotationInput,
  DeviceEvent,
  InventorySummary,
  SnapshotDiff,
  SnapshotSummary,
  StorageInfo,
  StoredDevice,
} from '../types/inventory'

export function isTauriRuntime() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function requireTauri() {
  if (!isTauriRuntime()) {
    throw new Error('Backend real indisponível no navegador. Execute "npm run dev" na raiz para abrir Tauri + Rust.')
  }
}

export async function discoverDevices(options: ScanOptionsInput): Promise<DiscoveryResult> {
  requireTauri()
  return invoke<DiscoveryResult>('discover_devices', { options })
}

export async function stopDiscovery(): Promise<boolean> {
  requireTauri()
  return invoke<boolean>('stop_discovery')
}

export async function sendNativeNotification(title: string, body: string): Promise<boolean> {
  requireTauri()
  return invoke<boolean>('send_native_notification', { title, body })
}

export async function listNetworkInterfaces(): Promise<LocalInterface[]> {
  requireTauri()
  return invoke<LocalInterface[]>('list_network_interfaces')
}

export async function openDevicePanel(ip: string, protocol: PanelProtocol): Promise<void> {
  requireTauri()
  await invoke('open_device_panel', { ip, protocol })
}

export async function listStoredDevices(): Promise<StoredDevice[]> {
  requireTauri()
  return invoke<StoredDevice[]>('list_stored_devices')
}

export async function listDeviceEvents(deviceId?: string | null, limit = 200): Promise<DeviceEvent[]> {
  requireTauri()
  return invoke<DeviceEvent[]>('list_device_events', { deviceId: deviceId || null, limit })
}

export async function updateDeviceAnnotation(input: DeviceAnnotationInput): Promise<StoredDevice> {
  requireTauri()
  return invoke<StoredDevice>('update_device_annotation', { input })
}

export async function getInventorySummary(): Promise<InventorySummary> {
  requireTauri()
  return invoke<InventorySummary>('get_inventory_summary')
}

export async function getStorageInfo(): Promise<StorageInfo> {
  requireTauri()
  return invoke<StorageInfo>('get_storage_info')
}

export async function clearDeviceHistory(): Promise<number> {
  requireTauri()
  return invoke<number>('clear_device_history')
}

export async function pruneDeviceHistory(retentionDays: number): Promise<number> {
  requireTauri()
  return invoke<number>('prune_device_history', { retentionDays })
}

export async function getNetworkDiagnostics(): Promise<InterfaceDiagnostic[]> {
  requireTauri()
  return invoke<InterfaceDiagnostic[]>('get_network_diagnostics')
}

export async function probeDeviceServices(deviceId: string, ip: string, timeoutMs: number): Promise<ServiceProbeResult> {
  requireTauri()
  return invoke<ServiceProbeResult>('probe_device_services', { deviceId, ip, timeoutMs })
}

export async function listMonitoringSamples(deviceId: string, limit = 100): Promise<MonitoringSample[]> {
  requireTauri()
  return invoke<MonitoringSample[]>('list_monitoring_samples', { deviceId, limit })
}

export async function pruneMonitoringSamples(retentionDays: number): Promise<number> {
  requireTauri()
  return invoke<number>('prune_monitoring_samples', { retentionDays })
}

export async function createInventorySnapshot(name?: string): Promise<SnapshotSummary> {
  requireTauri()
  return invoke<SnapshotSummary>('create_inventory_snapshot', { name: name?.trim() || null })
}

export async function listInventorySnapshots(limit = 50): Promise<SnapshotSummary[]> {
  requireTauri()
  return invoke<SnapshotSummary[]>('list_inventory_snapshots', { limit })
}

export async function compareInventorySnapshots(leftId: number, rightId: number): Promise<SnapshotDiff> {
  requireTauri()
  return invoke<SnapshotDiff>('compare_inventory_snapshots', { leftId, rightId })
}

export async function deleteInventorySnapshot(snapshotId: number): Promise<boolean> {
  requireTauri()
  return invoke<boolean>('delete_inventory_snapshot', { snapshotId })
}

export async function listAuditEntries(limit = 200): Promise<AuditEntry[]> {
  requireTauri()
  return invoke<AuditEntry[]>('list_audit_entries', { limit })
}
