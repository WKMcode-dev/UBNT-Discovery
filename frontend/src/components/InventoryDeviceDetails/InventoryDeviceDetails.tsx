import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useAppSettings } from '../../context/AppSettingsContext'
import type { DeviceAnnotationInput, StoredDevice } from '../../types/inventory'
import { formatDateTime, sanitizeAnnotationDraft, storedDeviceDisplayName, storedDeviceStatus } from '../../utils/inventory'

import { Icon } from '../Icon/Icon'

interface Props {
  device: StoredDevice
  onClose: () => void
  onSave: (input: DeviceAnnotationInput) => Promise<StoredDevice>
  nowMs: number
}

export function InventoryDeviceDetails({ device, onClose, onSave, nowMs }: Props) {
  const { motionEnabled, settings } = useAppSettings()
  const panelRef = useRef<HTMLElement>(null)
  const [alias, setAlias] = useState(device.alias)
  const [favorite, setFavorite] = useState(device.favorite)
  const [notes, setNotes] = useState(device.notes)
  const [tagsText, setTagsText] = useState(device.tags.join(', '))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useLayoutEffect(() => {
    if (!motionEnabled || !panelRef.current) return
    const tween = gsap.fromTo(panelRef.current, { x: 28, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.28, ease: 'power2.out' })
    return () => {
      tween.revert()
    }
  }, [device.id, motionEnabled])

  async function save() {
    setSaving(true)
    setMessage(null)
    try {
      const input = sanitizeAnnotationDraft({
        deviceId: device.id,
        alias,
        favorite,
        notes,
        tags: tagsText.split(',').map((tag) => tag.trim()),
      })
      await onSave(input)
      setMessage('Anotações salvas no inventário local.')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setSaving(false)
    }
  }

  const status = storedDeviceStatus(device, nowMs, settings.monitoring.offlineAfterSeconds)

  return (
    <aside className="details-panel inventory-details" ref={panelRef} aria-label="Detalhes do dispositivo conhecido">
      <div className="details-header">
        <div>
          <span className={`inventory-status-pill ${status}`}>{status === 'online' ? 'Visto recentemente' : 'Fora da janela recente'}</span>
          <h2>{storedDeviceDisplayName(device)}</h2>
          <p>{device.product || device.hostname || device.mac}</p>
        </div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Fechar detalhes"><Icon name="close" size={17} /></button>
      </div>

      <div className="annotation-form">
        <label><span>Apelido local</span><input value={alias} maxLength={80} onChange={(event) => setAlias(event.target.value)} placeholder="Ex.: Antena garagem LAB" /></label>
        <label className="favorite-control"><input type="checkbox" checked={favorite} onChange={(event) => setFavorite(event.target.checked)} /><span>Favoritar este equipamento</span></label>
        <label><span>Tags <small>separadas por vírgula</small></span><input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="LAB, Bancada, Teste" /></label>
        <label><span>Observações</span><textarea value={notes} maxLength={1200} onChange={(event) => setNotes(event.target.value)} placeholder="Observações internas sem credenciais..." /></label>
        <button className="primary-button" type="button" disabled={saving} onClick={save}>{saving ? 'Salvando...' : 'Salvar anotações'}</button>
        {message && <small className="form-message">{message}</small>}
      </div>

      <dl className="details-grid">
        <div><dt>IP atual</dt><dd className="mono">{device.primaryIp}</dd></div>
        <div><dt>MAC</dt><dd className="mono">{device.mac}</dd></div>
        <div><dt>Hostname</dt><dd>{device.hostname || '—'}</dd></div>
        <div><dt>Plataforma</dt><dd>{device.platform || '—'}</dd></div>
        <div><dt>Firmware</dt><dd>{device.firmware || '—'}</dd></div>
        <div><dt>ESSID</dt><dd>{device.essid || '—'}</dd></div>
        <div><dt>Primeiro visto</dt><dd>{formatDateTime(device.firstSeenMs)}</dd></div>
        <div><dt>Último visto</dt><dd>{formatDateTime(device.lastSeenMs)}</dd></div>
        <div><dt>Descobertas</dt><dd>{device.seenCount}</dd></div>
        <div><dt>Última interface</dt><dd>{device.interfaceName}</dd></div>
      </dl>

      <section className="address-list">
        <div className="section-heading"><div><span>Endereços já observados</span><strong>{device.addresses.length}</strong></div></div>
        {device.addresses.map((address) => (
          <div key={`${address.mac}-${address.ip}`} className="address-row static-row">
            <span className="mono">{address.ip}</span><small>{formatDateTime(address.lastSeenMs)}</small>
          </div>
        ))}
      </section>
    </aside>
  )
}
