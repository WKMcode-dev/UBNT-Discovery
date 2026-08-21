import { useMemo, useState } from 'react'
import { EventTimeline } from '../../components/EventTimeline/EventTimeline'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useInventory } from '../../hooks/useInventory'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import { clearDeviceHistory, pruneDeviceHistory } from '../../services/tauri'
import { Icon } from '../../components/Icon/Icon'

export function HistoryPage() {
  const inventory = useInventory(400)
  const { settings } = useAppSettings()
  const pageRef = useGsapPageMotion()
  const [deviceId, setDeviceId] = useState('')
  const [eventType, setEventType] = useState('')
  const [actionMessage, setActionMessage] = useState<string | null>(null)

  const eventTypes = useMemo(() => [...new Set(inventory.events.map((event) => event.eventType))].sort(), [inventory.events])
  const filtered = useMemo(() => inventory.events.filter((event) => {
    if (deviceId && event.deviceId !== deviceId) return false
    if (eventType && event.eventType !== eventType) return false
    return true
  }), [deviceId, eventType, inventory.events])

  async function prune() {
    setActionMessage(null)
    try {
      const removed = await pruneDeviceHistory(settings.monitoring.historyRetentionDays)
      setActionMessage(`${removed} evento(s) antigo(s) removido(s).`)
      await inventory.refresh()
    } catch (reason) { setActionMessage(String(reason)) }
  }

  async function clear() {
    if (!window.confirm('Apagar somente o histórico de alterações? O inventário e suas anotações serão preservados.')) return
    setActionMessage(null)
    try {
      const removed = await clearDeviceHistory()
      setActionMessage(`${removed} evento(s) removido(s).`)
      await inventory.refresh()
    } catch (reason) { setActionMessage(String(reason)) }
  }

  return (
    <div className="page-stack" ref={pageRef}>
      <section className="hero-panel compact surface-panel" data-gsap="reveal">
        <div><p className="eyebrow">Histórico local</p><h2>Alterações registradas</h2><p>Os eventos são gerados pela comparação entre o último estado persistido e a nova resposta de descoberta.</p></div>
        <div className="hero-radar" aria-hidden="true"><Icon name="history" size={38} /></div>
      </section>

      <section className="history-toolbar" data-gsap="reveal">
        <select value={deviceId} onChange={(event) => setDeviceId(event.target.value)}><option value="">Todos os dispositivos</option>{inventory.devices.map((device) => <option key={device.id} value={device.id}>{device.alias || device.product || device.mac}</option>)}</select>
        <select value={eventType} onChange={(event) => setEventType(event.target.value)}><option value="">Todos os eventos</option>{eventTypes.map((type) => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}</select>
        <button className="secondary-button" type="button" onClick={() => void inventory.refresh()}>Atualizar</button>
        <button className="secondary-button" type="button" onClick={prune}>Limpar &gt; {settings.monitoring.historyRetentionDays} dias</button>
        <button className="secondary-button danger-hover" type="button" onClick={clear}>Limpar timeline</button>
      </section>

      {actionMessage && <div className="bench-tip" data-gsap="reveal"><strong>Histórico:</strong><span>{actionMessage}</span></div>}
      {inventory.error && <div className="error-banner" data-gsap="reveal">{inventory.error}</div>}

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading"><div><span>Eventos</span><strong>{filtered.length}</strong></div><small>O inventário não é apagado ao limpar o histórico.</small></div>
        <EventTimeline events={filtered} devices={inventory.devices} />
      </section>
    </div>
  )
}
