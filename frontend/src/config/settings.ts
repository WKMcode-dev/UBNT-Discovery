export type ThemeMode = 'system' | 'light' | 'dark'
export type AccentId = 'gray' | 'blue' | 'red' | 'orange' | 'yellow' | 'green' | 'purple' | 'pink' | 'brown'
export type AnimationIntensity = 'subtle' | 'balanced'
export type PanelProtocol = 'http' | 'https'

export interface AppSettings {
  appearance: {
    theme: ThemeMode
    accent: AccentId
    animationsEnabled: boolean
    animationIntensity: AnimationIntensity
    respectReducedMotion: boolean
  }
  discovery: {
    preferredInterface: string
    autoScanEnabled: boolean
    autoScanIntervalSeconds: number
    scanWindowMs: number
    sendRounds: number
    retryGapMs: number
    quietAfterFirstDeviceMs: number
    receiveTimeoutMs: number
    showDiagnostics: boolean
    retainResultsOnFailure: boolean
  }
  monitoring: {
    offlineAfterSeconds: number
    historyRetentionDays: number
    autoPruneHistory: boolean
    showRecentChangesAfterScan: boolean
    serviceProbeEnabled: boolean
    serviceProbeIntervalSeconds: number
    probeTimeoutMs: number
    monitoringSampleRetentionDays: number
    showBenchRecommendations: boolean
    desktopNotificationsEnabled: boolean
    notifyNewDevices: boolean
    notifyIpChanges: boolean
    notifyFirmwareChanges: boolean
  }
  insights: {
    staleAfterHours: number
    showLinkLocalInsights: boolean
    showUnknownFirmwareInsights: boolean
    duplicateHostnameWarnings: boolean
  }
  safety: {
    confirmBeforeOpenPanel: boolean
    panelProtocol: PanelProtocol
  }
}

export interface AccentPalette {
  id: AccentId
  label: string
  light: string
  dark: string
  softLight: string
  softDark: string
}

// Paleta de destaque: tons discretos com variantes para temas claro e escuro.
export const ACCENT_PALETTES: readonly AccentPalette[] = [
  { id: 'gray', label: 'Cinza', light: '#787774', dark: '#9B9A97', softLight: '#F1F1EF', softDark: '#373737' },
  { id: 'blue', label: 'Azul', light: '#2383E2', dark: '#529CCA', softLight: '#E7F3F8', softDark: '#143A4A' },
  { id: 'red', label: 'Vermelho', light: '#EB5757', dark: '#FF7369', softLight: '#FDEBEC', softDark: '#4B2727' },
  { id: 'orange', label: 'Laranja', light: '#D9730D', dark: '#FFA344', softLight: '#FAEBDD', softDark: '#4A3524' },
  { id: 'yellow', label: 'Amarelo', light: '#CB912F', dark: '#FFDC49', softLight: '#FBF3DB', softDark: '#4A421F' },
  { id: 'green', label: 'Verde', light: '#448361', dark: '#4DAB9A', softLight: '#EDF3EC', softDark: '#173C36' },
  { id: 'purple', label: 'Roxo', light: '#9065B0', dark: '#9A6DD7', softLight: '#F3F0F7', softDark: '#36284A' },
  { id: 'pink', label: 'Rosa', light: '#C14C8A', dark: '#E255A1', softLight: '#F5E0E9', softDark: '#472439' },
  { id: 'brown', label: 'Marrom', light: '#9F6B53', dark: '#BA856F', softLight: '#EEE0DA', softDark: '#3E302B' },
] as const

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: {
    theme: 'system',
    accent: 'blue',
    animationsEnabled: true,
    animationIntensity: 'balanced',
    respectReducedMotion: true,
  },
  discovery: {
    preferredInterface: '',
    autoScanEnabled: false,
    autoScanIntervalSeconds: 30,
    scanWindowMs: 5200,
    sendRounds: 3,
    retryGapMs: 140,
    quietAfterFirstDeviceMs: 850,
    receiveTimeoutMs: 220,
    showDiagnostics: true,
    retainResultsOnFailure: true,
  },
  monitoring: {
    offlineAfterSeconds: 120,
    historyRetentionDays: 90,
    autoPruneHistory: true,
    showRecentChangesAfterScan: true,
    serviceProbeEnabled: false,
    serviceProbeIntervalSeconds: 15,
    probeTimeoutMs: 800,
    monitoringSampleRetentionDays: 30,
    showBenchRecommendations: true,
    desktopNotificationsEnabled: true,
    notifyNewDevices: true,
    notifyIpChanges: true,
    notifyFirmwareChanges: true,
  },
  insights: {
    staleAfterHours: 24,
    showLinkLocalInsights: true,
    showUnknownFirmwareInsights: true,
    duplicateHostnameWarnings: true,
  },
  safety: {
    confirmBeforeOpenPanel: true,
    panelProtocol: 'http',
  },
}

