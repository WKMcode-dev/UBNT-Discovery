export interface DeviceAddress {
  mac: string
  ip: string
}

export interface UbntDevice {
  id: string
  protocolVersion: number
  primaryIp: string
  sourceIp: string
  mac: string
  hostname?: string | null
  product?: string | null
  platform?: string | null
  firmware?: string | null
  essid?: string | null
  wirelessMode?: number | null
  uptimeSeconds?: number | null
  addresses: DeviceAddress[]
  interfaceName: string
  observedVia: string[]
  responseCount: number
  lastSeenMs: number
}

export interface LocalInterface {
  name: string
  addresses: string[]
}

export interface DiscoverySocketTrace {
  label: string
  localAddress: string
  targets: string[]
  packetsSent: number
  packetsReceived: number
  parsedPackets: number
  discardedPackets: number
  errors: string[]
  unknownSamples: string[]
}

export interface DiscoveryDiagnostics {
  durationMs: number
  socketsOpened: number
  packetsSent: number
  packetsReceived: number
  parsedPackets: number
  discardedPackets: number
  interfacesScanned: string[]
  warnings: string[]
  sockets: DiscoverySocketTrace[]
}

export interface DiscoveryResult {
  devices: UbntDevice[]
  diagnostics: DiscoveryDiagnostics
}

export interface ScanOptionsInput {
  interfaceName: string | null
  scanWindowMs: number
  sendRounds: number
  retryGapMs: number
  quietAfterFirstDeviceMs: number
  receiveTimeoutMs: number
}
