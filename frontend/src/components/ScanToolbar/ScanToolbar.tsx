import type { LocalInterface } from '../../types/device'
import { Icon } from '../Icon/Icon'

interface ScanToolbarProps {
  query: string
  onQueryChange: (value: string) => void
  interfaces: LocalInterface[]
  selectedInterface: string
  onInterfaceChange: (value: string) => void
  isScanning: boolean
  isStopping: boolean
  onScan: () => void
  onStop: () => void
  onExport: () => void
  canExport: boolean
  autoScanEnabled: boolean
}

export function ScanToolbar({
  query,
  onQueryChange,
  interfaces,
  selectedInterface,
  onInterfaceChange,
  isScanning,
  isStopping,
  onScan,
  onStop,
  onExport,
  canExport,
  autoScanEnabled,
}: ScanToolbarProps) {
  return (
    <section className="scan-toolbar">
      <label className="search-field" htmlFor="device-search">
        <Icon name="search" size={16} />
        <input
          id="device-search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Buscar IP, MAC, hostname, modelo ou ESSID..."
          autoComplete="off"
          spellCheck={false}
        />
        <kbd>/</kbd>
      </label>

      <select
        className="interface-select"
        value={selectedInterface}
        onChange={(event) => onInterfaceChange(event.target.value)}
        aria-label="Interface de rede"
        disabled={isScanning}
      >
        <option value="">Todas as interfaces IPv4</option>
        {interfaces.map((networkInterface) => (
          <option key={networkInterface.name} value={networkInterface.name}>
            {networkInterface.name} · {networkInterface.addresses.join(', ')}
          </option>
        ))}
      </select>

      {autoScanEnabled && <span className="auto-scan-pill"><span className="status-dot" /> Automática</span>}

      <button className="secondary-button" type="button" disabled={!canExport || isScanning} onClick={onExport}>Exportar CSV</button>

      {isScanning ? (
        <button className="secondary-button danger-hover" type="button" disabled={isStopping} onClick={onStop}>
          <span className="spinner"><Icon name="refresh" size={15} /></span>
          {isStopping ? 'Parando...' : 'Parar busca'}
        </button>
      ) : (
        <button className="primary-button" type="button" onClick={onScan}>
          <Icon name="refresh" size={15} />
          Procurar dispositivos
        </button>
      )}
    </section>
  )
}
