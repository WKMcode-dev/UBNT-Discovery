import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { useAppSettings } from '../../context/AppSettingsContext'
import type { UbntDevice } from '../../types/device'
import { deviceDisplayName } from '../../utils/device'
import { StatusBadge } from '../StatusBadge/StatusBadge'
import { Icon } from '../Icon/Icon'

interface DeviceTableProps {
  devices: UbntDevice[]
  selectedId?: string
  onSelect: (device: UbntDevice) => void
  scanSequence: number
}

export function DeviceTable({ devices, selectedId, onSelect, scanSequence }: DeviceTableProps) {
  const tableRef = useRef<HTMLTableElement>(null)
  const { motionEnabled, settings } = useAppSettings()

  useLayoutEffect(() => {
    if (!motionEnabled || !tableRef.current) return
    const rows = tableRef.current.querySelectorAll('tbody tr')
    const context = gsap.context(() => {
      gsap.fromTo(rows, { autoAlpha: 0, y: settings.appearance.animationIntensity === 'subtle' ? 5 : 9 }, {
        autoAlpha: 1,
        y: 0,
        duration: settings.appearance.animationIntensity === 'subtle' ? 0.18 : 0.28,
        stagger: 0.025,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility',
      })
    }, tableRef)
    return () => context.revert()
  }, [motionEnabled, scanSequence, settings.appearance.animationIntensity])

  return (
    <div className="table-wrap">
      <table className="device-table" ref={tableRef}>
        <thead>
          <tr>
            <th>Dispositivo</th>
            <th>IP principal</th>
            <th>MAC</th>
            <th>Plataforma</th>
            <th>ESSID</th>
            <th>Resposta</th>
          </tr>
        </thead>
        <tbody>
          {devices.map((device) => (
            <tr
              key={device.id}
              className={selectedId === device.id ? 'selected' : ''}
              onClick={() => onSelect(device)}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') onSelect(device)
              }}
            >
              <td>
                <div className="device-name-cell">
                  <span className="device-icon" aria-hidden="true"><Icon name="devices" size={16} /></span>
                  <div>
                    <strong>{deviceDisplayName(device)}</strong>
                    <small>{device.hostname || 'Hostname não informado'}</small>
                  </div>
                </div>
              </td>
              <td className="mono">{device.primaryIp}</td>
              <td className="mono subtle">{device.mac}</td>
              <td>{device.platform || '—'}</td>
              <td>{device.essid || '—'}</td>
              <td><StatusBadge label={`${device.responseCount} resposta${device.responseCount === 1 ? '' : 's'}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
