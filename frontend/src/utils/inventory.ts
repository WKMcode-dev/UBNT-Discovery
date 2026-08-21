import type { DeviceAnnotationInput, DeviceEvent, StoredDevice } from '../types/inventory'

export type StoredDeviceStatus = 'online' | 'offline'

export function storedDeviceDisplayName(device: StoredDevice) {
  return device.alias || device.product || device.hostname || device.platform || 'Dispositivo Ubiquiti'
}

export function storedDeviceStatus(
  device: Pick<StoredDevice, 'lastSeenMs'>,
  nowMs: number,
  offlineAfterSeconds: number,
): StoredDeviceStatus {
  const threshold = Math.max(30, Math.min(86400, offlineAfterSeconds)) * 1000
  return nowMs - device.lastSeenMs <= threshold ? 'online' : 'offline'
}

export function matchesStoredDevice(device: StoredDevice, query: string) {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return true
  return [
    device.alias,
    device.primaryIp,
    device.sourceIp,
    device.mac,
    device.hostname,
    device.product,
    device.platform,
    device.firmware,
    device.essid,
    device.interfaceName,
    device.notes,
    ...device.tags,
    ...device.addresses.flatMap((address) => [address.ip, address.mac]),
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(normalized))
}

export function sanitizeAnnotationDraft(input: DeviceAnnotationInput): DeviceAnnotationInput {
  const clean = (value: string, max: number, multiline = false) => value
    .trim()
    .split('')
    .filter((character) => {
      const code = character.charCodeAt(0)
      if (character === '\n' || character === '\r' || character === '\t') return multiline || character === '\t'
      return code > 31 && code !== 127
    })
    .join('')
    .slice(0, max)

  const seen = new Set<string>()
  const tags = input.tags
    .map((tag) => clean(tag, 32))
    .filter(Boolean)
    .filter((tag) => {
      const key = tag.toLocaleLowerCase('pt-BR')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 12)

  return {
    deviceId: clean(input.deviceId, 128),
    alias: clean(input.alias, 80),
    favorite: Boolean(input.favorite),
    notes: clean(input.notes, 1200, true),
    tags,
  }
}

export function eventLabel(event: DeviceEvent) {
  const labels: Record<string, string> = {
    new_device: 'Novo dispositivo',
    ip_changed: 'IP alterado',
    firmware_changed: 'Firmware alterado',
    hostname_changed: 'Hostname alterado',
    essid_changed: 'ESSID alterado',
    product_changed: 'Produto alterado',
    platform_changed: 'Plataforma alterada',
    device_returned: 'Dispositivo retornou',
  }
  return labels[event.eventType] ?? event.eventType.replaceAll('_', ' ')
}

export function eventTone(event: DeviceEvent): 'info' | 'success' | 'warning' {
  if (event.eventType === 'new_device' || event.eventType === 'device_returned') return 'success'
  if (event.eventType.includes('changed')) return 'warning'
  return 'info'
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()) {
  const diffSeconds = Math.max(0, Math.round((nowMs - timestampMs) / 1000))
  if (diffSeconds < 10) return 'agora'
  if (diffSeconds < 60) return `há ${diffSeconds}s`
  const minutes = Math.floor(diffSeconds / 60)
  if (minutes < 60) return `há ${minutes}min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours}h`
  const days = Math.floor(hours / 24)
  return `há ${days}d`
}

export function formatDateTime(timestampMs: number) {
  if (!timestampMs) return '—'
  return new Date(timestampMs).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

export function storedDevicesToCsv(devices: StoredDevice[]) {
  const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const header = ['Apelido', 'Produto', 'IP atual', 'MAC', 'Hostname', 'Plataforma', 'Firmware', 'ESSID', 'Favorito', 'Tags', 'Primeiro visto', 'Último visto', 'Vezes encontrado']
  const rows = devices.map((device) => [
    device.alias,
    device.product,
    device.primaryIp,
    device.mac,
    device.hostname,
    device.platform,
    device.firmware,
    device.essid,
    device.favorite ? 'Sim' : 'Não',
    device.tags.join(' | '),
    new Date(device.firstSeenMs).toISOString(),
    new Date(device.lastSeenMs).toISOString(),
    device.seenCount,
  ])
  return [header, ...rows].map((row) => row.map(escape).join(',')).join('\r\n')
}
