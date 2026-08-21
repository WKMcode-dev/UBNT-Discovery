import type { SnapshotSummary, StoredDevice } from '../types/inventory'
import type { InsightOptions, InventoryInsight, TopologyGroup } from '../types/insights'
import { storedDeviceDisplayName } from './inventory.ts'

const HOUR_MS = 60 * 60 * 1000

export function buildInventoryInsights(
  devices: StoredDevice[],
  nowMs: number,
  options: InsightOptions,
): InventoryInsight[] {
  const insights: InventoryInsight[] = []
  const staleAfterMs = clamp(options.staleAfterHours, 1, 8760) * HOUR_MS

  const byIp = groupBy(devices.filter((device) => Boolean(device.primaryIp)), (device) => device.primaryIp)
  for (const [ip, matches] of byIp) {
    if (matches.length < 2) continue
    insights.push({
      id: `duplicate-ip:${ip}`,
      type: 'duplicate_ip',
      severity: 'critical',
      title: `IPv4 duplicado: ${ip}`,
      description: `${matches.length} identidades MAC diferentes estão associadas ao mesmo IP principal no inventário. Confirme se é conflito real ou histórico desatualizado.`,
      deviceIds: matches.map((device) => device.id),
      values: matches.map((device) => storedDeviceDisplayName(device)),
    })
  }

  if (options.duplicateHostnameWarnings) {
    const withHostname = devices.filter((device) => device.hostname?.trim())
    const byHostname = groupBy(withHostname, (device) => device.hostname!.trim().toLocaleLowerCase('pt-BR'))
    for (const [, matches] of byHostname) {
      if (matches.length < 2) continue
      const hostname = matches[0].hostname!.trim()
      insights.push({
        id: `duplicate-host:${hostname.toLocaleLowerCase('pt-BR')}`,
        type: 'duplicate_hostname',
        severity: 'warning',
        title: `Hostname repetido: ${hostname}`,
        description: `${matches.length} dispositivos usam o mesmo hostname. Isso pode ser esperado, mas merece revisão em inventários maiores.`,
        deviceIds: matches.map((device) => device.id),
        values: matches.map((device) => device.primaryIp),
      })
    }
  }

  const stale = devices.filter((device) => nowMs > 0 && nowMs - device.lastSeenMs > staleAfterMs)
  if (stale.length) {
    insights.push({
      id: 'stale-devices',
      type: 'stale_devices',
      severity: 'warning',
      title: `${stale.length} dispositivo(s) sem discovery recente`,
      description: `Nenhum pacote foi observado há mais de ${clamp(options.staleAfterHours, 1, 8760)} hora(s). Isto não prova indisponibilidade; apenas sinaliza inventário potencialmente desatualizado.`,
      deviceIds: stale.map((device) => device.id),
      values: stale.slice(0, 8).map((device) => `${storedDeviceDisplayName(device)} · ${device.primaryIp}`),
    })
  }

  if (options.showLinkLocalInsights) {
    const linkLocal = devices.filter((device) => device.primaryIp.startsWith('169.254.'))
    if (linkLocal.length) {
      insights.push({
        id: 'link-local-devices',
        type: 'link_local',
        severity: 'info',
        title: `${linkLocal.length} dispositivo(s) em IPv4 link-local`,
        description: 'Endereços 169.254.x.x são úteis em bancada e cenários sem DHCP. O insight é contextual e não indica falha por si só.',
        deviceIds: linkLocal.map((device) => device.id),
        values: linkLocal.slice(0, 8).map((device) => `${storedDeviceDisplayName(device)} · ${device.primaryIp}`),
      })
    }
  }

  if (options.showUnknownFirmwareInsights) {
    const unknownFirmware = devices.filter((device) => !device.firmware?.trim())
    if (unknownFirmware.length) {
      insights.push({
        id: 'unknown-firmware',
        type: 'unknown_firmware',
        severity: 'info',
        title: `${unknownFirmware.length} dispositivo(s) sem firmware identificado`,
        description: 'O pacote de discovery persistido não forneceu uma versão de firmware para estes dispositivos.',
        deviceIds: unknownFirmware.map((device) => device.id),
        values: unknownFirmware.slice(0, 8).map((device) => storedDeviceDisplayName(device)),
      })
    }
  }

  return insights.sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || a.title.localeCompare(b.title))
}

export function buildTopologyGroups(
  devices: StoredDevice[],
  nowMs: number,
  staleAfterHours: number,
): TopologyGroup[] {
  const staleAfterMs = clamp(staleAfterHours, 1, 8760) * HOUR_MS
  const groups = groupBy(devices, (device) => device.interfaceName.trim() || 'Interface desconhecida')
  return [...groups.entries()]
    .map(([interfaceName, items]) => {
      const sorted = [...items].sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.lastSeenMs - a.lastSeenMs)
      const recentCount = sorted.filter((device) => nowMs <= 0 || nowMs - device.lastSeenMs <= staleAfterMs).length
      return { interfaceName, devices: sorted, recentCount, staleCount: sorted.length - recentCount }
    })
    .sort((a, b) => b.devices.length - a.devices.length || a.interfaceName.localeCompare(b.interfaceName))
}

export function buildInventoryReport(
  devices: StoredDevice[],
  insights: InventoryInsight[],
  snapshots: SnapshotSummary[],
  generatedAtMs: number,
): string {
  const critical = insights.filter((item) => item.severity === 'critical').length
  const warning = insights.filter((item) => item.severity === 'warning').length
  const info = insights.filter((item) => item.severity === 'info').length
  const lines = [
    '# UBNT Discovery 2026 — Relatório de Inventário',
    '',
    `Gerado em: ${new Date(generatedAtMs || Date.now()).toLocaleString('pt-BR')}`,
    '',
    '## Resumo',
    '',
    `- Dispositivos conhecidos: ${devices.length}`,
    `- Insights críticos: ${critical}`,
    `- Avisos: ${warning}`,
    `- Informativos: ${info}`,
    `- Snapshots armazenados: ${snapshots.length}`,
    '',
    '## Dispositivos',
    '',
    '| Nome | IP | MAC | Produto | Firmware | Interface |',
    '|---|---|---|---|---|---|',
    ...devices.map((device) => `| ${md(storedDeviceDisplayName(device))} | ${md(device.primaryIp)} | ${md(device.mac)} | ${md(device.product || '—')} | ${md(device.firmware || '—')} | ${md(device.interfaceName || '—')} |`),
    '',
    '## Insights',
    '',
    ...(insights.length ? insights.flatMap((item) => [
      `### ${item.severity.toUpperCase()} — ${item.title}`,
      '',
      item.description,
      '',
    ]) : ['Nenhum insight ativo.', '']),
    '---',
    'Relatório gerado localmente pelo UBNT Discovery 2026. Não contém credenciais.',
  ]
  return lines.join('\n')
}

export function safeSnapshotName(input: string) {
  return [...input.trim()]
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code > 31 && code !== 127
    })
    .join('')
    .slice(0, 80)
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function groupBy<T>(items: T[], keyOf: (item: T) => string) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const current = map.get(key)
    if (current) current.push(item)
    else map.set(key, [item])
  }
  return map
}

function severityRank(value: InventoryInsight['severity']) {
  return value === 'critical' ? 0 : value === 'warning' ? 1 : 2
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

function md(value: string) {
  return value.replaceAll('|', '\\|').replaceAll('\n', ' ')
}
