import { useMemo } from 'react'
import { benchRecommendation, deriveDeviceHealth } from '../../types/diagnostics'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useDiagnostics } from '../../hooks/useDiagnostics'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import { formatRelativeTime, storedDeviceDisplayName } from '../../utils/inventory'
import { Icon } from '../../components/Icon/Icon'

export function DiagnosticsPage() {
  const diagnostics = useDiagnostics()
  const { settings } = useAppSettings()
  const pageRef = useGsapPageMotion()
  const now = diagnostics.nowMs || diagnostics.selectedDevice?.lastSeenMs || 0
  const recommendation = useMemo(() => benchRecommendation(diagnostics.interfaces), [diagnostics.interfaces])
  const health = diagnostics.selectedDevice
    ? deriveDeviceHealth(diagnostics.selectedDevice, diagnostics.samples, now, settings.monitoring.offlineAfterSeconds)
    : 'unknown'

  const recentSamples = diagnostics.samples.slice(0, 12)
  const successCount = recentSamples.filter((sample) => sample.httpReachable || sample.httpsReachable).length
  const successRate = recentSamples.length ? Math.round((successCount / recentSamples.length) * 100) : null

  return (
    <div className="page-stack diagnostics-page" ref={pageRef}>
      <section className="hero-panel compact surface-panel" data-gsap="reveal">
        <div>
          <p className="eyebrow">Diagnóstico de rede</p>
          <h2>Diagnóstico de rede e conexão direta.</h2>
          <p>O backend Rust avalia interfaces locais, APIPA, broadcast e disponibilidade das portas de gerenciamento usando somente endereços retornados pela descoberta.</p>
        </div>
        <div className="hero-radar" aria-hidden="true"><Icon name="diagnostics" size={38} /></div>
      </section>

      {settings.monitoring.showBenchRecommendations && (
        <section className={`bench-mode-card ${recommendation.level}`} data-gsap="reveal">
          <div className="bench-mode-icon" aria-hidden="true"><Icon name={recommendation.level === 'ready' ? 'check' : recommendation.level === 'lan' ? 'network' : 'warning'} size={21} /></div>
          <div>
            <p className="eyebrow">Modo Bancada</p>
            <h3>{recommendation.title}</h3>
            <p>{recommendation.message}</p>
          </div>
          {recommendation.interfaceName && <span className="meta-chip">{recommendation.interfaceName}</span>}
        </section>
      )}

      <section className="diagnostic-grid" data-gsap="reveal">
        {diagnostics.interfaces.map((networkInterface) => (
          <article className="interface-card" key={`${networkInterface.name}-${networkInterface.localIp}`}>
            <div className="interface-card-heading">
              <div><strong>{networkInterface.name}</strong><small>{networkInterface.modeHint === 'bench' ? 'Link-local / bancada' : networkInterface.modeHint === 'lan' ? 'Rede privada' : 'Outra rede'}</small></div>
              <span className={`interface-mode ${networkInterface.modeHint}`}>{networkInterface.isApipa ? 'APIPA' : networkInterface.modeHint.toUpperCase()}</span>
            </div>
            <dl className="diagnostic-list">
              <div><dt>IPv4</dt><dd className="mono">{networkInterface.localIp}</dd></div>
              <div><dt>Máscara</dt><dd className="mono">{networkInterface.netmask}</dd></div>
              <div><dt>Broadcast</dt><dd className="mono">{networkInterface.broadcastIp}</dd></div>
            </dl>
          </article>
        ))}
        {!diagnostics.loading && diagnostics.interfaces.length === 0 && <div className="timeline-empty padded">Nenhuma interface IPv4 adequada foi encontrada.</div>}
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading">
          <div><span>Monitoramento de dispositivo</span><strong>{diagnostics.selectedDevice ? storedDeviceDisplayName(diagnostics.selectedDevice) : 'Nenhum'}</strong></div>
          <small>Conexão TCP em 80/443 · sem credenciais · sem shell</small>
        </div>

        <div className="diagnostic-toolbar">
          <select value={diagnostics.selectedDevice?.id ?? ''} onChange={(event) => diagnostics.setSelectedId(event.target.value)}>
            {diagnostics.devices.length === 0 && <option value="">Nenhum dispositivo no inventário</option>}
            {diagnostics.devices.map((device) => <option key={device.id} value={device.id}>{storedDeviceDisplayName(device)} · {device.primaryIp}</option>)}
          </select>
          <button className="secondary-button" type="button" disabled={diagnostics.loading} onClick={() => void diagnostics.refresh()}>Atualizar interfaces</button>
          <button className="primary-button" type="button" disabled={!diagnostics.selectedDevice || diagnostics.probing} onClick={() => void diagnostics.probe()}>
            {diagnostics.probing ? 'Testando…' : 'Testar serviços'}
          </button>
        </div>

        {diagnostics.error && <div className="error-banner">{diagnostics.error}</div>}
        {diagnostics.latestProbe?.persistenceWarning && <div className="bench-tip"><strong>SQLite:</strong><span>{diagnostics.latestProbe.persistenceWarning}</span></div>}

        {diagnostics.selectedDevice && (
          <div className="health-overview">
            <article className="health-card">
              <span>Estado derivado</span>
              <strong className={`health-value ${health}`}>{healthLabel(health)}</strong>
              <small>Combina a recência da descoberta com as últimas amostras TCP.</small>
            </article>
            <article className="health-card">
              <span>IP de gerenciamento</span>
              <strong className="mono">{diagnostics.selectedDevice.primaryIp}</strong>
              <small>Última descoberta {formatRelativeTime(diagnostics.selectedDevice.lastSeenMs, now)}</small>
            </article>
            <article className="health-card">
              <span>HTTP :80</span>
              <strong>{diagnostics.latestProbe ? probeLabel(diagnostics.latestProbe.http.reachable, diagnostics.latestProbe.http.latencyMs) : 'Não testado'}</strong>
              <small>Conexão TCP, não autenticação Web.</small>
            </article>
            <article className="health-card">
              <span>HTTPS :443</span>
              <strong>{diagnostics.latestProbe ? probeLabel(diagnostics.latestProbe.https.reachable, diagnostics.latestProbe.https.latencyMs) : 'Não testado'}</strong>
              <small>Valida porta TCP, sem inspecionar certificado.</small>
            </article>
          </div>
        )}
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading"><div><span>Amostras recentes</span><strong>{recentSamples.length}</strong></div><small>{successRate === null ? 'Sem amostras' : `${successRate}% com serviço Web alcançável`}</small></div>
        <div className="monitoring-samples">
          {recentSamples.map((sample) => (
            <div className="monitoring-sample" key={sample.id}>
              <span className={`sample-dot ${sample.httpReachable || sample.httpsReachable ? 'online' : 'offline'}`} />
              <div><strong>{serviceStatusLabel(sample.serviceStatus)}</strong><small>{new Date(sample.checkedAtMs).toLocaleString('pt-BR')}</small></div>
              <span className="mono">{sample.bestLatencyMs == null ? '—' : `${sample.bestLatencyMs} ms`}</span>
            </div>
          ))}
          {recentSamples.length === 0 && <div className="timeline-empty padded">Execute “Testar serviços” para começar o histórico de monitoramento.</div>}
        </div>
      </section>
    </div>
  )
}

function probeLabel(reachable: boolean, latency?: number | null) {
  if (!reachable) return 'Indisponível'
  return latency == null ? 'Disponível' : `Disponível · ${latency} ms`
}

function healthLabel(status: string) {
  return ({ online: 'Online', unstable: 'Instável', offline: 'Offline', unknown: 'Desconhecido' } as Record<string, string>)[status] ?? status
}

function serviceStatusLabel(status: string) {
  return ({ http_https: 'HTTP + HTTPS', http: 'HTTP', https: 'HTTPS', unavailable: 'Web indisponível' } as Record<string, string>)[status] ?? status
}
