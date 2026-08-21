import { useCallback, useEffect, useMemo, useState } from 'react'
import { StatCard } from '../../components/StatCard/StatCard'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useInventory } from '../../hooks/useInventory'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import {
  compareInventorySnapshots,
  createInventorySnapshot,
  deleteInventorySnapshot,
  isTauriRuntime,
  listAuditEntries,
  listInventorySnapshots,
} from '../../services/tauri'
import type { AuditEntry, SnapshotDiff, SnapshotSummary } from '../../types/inventory'
import {
  buildInventoryInsights,
  buildInventoryReport,
  buildTopologyGroups,
  downloadTextFile,
  safeSnapshotName,
} from '../../utils/insights'
import { formatDateTime, formatRelativeTime, storedDeviceDisplayName } from '../../utils/inventory'
import { Icon } from '../../components/Icon/Icon'

export function InsightsPage() {
  const inventory = useInventory(250)
  const { settings } = useAppSettings()
  const pageRef = useGsapPageMotion()
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [snapshotName, setSnapshotName] = useState('')
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')
  const [diff, setDiff] = useState<SnapshotDiff | null>(null)
  const [opsLoading, setOpsLoading] = useState(false)
  const [opsMessage, setOpsMessage] = useState<string | null>(null)
  const [clockMs, setClockMs] = useState(0)

  const refreshOperations = useCallback(async () => {
    if (!isTauriRuntime()) return
    try {
      const [nextSnapshots, nextAudit] = await Promise.all([
        listInventorySnapshots(80),
        listAuditEntries(120),
      ])
      setSnapshots(nextSnapshots)
      setAudit(nextAudit)
    } catch (reason) {
      setOpsMessage(normalizeError(reason))
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setClockMs(Date.now())
      void refreshOperations()
    }, 0)
    const clock = window.setInterval(() => setClockMs(Date.now()), 60_000)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(clock)
    }
  }, [refreshOperations])

  const nowMs = clockMs || inventory.summary?.generatedAtMs || Math.max(0, ...inventory.devices.map((device) => device.lastSeenMs))
  const insightOptions = settings.insights
  const insights = useMemo(
    () => buildInventoryInsights(inventory.devices, nowMs, insightOptions),
    [inventory.devices, nowMs, insightOptions],
  )
  const topology = useMemo(
    () => buildTopologyGroups(inventory.devices, nowMs, settings.insights.staleAfterHours),
    [inventory.devices, nowMs, settings.insights.staleAfterHours],
  )
  const criticalCount = insights.filter((item) => item.severity === 'critical').length
  const warningCount = insights.filter((item) => item.severity === 'warning').length
  const infoCount = insights.filter((item) => item.severity === 'info').length

  async function createSnapshot() {
    setOpsLoading(true)
    setOpsMessage(null)
    try {
      const snapshot = await createInventorySnapshot(safeSnapshotName(snapshotName) || undefined)
      setSnapshotName('')
      setOpsMessage(`Snapshot “${snapshot.name}” criado com ${snapshot.deviceCount} dispositivo(s).`)
      await refreshOperations()
      await inventory.refresh()
    } catch (reason) {
      setOpsMessage(normalizeError(reason))
    } finally {
      setOpsLoading(false)
    }
  }

  async function compareSnapshots() {
    const left = Number(leftId)
    const right = Number(rightId)
    if (!Number.isInteger(left) || !Number.isInteger(right) || left <= 0 || right <= 0 || left === right) {
      setOpsMessage('Selecione dois snapshots diferentes.')
      return
    }
    setOpsLoading(true)
    setOpsMessage(null)
    try {
      const next = await compareInventorySnapshots(left, right)
      setDiff(next)
      setOpsMessage(`Comparação concluída: ${next.added.length} adicionado(s), ${next.removed.length} removido(s), ${next.changed.length} alterado(s).`)
      await refreshOperations()
    } catch (reason) {
      setOpsMessage(normalizeError(reason))
    } finally {
      setOpsLoading(false)
    }
  }

  async function removeSnapshot(snapshot: SnapshotSummary) {
    if (!window.confirm(`Excluir o snapshot “${snapshot.name}”? O inventário atual não será alterado.`)) return
    setOpsLoading(true)
    setOpsMessage(null)
    try {
      await deleteInventorySnapshot(snapshot.id)
      if (leftId === String(snapshot.id)) setLeftId('')
      if (rightId === String(snapshot.id)) setRightId('')
      if (diff?.left.id === snapshot.id || diff?.right.id === snapshot.id) setDiff(null)
      setOpsMessage('Snapshot removido.')
      await refreshOperations()
    } catch (reason) {
      setOpsMessage(normalizeError(reason))
    } finally {
      setOpsLoading(false)
    }
  }

  function exportMarkdown() {
    const report = buildInventoryReport(inventory.devices, insights, snapshots, nowMs)
    downloadTextFile(`ubnt-discovery-report-${dateStamp(nowMs)}.md`, report, 'text/markdown;charset=utf-8')
  }

  function exportJson() {
    const payload = JSON.stringify({
      generatedAtMs: nowMs,
      devices: inventory.devices,
      insights,
      snapshots,
      audit: audit.slice(0, 100),
    }, null, 2)
    downloadTextFile(`ubnt-discovery-report-${dateStamp(nowMs)}.json`, payload, 'application/json;charset=utf-8')
  }

  return (
    <div className="page-stack insights-page" ref={pageRef}>
      <section className="hero-panel compact surface-panel" data-gsap="reveal">
        <div>
          <p className="eyebrow">Análise do inventário</p>
          <h2>Identifique conflitos e alterações sem modificar os equipamentos.</h2>
          <p>A aplicação analisa o inventário local, compara snapshots e registra as operações locais em uma trilha de auditoria.</p>
          <div className="hero-meta"><span>SQLite · esquema v3</span><span>Mapa lógico</span><span>Snapshots</span><span>Auditoria</span></div>
        </div>
        <div className="hero-radar" aria-hidden="true"><Icon name="insights" size={38} /></div>
      </section>

      {!isTauriRuntime() && (
        <div className="runtime-warning" role="alert" data-gsap="reveal">
          <strong>Backend Tauri/Rust não está ativo.</strong>
          <span>A análise usa somente inventário e snapshots reais. Execute <code>npm run dev</code>.</span>
        </div>
      )}

      {(inventory.error || opsMessage) && (
        <div className={inventory.error ? 'error-banner' : 'bench-tip'} data-gsap="reveal">
          <strong>{inventory.error ? 'Análise indisponível:' : 'Operações:'}</strong>
          <span>{inventory.error || opsMessage}</span>
        </div>
      )}

      <section className="stats-grid" data-gsap="reveal">
        <StatCard label="Críticos" value={criticalCount} detail="conflitos que pedem revisão" />
        <StatCard label="Avisos" value={warningCount} detail="inventário potencialmente inconsistente" />
        <StatCard label="Informativos" value={infoCount} detail="contexto operacional" />
        <StatCard label="Snapshots" value={snapshots.length} detail="pontos de comparação locais" />
        <StatCard label="Auditoria" value={inventory.storage?.auditEntryCount ?? audit.length} detail="operações registradas" />
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading">
          <div><span>Mapa lógico por interface</span><strong>{topology.length}</strong></div>
          <small>Não representa topologia física; agrupa o último caminho de discovery persistido.</small>
        </div>
        <div className="topology-board">
          {topology.map((group) => (
            <article className="topology-lane" key={group.interfaceName}>
              <div className="topology-lane-heading">
                <div><strong>{group.interfaceName}</strong><small>{group.devices.length} dispositivo(s)</small></div>
                <span>{group.recentCount} recentes · {group.staleCount} antigos</span>
              </div>
              <div className="topology-trunk" aria-hidden="true" />
              <div className="topology-devices">
                {group.devices.slice(0, 16).map((device) => (
                  <div className="topology-device" key={device.id}>
                    <span className={`topology-status ${nowMs > 0 && nowMs - device.lastSeenMs > settings.insights.staleAfterHours * 60 * 60 * 1000 ? 'stale' : 'recent'}`} />
                    <div><strong>{storedDeviceDisplayName(device)}</strong><small>{device.product || device.platform || device.hostname || 'Sem modelo'}</small></div>
                    <code>{device.primaryIp}</code>
                  </div>
                ))}
                {group.devices.length > 16 && <div className="topology-more">+ {group.devices.length - 16} dispositivo(s)</div>}
              </div>
            </article>
          ))}
          {!inventory.loading && topology.length === 0 && <div className="timeline-empty padded">Nenhum dispositivo persistido para montar o mapa.</div>}
        </div>
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading">
          <div><span>Análise do inventário</span><strong>{insights.length}</strong></div>
          <small>Análise local; nenhum resultado altera a configuração remota.</small>
        </div>
        <div className="insight-list">
          {insights.map((insight) => (
            <article className={`insight-card ${insight.severity}`} key={insight.id}>
              <div className="insight-marker" aria-hidden="true"><Icon name={insight.severity === 'critical' || insight.severity === 'warning' ? 'warning' : 'info'} size={16} /></div>
              <div className="insight-copy">
                <div><strong>{insight.title}</strong><span className={`insight-severity ${insight.severity}`}>{insight.severity}</span></div>
                <p>{insight.description}</p>
                {insight.values.length > 0 && <div className="insight-values">{insight.values.map((value) => <span key={value}>{value}</span>)}</div>}
              </div>
            </article>
          ))}
          {!insights.length && <div className="timeline-empty padded">Nenhum aviso ativo com as regras atuais.</div>}
        </div>
      </section>

      <section className="content-card snapshot-workspace" data-gsap="reveal">
        <div className="section-heading">
          <div><span>Snapshots do inventário</span><strong>{snapshots.length}</strong></div>
          <small>Os snapshots registram somente metadados técnicos; notas e credenciais não são incluídas.</small>
        </div>
        <div className="snapshot-create-row">
          <input value={snapshotName} maxLength={80} placeholder="Nome opcional, ex.: Antes da manutenção" onChange={(event) => setSnapshotName(event.target.value)} />
          <button className="primary-button" type="button" disabled={opsLoading || !isTauriRuntime()} onClick={() => void createSnapshot()}>Criar snapshot</button>
          <button className="secondary-button" type="button" disabled={!inventory.devices.length} onClick={exportMarkdown}>Exportar .md</button>
          <button className="secondary-button" type="button" disabled={!inventory.devices.length} onClick={exportJson}>Exportar .json</button>
        </div>

        <div className="snapshot-grid">
          <div className="snapshot-list">
            {snapshots.slice(0, 12).map((snapshot) => (
              <div className="snapshot-row" key={snapshot.id}>
                <div><strong>{snapshot.name}</strong><small>{formatDateTime(snapshot.createdAtMs)} · {snapshot.deviceCount} dispositivo(s)</small></div>
                <button className="text-button danger-hover" type="button" disabled={opsLoading} onClick={() => void removeSnapshot(snapshot)}>Excluir</button>
              </div>
            ))}
            {!snapshots.length && <div className="timeline-empty">Nenhum snapshot criado.</div>}
          </div>

          <div className="snapshot-compare">
            <strong>Comparar dois momentos</strong>
            <div className="snapshot-selects">
              <select value={leftId} onChange={(event) => setLeftId(event.target.value)}>
                <option value="">Snapshot inicial</option>
                {snapshots.map((snapshot) => <option value={snapshot.id} key={snapshot.id}>{snapshot.name}</option>)}
              </select>
              <span>→</span>
              <select value={rightId} onChange={(event) => setRightId(event.target.value)}>
                <option value="">Snapshot final</option>
                {snapshots.map((snapshot) => <option value={snapshot.id} key={snapshot.id}>{snapshot.name}</option>)}
              </select>
              <button className="secondary-button" type="button" disabled={opsLoading || snapshots.length < 2} onClick={() => void compareSnapshots()}>Comparar</button>
            </div>
            {diff && <SnapshotDiffView diff={diff} />}
          </div>
        </div>
      </section>

      <section className="content-card" data-gsap="reveal">
        <div className="section-heading">
          <div><span>Trilha de auditoria local</span><strong>{audit.length}</strong></div>
          <button className="text-button" type="button" onClick={() => void refreshOperations()}>Atualizar</button>
        </div>
        <div className="audit-list">
          {audit.slice(0, 60).map((entry) => (
            <div className="audit-row" key={entry.id}>
              <span className="audit-action">{auditLabel(entry.action)}</span>
              <div><strong>{entry.detail}</strong>{entry.deviceId && <small>{entry.deviceId}</small>}</div>
              <time>{formatRelativeTime(entry.timestampMs, nowMs)}</time>
            </div>
          ))}
          {!audit.length && <div className="timeline-empty">Nenhuma operação auditada ainda.</div>}
        </div>
      </section>
    </div>
  )
}

