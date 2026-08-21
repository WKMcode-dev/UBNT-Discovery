import { useEffect, useMemo, useState } from 'react'
import { DeviceDetails } from '../../components/DeviceDetails/DeviceDetails'
import { DeviceTable } from '../../components/DeviceTable/DeviceTable'
import { DiscoveryDiagnostics } from '../../components/DiscoveryDiagnostics/DiscoveryDiagnostics'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { ScanToolbar } from '../../components/ScanToolbar/ScanToolbar'
import { RecentChanges } from '../../components/RecentChanges/RecentChanges'
import { StatCard } from '../../components/StatCard/StatCard'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useDiscovery } from '../../hooks/useDiscovery'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import { isTauriRuntime } from '../../services/tauri'
import type { UbntDevice } from '../../types/device'
import { devicesToCsv } from '../../utils/device'
import { Icon } from '../../components/Icon/Icon'

export function DiscoveryPage() {
  const discovery = useDiscovery()
  const { settings } = useAppSettings()
  const runningInTauri = isTauriRuntime()
  const [selected, setSelected] = useState<UbntDevice | null>(null)
  const setQuery = discovery.setQuery
  const pageRef = useGsapPageMotion()

  const uniquePlatforms = useMemo(
    () => new Set(discovery.devices.map((device) => device.platform).filter(Boolean)).size,
    [discovery.devices],
  )

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT'
      if ((event.key === '/' && !isTyping) || (event.ctrlKey && event.key.toLowerCase() === 'f')) {
        event.preventDefault()
        document.querySelector<HTMLInputElement>('#device-search')?.focus()
      }
      if (event.key === 'Escape' && document.activeElement?.id === 'device-search') {
        setQuery('')
        ;(document.activeElement as HTMLElement).blur()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setQuery])

  async function runScan() {
    setSelected(null)
    await discovery.scan()
  }

  function exportCsv() {
    const csv = devicesToCsv(discovery.filteredDevices)
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ubnt-discovery-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const lastScanLabel = discovery.lastScanAt
    ? new Date(discovery.lastScanAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Ainda não executado'

  return (
    <div className="page-stack" ref={pageRef}>
      {!runningInTauri && (
        <div className="runtime-warning" role="alert" data-gsap="reveal">
          <strong>Backend Tauri/Rust não está ativo.</strong>
          <span>Não há mocks nesta versão. Execute <code>npm run dev</code> na raiz para realizar discovery UDP real.</span>
        </div>
      )}

      <section className="hero-panel surface-panel" data-gsap="reveal">
        <div>
          <p className="eyebrow">Descoberta de dispositivos</p>
          <h2>Localize equipamentos mesmo quando o IPv4 não é conhecido.</h2>
          <p>
            Compatibilidade com o protocolo legado, atualização em tempo real, cancelamento, histórico SQLite, APIPA, broadcast dirigido e diagnóstico por socket.
          </p>
          <div className="hero-meta">
            <span>01 00 00 00</span>
            <span>UDP 10001</span>
            <span>v0 + v1</span>
            <span>Somente leitura</span>
          </div>
        </div>
        <div className={`radar-orbit ${discovery.isScanning ? 'active' : ''}`} aria-hidden="true">
          <span className="radar-core"><Icon name="discovery" size={27} /></span>
          <i />
        </div>
      </section>

      <section className="bench-tip" data-gsap="reveal">
        <strong>Bancada:</strong>
        <span>para isolar uma antena ligada direto ao notebook, desligue o Wi-Fi, aguarde um IPv4/APIPA na Ethernet e selecione essa interface.</span>
      </section>

      <section className="stats-grid" data-gsap="reveal">
        <StatCard label="Dispositivos" value={discovery.devices.length} detail="MACs únicos nesta busca" />
        <StatCard label="Plataformas" value={uniquePlatforms} detail="modelos/plataformas vistos" />
        <StatCard label="Interfaces locais" value={discovery.interfaces.length} detail="IPv4 disponíveis" />
        <StatCard label="Última busca" value={lastScanLabel} detail={settings.discovery.autoScanEnabled ? `busca automática ${settings.discovery.autoScanIntervalSeconds}s` : 'busca automática desativada'} />
      </section>

      <div data-gsap="reveal">
        <ScanToolbar
          query={discovery.query}
          onQueryChange={discovery.setQuery}
          interfaces={discovery.interfaces}
          selectedInterface={discovery.selectedInterface}
          onInterfaceChange={discovery.setSelectedInterface}
          isScanning={discovery.isScanning}
          isStopping={discovery.isStopping}
          onScan={runScan}
          onStop={discovery.stop}
          onExport={exportCsv}
          canExport={discovery.filteredDevices.length > 0}
          autoScanEnabled={settings.discovery.autoScanEnabled}
        />
      </div>

      {discovery.error && <div className="error-banner" data-gsap="reveal"><strong>Falha no discovery:</strong> {discovery.error}</div>}

      <RecentChanges events={discovery.recentEvents} />

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading">
          <div>
            <span>Dispositivos encontrados</span>
            <strong>{discovery.filteredDevices.length}</strong>
          </div>
          {discovery.isScanning && <small className="scan-indicator"><span className="status-dot" /> Busca em andamento: os dispositivos aparecem conforme as respostas chegam.</small>}
        </div>

        {discovery.filteredDevices.length > 0 ? (
          <DeviceTable
            devices={discovery.filteredDevices}
            selectedId={selected?.id}
            onSelect={setSelected}
            scanSequence={discovery.scanSequence}
          />
        ) : (
          <EmptyState hasScanned={discovery.lastScanAt !== null} hasQuery={Boolean(discovery.query.trim())} onScan={runScan} />
        )}
      </section>

      {settings.discovery.showDiagnostics && discovery.diagnostics && (
        <div data-gsap="reveal"><DiscoveryDiagnostics diagnostics={discovery.diagnostics} /></div>
      )}
      {selected && <DeviceDetails device={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
