import { useMemo, useState } from 'react'
import { InventoryDeviceDetails } from '../../components/InventoryDeviceDetails/InventoryDeviceDetails'
import { StatCard } from '../../components/StatCard/StatCard'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useInventory } from '../../hooks/useInventory'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import type { StoredDevice } from '../../types/inventory'
import { formatRelativeTime, matchesStoredDevice, storedDeviceDisplayName, storedDevicesToCsv, storedDeviceStatus } from '../../utils/inventory'
import { Icon } from '../../components/Icon/Icon'

type Filter = 'all' | 'recent' | 'offline' | 'favorite'

export function DevicesPage() {
  const inventory = useInventory(30)
  const { settings } = useAppSettings()
  const pageRef = useGsapPageMotion()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<StoredDevice | null>(null)
  const now = inventory.summary?.generatedAtMs ?? 0

  const filtered = useMemo(() => inventory.devices.filter((device) => {
    if (!matchesStoredDevice(device, query)) return false
    const status = storedDeviceStatus(device, now, settings.monitoring.offlineAfterSeconds)
    if (filter === 'recent') return status === 'online'
    if (filter === 'offline') return status === 'offline'
    if (filter === 'favorite') return device.favorite
    return true
  }), [filter, inventory.devices, now, query, settings.monitoring.offlineAfterSeconds])

  function exportCsv() {
    const blob = new Blob([`\uFEFF${storedDevicesToCsv(filtered)}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ubnt-inventory-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ubnt-inventory-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="page-stack" ref={pageRef}>
      <section className="hero-panel compact surface-panel" data-gsap="reveal">
        <div><p className="eyebrow">Inventário local</p><h2>Dispositivos conhecidos</h2><p>Identidade por MAC, histórico de endereços e informações locais para reconhecer o mesmo equipamento após uma reconfiguração.</p></div>
        <div className="hero-radar" aria-hidden="true"><Icon name="devices" size={38} /></div>
      </section>

      <section className="stats-grid" data-gsap="reveal">
        <StatCard label="Total" value={inventory.devices.length} detail="dispositivos persistidos" />
        <StatCard label="Recentes" value={inventory.devices.filter((device) => storedDeviceStatus(device, now, settings.monitoring.offlineAfterSeconds) === 'online').length} detail="dentro da janela configurada" />
        <StatCard label="Favoritos" value={inventory.devices.filter((device) => device.favorite).length} detail="marcados por você" />
        <StatCard label="Eventos" value={inventory.storage?.eventCount ?? 0} detail="mudanças registradas" />
      </section>

      <section className="inventory-toolbar" data-gsap="reveal">
        <input className="inventory-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar IP, MAC, apelido, tag, firmware..." />
        <select value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
          <option value="all">Todos</option><option value="recent">Vistos recentemente</option><option value="offline">Fora da janela</option><option value="favorite">Favoritos</option>
        </select>
        <button className="secondary-button" type="button" onClick={() => void inventory.refresh()}>Atualizar</button>
        <button className="secondary-button" type="button" disabled={filtered.length === 0} onClick={exportCsv}>CSV</button>
        <button className="secondary-button" type="button" disabled={filtered.length === 0} onClick={exportJson}>JSON</button>
      </section>

      {inventory.error && <div className="error-banner" data-gsap="reveal">{inventory.error}</div>}

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading"><div><span>Inventário</span><strong>{filtered.length}</strong></div></div>
        <div className="table-wrap">
          <table className="device-table inventory-table">
            <thead><tr><th>Dispositivo</th><th>IP atual</th><th>MAC</th><th>Firmware</th><th>Tags</th><th>Último visto</th></tr></thead>
            <tbody>
              {filtered.map((device) => {
                const status = storedDeviceStatus(device, now, settings.monitoring.offlineAfterSeconds)
                return <tr key={device.id} className={selected?.id === device.id ? 'selected' : ''} onClick={() => setSelected(device)}>
                  <td><div className="device-name-cell"><span className={`history-status ${status}`} /><div><strong className="device-display-name">{device.favorite && <span className="favorite-indicator" title="Favorito"><Icon name="star" size={13} /></span>}{storedDeviceDisplayName(device)}</strong><small>{device.product || device.hostname || 'Sem modelo'}</small></div></div></td>
                  <td className="mono">{device.primaryIp}</td><td className="mono subtle">{device.mac}</td><td>{device.firmware || '—'}</td>
                  <td><div className="tag-list">{device.tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}</div></td>
                  <td>{formatRelativeTime(device.lastSeenMs, now)}</td>
                </tr>
              })}
            </tbody>
          </table>
          {!inventory.loading && filtered.length === 0 && <div className="timeline-empty padded">Nenhum dispositivo corresponde aos filtros.</div>}
        </div>
      </section>

      {selected && <InventoryDeviceDetails key={selected.id} device={selected} nowMs={now} onClose={() => setSelected(null)} onSave={async (input) => {
        const updated = await inventory.saveAnnotation(input)
        setSelected(updated)
        return updated
      }} />}
    </div>
  )
}