function SnapshotDiffView({ diff }: { diff: SnapshotDiff }) {
  const items = [
    ...diff.added.map((item) => ({ ...item, tone: 'success' as const, label: 'Adicionado' })),
    ...diff.removed.map((item) => ({ ...item, tone: 'warning' as const, label: 'Ausente' })),
    ...diff.changed.map((item) => ({ ...item, tone: 'info' as const, label: 'Alterado' })),
  ]
  return (
    <div className="snapshot-diff">
      <div className="snapshot-diff-summary">
        <span className="success">+{diff.added.length}</span>
        <span className="warning">−{diff.removed.length}</span>
        <span className="info">~{diff.changed.length}</span>
      </div>
      <div className="snapshot-diff-list">
        {items.slice(0, 24).map((item) => (
          <div className={`snapshot-diff-row ${item.tone}`} key={`${item.changeType}-${item.deviceId}`}>
            <span>{item.label}</span>
            <div><strong>{item.displayName}</strong><small>{item.changedFields.length ? item.changedFields.join(', ') : `${item.beforeIp || '—'} → ${item.afterIp || '—'}`}</small></div>
            <code>{item.beforeIp || '—'} → {item.afterIp || '—'}</code>
          </div>
        ))}
        {!items.length && <div className="timeline-empty">Os snapshots têm o mesmo conjunto de campos monitorados.</div>}
      </div>
    </div>
  )
}

function auditLabel(action: string) {
  const labels: Record<string, string> = {
    open_panel: 'Painel',
    service_probe: 'Probe',
    annotation_updated: 'Anotação',
    history_cleared: 'Histórico',
    history_pruned: 'Retenção',
    monitoring_pruned: 'Monitor',
    snapshot_created: 'Snapshot',
    snapshot_deleted: 'Snapshot',
    snapshot_compared: 'Comparação',
  }
  return labels[action] ?? action.replaceAll('_', ' ')
}

function normalizeError(reason: unknown) {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  try { return JSON.stringify(reason) } catch { return 'Erro desconhecido.' }
}

function dateStamp(timestampMs: number) {
  const date = new Date(timestampMs || 0)
  const safe = Number.isNaN(date.getTime()) ? new Date(0) : date
  return `${safe.getFullYear()}-${String(safe.getMonth() + 1).padStart(2, '0')}-${String(safe.getDate()).padStart(2, '0')}`
}
