import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ACCENT_PALETTES,
  type AccentId,
  type AnimationIntensity,
  type PanelProtocol,
  type ThemeMode,
} from '../../config/settings'
import { useAppSettings } from '../../context/AppSettingsContext'
import { useGsapPageMotion } from '../../motion/useGsapPageMotion'
import { getStorageInfo, isTauriRuntime, pruneDeviceHistory, pruneMonitoringSamples } from '../../services/tauri'
import type { StorageInfo } from '../../types/inventory'
import { Icon } from '../../components/Icon/Icon'

export function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useAppSettings()
  const pageRef = useGsapPageMotion()
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [storageMessage, setStorageMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isTauriRuntime()) return
    getStorageInfo().then(setStorage).catch(() => setStorage(null))
  }, [])

  const setAppearance = <K extends keyof typeof settings.appearance>(key: K, value: (typeof settings.appearance)[K]) => updateSettings((current) => ({ ...current, appearance: { ...current.appearance, [key]: value } }))
  const setDiscovery = <K extends keyof typeof settings.discovery>(key: K, value: (typeof settings.discovery)[K]) => updateSettings((current) => ({ ...current, discovery: { ...current.discovery, [key]: value } }))
  const setMonitoring = <K extends keyof typeof settings.monitoring>(key: K, value: (typeof settings.monitoring)[K]) => updateSettings((current) => ({ ...current, monitoring: { ...current.monitoring, [key]: value } }))
  const setInsights = <K extends keyof typeof settings.insights>(key: K, value: (typeof settings.insights)[K]) => updateSettings((current) => ({ ...current, insights: { ...current.insights, [key]: value } }))
  const setSafety = <K extends keyof typeof settings.safety>(key: K, value: (typeof settings.safety)[K]) => updateSettings((current) => ({ ...current, safety: { ...current.safety, [key]: value } }))

  async function pruneNow() {
    setStorageMessage(null)
    try {
      const [eventsRemoved, samplesRemoved] = await Promise.all([
        pruneDeviceHistory(settings.monitoring.historyRetentionDays),
        pruneMonitoringSamples(settings.monitoring.monitoringSampleRetentionDays),
      ])
      setStorageMessage(`${eventsRemoved} evento(s) e ${samplesRemoved} amostra(s) de monitoramento removidos.`)
      setStorage(await getStorageInfo())
    } catch (reason) {
      setStorageMessage(reason instanceof Error ? reason.message : String(reason))
    }
  }

  return (
    <div className="page-stack settings-page" ref={pageRef}>
      <section className="hero-panel compact surface-panel" data-gsap="reveal">
        <div>
          <p className="eyebrow">Preferências locais</p>
          <h2>Aparência, descoberta e monitoramento configuráveis.</h2>
          <p>As preferências visuais são aplicadas na interface. Limites de rede, anotações e persistência são validados novamente no backend Rust.</p>
        </div>
        <div className="hero-radar" aria-hidden="true"><Icon name="settings" size={38} /></div>
      </section>

      <section className="settings-section" data-gsap="reveal">
        <div className="settings-section-heading"><div><p className="eyebrow">Aparência</p><h3>Paleta e movimento</h3></div><span>Paleta discreta</span></div>
        <div className="settings-list">
          <SettingRow title="Tema" description="Acompanhe o sistema ou force claro/escuro.">
            <select className="setting-select" value={settings.appearance.theme} onChange={(event) => setAppearance('theme', event.target.value as ThemeMode)}><option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select>
          </SettingRow>
          <SettingRow title="Cor de destaque" description="Tonalidades discretas com contraste ajustado automaticamente para os controles principais.">
            <div className="palette-grid">{ACCENT_PALETTES.map((palette) => <button key={palette.id} type="button" className={`palette-swatch ${settings.appearance.accent === palette.id ? 'selected' : ''}`} title={palette.label} aria-label={`Paleta ${palette.label}`} style={{ '--swatch': palette.light } as CSSProperties} onClick={() => setAppearance('accent', palette.id as AccentId)}><span /></button>)}</div>
          </SettingRow>
          <SettingRow title="Animações GSAP" description="Desative completamente os movimentos sem alterar a funcionalidade."><Toggle checked={settings.appearance.animationsEnabled} onChange={(value) => setAppearance('animationsEnabled', value)} label="Animações GSAP" /></SettingRow>
          <SettingRow title="Intensidade" description="Sutil reduz deslocamentos e duração."><select className="setting-select" value={settings.appearance.animationIntensity} disabled={!settings.appearance.animationsEnabled} onChange={(event) => setAppearance('animationIntensity', event.target.value as AnimationIntensity)}><option value="subtle">Sutil</option><option value="balanced">Equilibrada</option></select></SettingRow>
          <SettingRow title="Respeitar movimento reduzido" description="Respeita a preferência de redução de movimento definida no sistema operacional."><Toggle checked={settings.appearance.respectReducedMotion} onChange={(value) => setAppearance('respectReducedMotion', value)} label="Movimento reduzido" /></SettingRow>
        </div>
      </section>

      <section className="settings-section" data-gsap="reveal">
        <div className="settings-section-heading"><div><p className="eyebrow">Descoberta</p><h3>Parâmetros da descoberta</h3></div><span>Compatibilidade com o protocolo legado preservada</span></div>
        <div className="settings-list">
          <SettingRow title="Busca automática" description="Repete a busca real no intervalo escolhido."><Toggle checked={settings.discovery.autoScanEnabled} onChange={(value) => setDiscovery('autoScanEnabled', value)} label="Busca automática" /></SettingRow>
          <NumberSetting label="Intervalo da busca automática" value={settings.discovery.autoScanIntervalSeconds} unit="s" min={10} max={300} step={5} disabled={!settings.discovery.autoScanEnabled} onChange={(value) => setDiscovery('autoScanIntervalSeconds', value)} />
          <NumberSetting label="Janela máxima" value={settings.discovery.scanWindowMs} unit="ms" min={2000} max={10000} step={100} onChange={(value) => setDiscovery('scanWindowMs', value)} />
          <NumberSetting label="Rodadas de envio" value={settings.discovery.sendRounds} unit="x" min={1} max={5} step={1} onChange={(value) => setDiscovery('sendRounds', value)} />
          <NumberSetting label="Intervalo entre rodadas" value={settings.discovery.retryGapMs} unit="ms" min={50} max={500} step={10} onChange={(value) => setDiscovery('retryGapMs', value)} />
          <NumberSetting label="Silêncio após resposta" value={settings.discovery.quietAfterFirstDeviceMs} unit="ms" min={300} max={2500} step={50} onChange={(value) => setDiscovery('quietAfterFirstDeviceMs', value)} />
          <NumberSetting label="Timeout UDP" value={settings.discovery.receiveTimeoutMs} unit="ms" min={100} max={1000} step={20} onChange={(value) => setDiscovery('receiveTimeoutMs', value)} />
          <SettingRow title="Diagnóstico técnico" description="Mostra TX/RX, sockets, descartes e amostras de pacotes desconhecidos."><Toggle checked={settings.discovery.showDiagnostics} onChange={(value) => setDiscovery('showDiagnostics', value)} label="Diagnóstico técnico" /></SettingRow>
          <SettingRow title="Preservar resultados em falha" description="Mantém a tabela anterior se uma busca posterior falhar."><Toggle checked={settings.discovery.retainResultsOnFailure} onChange={(value) => setDiscovery('retainResultsOnFailure', value)} label="Preservar resultados" /></SettingRow>
        </div>
      </section>

      <section className="settings-section" data-gsap="reveal">
        <div className="settings-section-heading"><div><p className="eyebrow">Monitoramento</p><h3>Histórico e estado</h3></div><span>SQLite local</span></div>
        <div className="settings-list">
          <NumberSetting label="Janela de dispositivo recente" value={settings.monitoring.offlineAfterSeconds} unit="s" min={30} max={86400} step={30} onChange={(value) => setMonitoring('offlineAfterSeconds', value)} />
          <NumberSetting label="Retenção do histórico" value={settings.monitoring.historyRetentionDays} unit="dias" min={1} max={3650} step={1} onChange={(value) => setMonitoring('historyRetentionDays', value)} />
          <SettingRow title="Limpeza automática" description="Após as buscas, remove somente eventos mais antigos que a retenção. O inventário permanece."><Toggle checked={settings.monitoring.autoPruneHistory} onChange={(value) => setMonitoring('autoPruneHistory', value)} label="Limpeza automática" /></SettingRow>
          <SettingRow title="Mostrar mudanças após a busca" description="Exibe IP/firmware/hostname alterados logo após uma descoberta."><Toggle checked={settings.monitoring.showRecentChangesAfterScan} onChange={(value) => setMonitoring('showRecentChangesAfterScan', value)} label="Mudanças recentes" /></SettingRow>
          <SettingRow title="Monitoramento periódico de serviços" description="Quando habilitado, a tela Diagnóstico testa TCP 80/443 do dispositivo selecionado no intervalo definido."><Toggle checked={settings.monitoring.serviceProbeEnabled} onChange={(value) => setMonitoring('serviceProbeEnabled', value)} label="Monitoramento de serviços" /></SettingRow>
          <NumberSetting label="Intervalo do monitoramento" value={settings.monitoring.serviceProbeIntervalSeconds} unit="s" min={5} max={300} step={5} disabled={!settings.monitoring.serviceProbeEnabled} onChange={(value) => setMonitoring('serviceProbeIntervalSeconds', value)} />
          <NumberSetting label="Timeout por porta" value={settings.monitoring.probeTimeoutMs} unit="ms" min={100} max={3000} step={100} onChange={(value) => setMonitoring('probeTimeoutMs', value)} />
          <NumberSetting label="Retenção das amostras" value={settings.monitoring.monitoringSampleRetentionDays} unit="dias" min={1} max={3650} step={1} onChange={(value) => setMonitoring('monitoringSampleRetentionDays', value)} />
          <SettingRow title="Recomendações de bancada" description="Destaca APIPA/link-local e sugere a interface mais provável para conexão direta."><Toggle checked={settings.monitoring.showBenchRecommendations} onChange={(value) => setMonitoring('showBenchRecommendations', value)} label="Recomendações de bancada" /></SettingRow>
          <SettingRow title="Notificações do Windows" description="Envia avisos nativos somente para eventos de inventário selecionados. No Windows, notificações nativas completas aparecem no aplicativo instalado."><Toggle checked={settings.monitoring.desktopNotificationsEnabled} onChange={(value) => setMonitoring('desktopNotificationsEnabled', value)} label="Notificações do Windows" /></SettingRow>
          <SettingRow title="Notificar novos dispositivos" description="Avisa quando uma identidade MAC aparece pela primeira vez no inventário local."><Toggle checked={settings.monitoring.notifyNewDevices} disabled={!settings.monitoring.desktopNotificationsEnabled} onChange={(value) => setMonitoring('notifyNewDevices', value)} label="Novos dispositivos" /></SettingRow>
          <SettingRow title="Notificar mudança de IPv4" description="Avisa quando o IP principal de um equipamento conhecido muda."><Toggle checked={settings.monitoring.notifyIpChanges} disabled={!settings.monitoring.desktopNotificationsEnabled} onChange={(value) => setMonitoring('notifyIpChanges', value)} label="Mudança de IPv4" /></SettingRow>
          <SettingRow title="Notificar firmware" description="Avisa quando a versão de firmware observada muda."><Toggle checked={settings.monitoring.notifyFirmwareChanges} disabled={!settings.monitoring.desktopNotificationsEnabled} onChange={(value) => setMonitoring('notifyFirmwareChanges', value)} label="Mudança de firmware" /></SettingRow>
          <SettingRow title="Banco de dados" description={storage ? `${storage.deviceCount} dispositivos · ${storage.eventCount} eventos · ${storage.monitoringSampleCount} amostras · ${storage.snapshotCount} snapshots · ${storage.auditEntryCount} auditorias · esquema v${storage.schemaVersion}` : 'Disponível somente no aplicativo desktop.'}>
            <button className="secondary-button" type="button" disabled={!isTauriRuntime()} onClick={pruneNow}>Aplicar retenção agora</button>
          </SettingRow>
          {storage && <div className="storage-path"><strong>Arquivo local</strong><code>{storage.databasePath}</code></div>}
          {storageMessage && <div className="bench-tip"><strong>SQLite:</strong><span>{storageMessage}</span></div>}
        </div>
      </section>

      <section className="settings-section" data-gsap="reveal">
        <div className="settings-section-heading"><div><p className="eyebrow">Análise</p><h3>Regras e snapshots</h3></div><span>Análise local</span></div>
        <div className="settings-list">
          <NumberSetting label="Considerar inventário antigo após" value={settings.insights.staleAfterHours} unit="h" min={1} max={8760} step={1} onChange={(value) => setInsights('staleAfterHours', value)} />
          <SettingRow title="Destacar IPv4 link-local" description="Mostra 169.254.x.x como contexto de bancada, sem tratá-lo automaticamente como erro."><Toggle checked={settings.insights.showLinkLocalInsights} onChange={(value) => setInsights('showLinkLocalInsights', value)} label="Aviso link-local" /></SettingRow>
          <SettingRow title="Firmware não identificado" description="Cria um aviso informativo quando a descoberta não informa a versão do firmware."><Toggle checked={settings.insights.showUnknownFirmwareInsights} onChange={(value) => setInsights('showUnknownFirmwareInsights', value)} label="Firmware desconhecido" /></SettingRow>
          <SettingRow title="Hostname duplicado" description="Sinaliza hostnames repetidos entre identidades MAC diferentes. Pode ser desativado em ambientes que reutilizam nomes deliberadamente."><Toggle checked={settings.insights.duplicateHostnameWarnings} onChange={(value) => setInsights('duplicateHostnameWarnings', value)} label="Hostname duplicado" /></SettingRow>
        </div>
      </section>

      <section className="settings-section" data-gsap="reveal">
        <div className="settings-section-heading"><div><p className="eyebrow">Segurança</p><h3>Painel e superfície de ataque</h3></div><span>Privilégio mínimo</span></div>
        <div className="settings-list">
          <SettingRow title="Protocolo do painel" description="Somente HTTP ou HTTPS entram na allow-list do backend."><select className="setting-select" value={settings.safety.panelProtocol} onChange={(event) => setSafety('panelProtocol', event.target.value as PanelProtocol)}><option value="http">HTTP</option><option value="https">HTTPS</option></select></SettingRow>
          <SettingRow title="Confirmar antes de abrir" description="Evita abrir acidentalmente a interface de gerenciamento."><Toggle checked={settings.safety.confirmBeforeOpenPanel} onChange={(value) => setSafety('confirmBeforeOpenPanel', value)} label="Confirmar abertura" /></SettingRow>
          <div className="security-summary"><span><Icon name="check" size={13} />CSP restritiva</span><span><Icon name="check" size={13} />Capability mínima</span><span><Icon name="check" size={13} />Sem shell arbitrário</span><span><Icon name="check" size={13} />SQLite parametrizado</span><span><Icon name="check" size={13} />Anotações limitadas no Rust</span><span><Icon name="check" size={13} />Sem credenciais persistidas</span><span><Icon name="check" size={13} />Testes somente em IPs da última descoberta</span></div>
        </div>
      </section>

      <section className="settings-reset" data-gsap="reveal"><div><strong>Restaurar configurações</strong><p>Retorna aparência, descoberta, monitoramento, análise e segurança aos valores recomendados. Não apaga inventário.</p></div><button className="secondary-button danger-hover" type="button" onClick={() => { if (window.confirm('Restaurar todas as configurações para os valores padrão?')) resetSettings() }}>Restaurar padrões</button></section>
    </div>
  )
}

function SettingRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <div className="setting-row"><div><strong>{title}</strong><p>{description}</p></div><div className="setting-control">{children}</div></div>
}

function Toggle({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" className={`toggle ${checked ? 'on' : ''}`} role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}><span /></button>
}

function NumberSetting({ label, value, unit, min, max, step, disabled, onChange }: { label: string; value: number; unit: string; min: number; max: number; step: number; disabled?: boolean; onChange: (value: number) => void }) {
  return <SettingRow title={label} description={`Faixa permitida: ${min}${unit}–${max}${unit}. O backend também aplica limites antes de aceitar o valor recebido por IPC.`}><label className="number-setting"><input type="number" value={value} min={min} max={max} step={step} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} /><span>{unit}</span></label></SettingRow>
}
