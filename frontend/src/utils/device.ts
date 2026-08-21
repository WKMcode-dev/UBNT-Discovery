import type { UbntDevice } from '../types/device'

const WIRELESS_MODES: Record<number, string> = {
  0: 'Auto',
  1: 'Ad-hoc',
  2: 'Station',
  3: 'Access Point',
  4: 'Repeater',
  5: 'Secondary',
  6: 'Monitor',
}

export function deviceDisplayName(device: UbntDevice) {
  return device.product || device.hostname || device.platform || 'Dispositivo Ubiquiti'
}

export function wirelessModeLabel(mode?: number | null) {
  if (mode == null) return '—'
  return WIRELESS_MODES[mode] ?? `Desconhecido (${mode})`
}

export function formatUptime(seconds?: number | null) {
  if (seconds == null) return '—'

  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)

  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function matchesDevice(device: UbntDevice, query: string) {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return true

  return [
    device.primaryIp,
    device.sourceIp,
    device.mac,
    device.hostname,
    device.product,
    device.platform,
    device.firmware,
    device.essid,
    device.interfaceName,
    wirelessModeLabel(device.wirelessMode),
    ...device.observedVia,
    ...device.addresses.flatMap((address) => [address.ip, address.mac]),
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(normalized))
}

export function devicesToCsv(devices: UbntDevice[]) {
  const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const header = [
    'Produto',
    'Protocolo',
    'IP principal',
    'MAC',
    'Hostname',
    'Plataforma',
    'Firmware',
    'ESSID',
    'Modo wireless',
    'Interface local',
    'Observado via',
    'Respostas',
    'Outros IPs',
  ]

  const rows = devices.map((device) => [
    deviceDisplayName(device),
    `v${device.protocolVersion}`,
    device.primaryIp,
    device.mac,
    device.hostname,
    device.platform,
    device.firmware,
    device.essid,
    wirelessModeLabel(device.wirelessMode),
    device.interfaceName,
    device.observedVia.join(' | '),
    device.responseCount,
    device.addresses.map((address) => address.ip).join(' | '),
  ])

  return [header, ...rows].map((row) => row.map(escape).join(',')).join('\r\n')
}

export function upsertLiveDevice(devices: UbntDevice[], incoming: UbntDevice) {
  const index = devices.findIndex((device) => device.id === incoming.id)
  if (index < 0) return [...devices, incoming]
  const next = [...devices]
  next[index] = incoming
  return next
}
