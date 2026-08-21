import type { StoredDevice } from './inventory'

export type InsightSeverity = 'critical' | 'warning' | 'info'
export type InsightType = 'duplicate_ip' | 'duplicate_hostname' | 'stale_devices' | 'link_local' | 'unknown_firmware'

export interface InventoryInsight {
  id: string
  type: InsightType
  severity: InsightSeverity
  title: string
  description: string
  deviceIds: string[]
  values: string[]
}

export interface InsightOptions {
  staleAfterHours: number
  showLinkLocalInsights: boolean
  showUnknownFirmwareInsights: boolean
  duplicateHostnameWarnings: boolean
}

export interface TopologyGroup {
  interfaceName: string
  devices: StoredDevice[]
  recentCount: number
  staleCount: number
}
