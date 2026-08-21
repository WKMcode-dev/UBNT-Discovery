import type { StoredDevice } from './inventory'

export interface InterfaceDiagnostic {
  name: string
  localIp: string
  netmask: string
  broadcastIp: string
  isApipa: boolean
  isPrivate: boolean
  isLoopback: boolean
  modeHint: 'bench' | 'lan' | 'other' | 'ignored' | string
}

export interface PortProbe {
  port: number
  reachable: boolean
  latencyMs?: number | null
  error?: string | null
}

export interface ServiceProbeResult {
  deviceId: string
  ip: string
  checkedAtMs: number
  timeoutMs: number
  http: PortProbe
  https: PortProbe
  bestLatencyMs?: number | null
  serviceStatus: 'http_https' | 'http' | 'https' | 'unavailable' | string
  persistenceWarning?: string | null
}

export interface MonitoringSample {
  id: number
  deviceId: string
  ip: string
  serviceStatus: string
  httpReachable: boolean
  httpsReachable: boolean
  bestLatencyMs?: number | null
  checkedAtMs: number
}

export type DeviceHealthStatus = 'online' | 'unstable' | 'offline' | 'unknown'

export function deriveDeviceHealth(
  device: StoredDevice,
  samples: MonitoringSample[],
  nowMs: number,
  offlineAfterSeconds: number,
): DeviceHealthStatus {
  const offlineWindowMs = Math.max(30, Math.min(86_400, offlineAfterSeconds)) * 1000
  if (nowMs - device.lastSeenMs <= offlineWindowMs) return 'online'

  const recent = samples.slice(0, 3)
  if (recent.length === 0) return 'unknown'
  const reachable = recent.map((sample) => sample.httpReachable || sample.httpsReachable)
  if (reachable.some(Boolean) && reachable.some((value) => !value)) return 'unstable'
  if (reachable[0]) return 'online'
  if (recent.length >= 3 && reachable.every((value) => !value)) return 'offline'
  return 'unknown'
}

export function benchRecommendation(interfaces: InterfaceDiagnostic[]) {
  const bench = interfaces.find((item) => item.modeHint === 'bench' && !item.isLoopback)
  if (bench) {
    return {
      level: 'ready' as const,
      title: 'Cenário de bancada detectado',
      message: `${bench.name} está com IPv4 link-local ${bench.localIp}. É uma boa candidata para conexão direta com a antena.`,
      interfaceName: bench.name,
    }
  }

  const lan = interfaces.find((item) => item.modeHint === 'lan' && !item.isLoopback)
  if (lan) {
    return {
      level: 'lan' as const,
      title: 'Interface LAN disponível',
      message: `${lan.name} está em ${lan.localIp}. O discovery pode alcançar equipamentos da mesma rede/broadcast.`,
      interfaceName: lan.name,
    }
  }

  return {
    level: 'warning' as const,
    title: 'Nenhuma interface IPv4 adequada',
    message: 'Conecte a Ethernet e aguarde o Windows atribuir um IPv4 ou endereço APIPA 169.254.x.x.',
    interfaceName: null,
  }
}
