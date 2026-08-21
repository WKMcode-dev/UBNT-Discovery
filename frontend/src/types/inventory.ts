export interface StoredAddress {
  mac: string
  ip: string
  firstSeenMs: number
  lastSeenMs: number
}

export interface StoredDevice {
  id: string
  mac: string
  primaryIp: string
  sourceIp: string
  hostname?: string | null
  product?: string | null
  platform?: string | null
  firmware?: string | null
  essid?: string | null
  interfaceName: string
  protocolVersion: number
  firstSeenMs: number
  lastSeenMs: number
  seenCount: number
  favorite: boolean
  alias: string
  notes: string
  tags: string[]
  addresses: StoredAddress[]
}

export interface DeviceEvent {
  id: number
  deviceId: string
  eventType: string
  fieldName?: string | null
  previousValue?: string | null
  newValue?: string | null
  timestampMs: number
}

export interface DeviceAnnotationInput {
  deviceId: string
  alias: string
  favorite: boolean
  notes: string
  tags: string[]
}

export interface ModelCount {
  label: string
  count: number
}

export interface InventorySummary {
  generatedAtMs: number
  totalDevices: number
  favorites: number
  seenLast24h: number
  changedLast24h: number
  modelCounts: ModelCount[]
}

export interface StorageInfo {
  databasePath: string
  schemaVersion: number
  deviceCount: number
  eventCount: number
  monitoringSampleCount: number
  snapshotCount: number
  auditEntryCount: number
}

export interface SnapshotSummary {
  id: number
  name: string
  createdAtMs: number
  deviceCount: number
}

export interface SnapshotChange {
  deviceId: string
  displayName: string
  changeType: 'added' | 'removed' | 'changed' | string
  changedFields: string[]
  beforeIp?: string | null
  afterIp?: string | null
}

export interface SnapshotDiff {
  left: SnapshotSummary
  right: SnapshotSummary
  added: SnapshotChange[]
  removed: SnapshotChange[]
  changed: SnapshotChange[]
}

export interface AuditEntry {
  id: number
  action: string
  deviceId?: string | null
  detail: string
  timestampMs: number
}
