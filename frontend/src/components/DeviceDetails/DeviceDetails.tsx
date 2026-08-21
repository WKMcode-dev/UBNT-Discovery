import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useAppSettings } from '../../context/AppSettingsContext'
import { openDevicePanel } from '../../services/tauri'
import type { UbntDevice } from '../../types/device'
import { deviceDisplayName, formatUptime, wirelessModeLabel } from '../../utils/device'
import { StatusBadge } from '../StatusBadge/StatusBadge'

import { Icon } from '../Icon/Icon'

interface DeviceDetailsProps {
  device: UbntDevice
  onClose: () => void
}

export function DeviceDetails({ device, onClose }: DeviceDetailsProps) {
  const [copied, setCopied] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  const { settings, motionEnabled } = useAppSettings()

  useLayoutEffect(() => {
    if (!motionEnabled || !panelRef.current) return
    const tween = gsap.fromTo(panelRef.current, { x: 28, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.28, ease: 'power2.out' })
    return () => {
      tween.revert()
    }
  }, [device.id, motionEnabled])

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      window.setTimeout(() => setCopied(null), 1200)
    } catch {
      setActionError('Não foi possível copiar para a área de transferência.')
    }
  }

  async function openPanel() {
    setActionError(null)
    if (settings.safety.confirmBeforeOpenPanel) {
      const accepted = window.confirm(`Abrir ${settings.safety.panelProtocol.toUpperCase()}://${device.primaryIp} no navegador padrão?`)
      if (!accepted) return
    }
    try {
      await openDevicePanel(device.primaryIp, settings.safety.panelProtocol)
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : String(reason))
    }
  }

  return (
    <aside className="details-panel" ref={panelRef} aria-label="Detalhes do dispositivo">
      <div className="details-header">
        <div>
          <StatusBadge label="Respondendo à descoberta" />
          <h2>{deviceDisplayName(device)}</h2>
          <p>{device.hostname || 'Sem hostname anunciado'}</p>
        </div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Fechar detalhes"><Icon name="close" size={17} /></button>
      </div>

      <div className="details-actions">
        <button className="primary-button" type="button" onClick={openPanel}>Abrir painel web</button>
        <button className="secondary-button" type="button" onClick={() => copy(device.primaryIp, 'IP')}>
          {copied === 'IP' ? 'IP copiado' : 'Copiar IP'}
        </button>
        <button className="secondary-button" type="button" onClick={() => copy(device.mac, 'MAC')}>
          {copied === 'MAC' ? 'MAC copiado' : 'Copiar MAC'}
        </button>
      </div>

      {actionError && <div className="error-banner">{actionError}</div>}

      <dl className="details-grid">
        <div><dt>Protocolo de descoberta</dt><dd>UBNT v{device.protocolVersion}</dd></div>
        <div><dt>IP principal</dt><dd className="mono">{device.primaryIp}</dd></div>
        <div><dt>MAC</dt><dd className="mono">{device.mac}</dd></div>
        <div><dt>Plataforma</dt><dd>{device.platform || '—'}</dd></div>
        <div><dt>Firmware</dt><dd>{device.firmware || '—'}</dd></div>
        <div><dt>ESSID</dt><dd>{device.essid || '—'}</dd></div>
        <div><dt>Modo wireless</dt><dd>{wirelessModeLabel(device.wirelessMode)}</dd></div>
        <div><dt>Uptime</dt><dd>{formatUptime(device.uptimeSeconds)}</dd></div>
        <div><dt>Interface preferida</dt><dd>{device.interfaceName}</dd></div>
        <div><dt>Origem da resposta</dt><dd className="mono">{device.sourceIp}</dd></div>
        <div><dt>Respostas agregadas</dt><dd>{device.responseCount}</dd></div>
        <div><dt>Observado via</dt><dd>{device.observedVia.join(' · ')}</dd></div>
      </dl>

      <section className="address-list">
        <div className="section-heading"><div><span>Interfaces anunciadas</span><strong>{device.addresses.length}</strong></div></div>
        {device.addresses.length === 0 ? <p className="muted">Nenhum endereço adicional anunciado.</p> : device.addresses.map((address) => (
          <button key={`${address.mac}-${address.ip}`} type="button" className="address-row" onClick={() => copy(address.ip, address.ip)}>
            <span className="mono">{address.ip}</span><small className="mono">{address.mac}</small>
          </button>
        ))}
      </section>
    </aside>
  )
}