const themes = new Set<ThemeMode>(['system', 'light', 'dark'])
const accents = new Set<AccentId>(ACCENT_PALETTES.map((palette) => palette.id))
const intensities = new Set<AnimationIntensity>(['subtle', 'balanced'])
const protocols = new Set<PanelProtocol>(['http', 'https'])

export function sanitizeSettings(input: unknown): AppSettings {
  if (!isRecord(input)) return structuredClone(DEFAULT_SETTINGS)

  const appearance = isRecord(input.appearance) ? input.appearance : {}
  const discovery = isRecord(input.discovery) ? input.discovery : {}
  const monitoring = isRecord(input.monitoring) ? input.monitoring : {}
  const insights = isRecord(input.insights) ? input.insights : {}
  const safety = isRecord(input.safety) ? input.safety : {}

  return {
    appearance: {
      theme: themes.has(appearance.theme as ThemeMode) ? appearance.theme as ThemeMode : DEFAULT_SETTINGS.appearance.theme,
      accent: accents.has(appearance.accent as AccentId) ? appearance.accent as AccentId : DEFAULT_SETTINGS.appearance.accent,
      animationsEnabled: bool(appearance.animationsEnabled, DEFAULT_SETTINGS.appearance.animationsEnabled),
      animationIntensity: intensities.has(appearance.animationIntensity as AnimationIntensity)
        ? appearance.animationIntensity as AnimationIntensity
        : DEFAULT_SETTINGS.appearance.animationIntensity,
      respectReducedMotion: bool(appearance.respectReducedMotion, DEFAULT_SETTINGS.appearance.respectReducedMotion),
    },
    discovery: {
      preferredInterface: safeInterfaceName(discovery.preferredInterface),
      autoScanEnabled: bool(discovery.autoScanEnabled, DEFAULT_SETTINGS.discovery.autoScanEnabled),
      autoScanIntervalSeconds: clampNumber(discovery.autoScanIntervalSeconds, 10, 300, DEFAULT_SETTINGS.discovery.autoScanIntervalSeconds),
      scanWindowMs: clampNumber(discovery.scanWindowMs, 2000, 10000, DEFAULT_SETTINGS.discovery.scanWindowMs),
      sendRounds: clampNumber(discovery.sendRounds, 1, 5, DEFAULT_SETTINGS.discovery.sendRounds),
      retryGapMs: clampNumber(discovery.retryGapMs, 50, 500, DEFAULT_SETTINGS.discovery.retryGapMs),
      quietAfterFirstDeviceMs: clampNumber(discovery.quietAfterFirstDeviceMs, 300, 2500, DEFAULT_SETTINGS.discovery.quietAfterFirstDeviceMs),
      receiveTimeoutMs: clampNumber(discovery.receiveTimeoutMs, 100, 1000, DEFAULT_SETTINGS.discovery.receiveTimeoutMs),
      showDiagnostics: bool(discovery.showDiagnostics, DEFAULT_SETTINGS.discovery.showDiagnostics),
      retainResultsOnFailure: bool(discovery.retainResultsOnFailure, DEFAULT_SETTINGS.discovery.retainResultsOnFailure),
    },
    monitoring: {
      offlineAfterSeconds: clampNumber(monitoring.offlineAfterSeconds, 30, 86400, DEFAULT_SETTINGS.monitoring.offlineAfterSeconds),
      historyRetentionDays: clampNumber(monitoring.historyRetentionDays, 1, 3650, DEFAULT_SETTINGS.monitoring.historyRetentionDays),
      autoPruneHistory: bool(monitoring.autoPruneHistory, DEFAULT_SETTINGS.monitoring.autoPruneHistory),
      showRecentChangesAfterScan: bool(monitoring.showRecentChangesAfterScan, DEFAULT_SETTINGS.monitoring.showRecentChangesAfterScan),
      serviceProbeEnabled: bool(monitoring.serviceProbeEnabled, DEFAULT_SETTINGS.monitoring.serviceProbeEnabled),
      serviceProbeIntervalSeconds: clampNumber(monitoring.serviceProbeIntervalSeconds, 5, 300, DEFAULT_SETTINGS.monitoring.serviceProbeIntervalSeconds),
      probeTimeoutMs: clampNumber(monitoring.probeTimeoutMs, 100, 3000, DEFAULT_SETTINGS.monitoring.probeTimeoutMs),
      monitoringSampleRetentionDays: clampNumber(monitoring.monitoringSampleRetentionDays, 1, 3650, DEFAULT_SETTINGS.monitoring.monitoringSampleRetentionDays),
      showBenchRecommendations: bool(monitoring.showBenchRecommendations, DEFAULT_SETTINGS.monitoring.showBenchRecommendations),
      desktopNotificationsEnabled: bool(monitoring.desktopNotificationsEnabled, DEFAULT_SETTINGS.monitoring.desktopNotificationsEnabled),
      notifyNewDevices: bool(monitoring.notifyNewDevices, DEFAULT_SETTINGS.monitoring.notifyNewDevices),
      notifyIpChanges: bool(monitoring.notifyIpChanges, DEFAULT_SETTINGS.monitoring.notifyIpChanges),
      notifyFirmwareChanges: bool(monitoring.notifyFirmwareChanges, DEFAULT_SETTINGS.monitoring.notifyFirmwareChanges),
    },
    insights: {
      staleAfterHours: clampNumber(insights.staleAfterHours, 1, 8760, DEFAULT_SETTINGS.insights.staleAfterHours),
      showLinkLocalInsights: bool(insights.showLinkLocalInsights, DEFAULT_SETTINGS.insights.showLinkLocalInsights),
      showUnknownFirmwareInsights: bool(insights.showUnknownFirmwareInsights, DEFAULT_SETTINGS.insights.showUnknownFirmwareInsights),
      duplicateHostnameWarnings: bool(insights.duplicateHostnameWarnings, DEFAULT_SETTINGS.insights.duplicateHostnameWarnings),
    },
    safety: {
      confirmBeforeOpenPanel: bool(safety.confirmBeforeOpenPanel, DEFAULT_SETTINGS.safety.confirmBeforeOpenPanel),
      panelProtocol: protocols.has(safety.panelProtocol as PanelProtocol)
        ? safety.panelProtocol as PanelProtocol
        : DEFAULT_SETTINGS.safety.panelProtocol,
    },
  }
}

export function getAccentPalette(id: AccentId): AccentPalette {
  return ACCENT_PALETTES.find((palette) => palette.id === id) ?? ACCENT_PALETTES[1]
}

export function contrastTextForHex(hex: string): '#ffffff' | '#000000' {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : '2383E2'
  const rgb = [0, 2, 4].map((index) => Number.parseInt(normalized.slice(index, index + 2), 16) / 255)
  const linear = rgb.map((channel) => channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4)
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  const contrastWhite = 1.05 / (luminance + 0.05)
  const contrastBlack = (luminance + 0.05) / 0.05
  return contrastWhite >= contrastBlack ? '#ffffff' : '#000000'
}

export function motionIsAllowed(settings: AppSettings, prefersReducedMotion: boolean): boolean {
  return settings.appearance.animationsEnabled
    && !(settings.appearance.respectReducedMotion && prefersReducedMotion)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function bool(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.round(Math.min(max, Math.max(min, value)))
}

function safeInterfaceName(value: unknown) {
  if (typeof value !== 'string') return ''
  const trimmed = [...value.trim()]
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code > 31 && code !== 127
    })
    .join('')
  return trimmed.slice(0, 128)
}
