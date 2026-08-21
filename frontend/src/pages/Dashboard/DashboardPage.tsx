import type { AppPage } from '../../components/Sidebar/Sidebar'
import { EventTimeline } from '../../components/EventTimeline/EventTimeline'
import { StatCard } from '../../components/StatCard/StatCard'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useInventory } from '../../hooks/useInventory'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import { isTauriRuntime } from '../../services/tauri'
import { formatRelativeTime, storedDeviceDisplayName, storedDeviceStatus } from '../../utils/inventory'
import { Icon } from '../../components/Icon/Icon'

export function DashboardPage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  const inventory = useInventory(12)
  const { settings } = useAppSettings()
  const pageRef = useGsapPageMotion()
  const now = inventory.summary?.generatedAtMs ?? 0
  const recentOnline = inventory.devices.filter((device) => storedDeviceStatus(device, now, settings.monitoring.offlineAfterSeconds) === 'online').length

  return (
    <div className="page-stack" ref={pageRef}>
      {!isTauriRuntime() && (
        <div className="runtime-warning" role="alert" data-gsap="reveal">
          <strong>Backend Tauri/Rust não está ativo.</strong>
          <span>A visão geral usa somente dados reais do SQLite local. Execute <code>npm run dev</code>.</span>
        </div>
      )}

      <section className="hero-panel surface-panel dashboard-hero" data-gsap="reveal">
        <div>
          <p className="eyebrow">Inventário e diagnóstico</p>
          <h2>Inventário, histórico e diagnóstico em uma única aplicação.</h2>
          <p>O histórico relaciona cada MAC às alterações observadas. O monitor testa somente os serviços Web dos endereços retornados pela descoberta real.</p>
          <div className="hero-meta"><span>SQLite local</span><span>Identidade por MAC</span><span>TCP 80/443</span><span>Snapshots</span><span>Somente leitura</span></div>
        </div>
        <div className="dashboard-symbol" aria-hidden="true"><Icon name="dashboard" size={40} /></div>
      </section>

      {inventory.error && <div className="error-banner" data-gsap="reveal"><strong>Inventário indisponível:</strong> {inventory.error}</div>}

      <section className="stats-grid" data-gsap="reveal">
        <StatCard label="Conhecidos" value={inventory.summary?.totalDevices ?? 0} detail="MACs persistidos localmente" />
        <StatCard label="Recentes" value={recentOnline} detail={`vistos nos últimos ${settings.monitoring.offlineAfterSeconds}s`} />
        <StatCard label="Favoritos" value={inventory.summary?.favorites ?? 0} detail="equipamentos marcados" />
        <StatCard label="Mudanças 24h" value={inventory.summary?.changedLast24h ?? 0} detail="dispositivos com eventos" />
        <StatCard label="Amostras" value={inventory.storage?.monitoringSampleCount ?? 0} detail="testes TCP persistidos" />
        <StatCard label="Snapshots" value={inventory.storage?.snapshotCount ?? 0} detail="pontos de comparação" />
        <StatCard label="Auditoria" value={inventory.storage?.auditEntryCount ?? 0} detail="operações locais registradas" />
      </section>

      <section className="dashboard-grid" data-gsap="reveal">
        <article className="content-card dashboard-card">
          <div className="section-heading">
            <div><span>Equipamentos recentes</span><strong>{Math.min(6, inventory.devices.length)}</strong></div>
            <button className="text-button" type="button" onClick={() => onNavigate('devices')}>Ver inventário →</button>
          </div>
          <div className="known-device-list">
            {inventory.devices.slice(0, 6).map((device) => {
              const status = storedDeviceStatus(device, now, settings.monitoring.offlineAfterSeconds)
              return (
                <button key={device.id} type="button" className="known-device-row" onClick={() => onNavigate('devices')}>
                  <span className={`history-status ${status}`} />
                  <div><strong>{storedDeviceDisplayName(device)}</strong><small>{device.product || device.hostname || 'Sem identificação adicional'}</small></div>
                  <code>{device.primaryIp}</code>
                  <small>{formatRelativeTime(device.lastSeenMs, now)}</small>
                </button>
              )
            })}
            {!inventory.loading && inventory.devices.length === 0 && <div className="timeline-empty">Execute uma busca para começar o inventário.</div>}
          </div>
        </article>

        <article className="content-card dashboard-card">
          <div className="section-heading"><div><span>Distribuição por modelo</span><strong>{inventory.summary?.modelCounts.length ?? 0}</strong></div></div>
          <div className="model-breakdown">
            {(inventory.summary?.modelCounts ?? []).map((item) => {
              const max = Math.max(1, ...(inventory.summary?.modelCounts.map((entry) => entry.count) ?? [1]))
              return <div className="model-row" key={item.label}><div><strong>{item.label}</strong><span>{item.count}</span></div><div className="model-bar"><i style={{ width: `${Math.max(6, item.count / max * 100)}%` }} /></div></div>
            })}
            {!inventory.loading && (inventory.summary?.modelCounts.length ?? 0) === 0 && <div className="timeline-empty">Ainda não há modelos catalogados.</div>}
          </div>
        </article>
      </section>

      <section className="content-card dashboard-diagnostics-callout" data-gsap="reveal">
        <div>
          <p className="eyebrow">Diagnóstico de rede</p>
          <strong>Conexão direta entre notebook e antena</strong>
          <p>O modo bancada identifica APIPA, exibe máscara e broadcast e testa as portas de gerenciamento sem executar shell.</p>
        </div>
        <button className="secondary-button" type="button" onClick={() => onNavigate('diagnostics')}>Abrir diagnóstico →</button>
      </section>

      <section className="content-card dashboard-insights-callout" data-gsap="reveal">
        <div>
          <p className="eyebrow">Análise do inventário</p>
          <strong>Compare estados e identifique inconsistências.</strong>
          <p>Identifique IPv4 ou hostname duplicado, registros antigos, endereços link-local e diferenças entre snapshots do inventário.</p>
        </div>
        <button className="secondary-button" type="button" onClick={() => onNavigate('insights')}>Abrir análise →</button>
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading">
          <div><span>Atividade recente</span><strong>{inventory.events.length}</strong></div>
          <button className="text-button" type="button" onClick={() => onNavigate('history')}>Abrir histórico →</button>
        </div>
        <EventTimeline events={inventory.events} devices={inventory.devices} compact />
      </section>
    </div>
  )
}
