import test from 'node:test'
import assert from 'node:assert/strict'
import { ACCENT_PALETTES, contrastTextForHex, DEFAULT_SETTINGS, motionIsAllowed, sanitizeSettings } from '../src/config/settings.ts'

test('invalid/corrupted settings fall back safely', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS)
  assert.deepEqual(sanitizeSettings('corrupted'), DEFAULT_SETTINGS)
  const result = sanitizeSettings({
    appearance: { theme: 'matrix', accent: '<script>', animationsEnabled: 'yes' },
    discovery: { preferredInterface: 'Ethernet\u0000\nInjected', scanWindowMs: Number.NaN, sendRounds: 99 },
    monitoring: { offlineAfterSeconds: -1, historyRetentionDays: 999999, autoPruneHistory: 'yes', serviceProbeIntervalSeconds: -10, probeTimeoutMs: 99999, monitoringSampleRetentionDays: 99999 },
    insights: { staleAfterHours: 999999, showLinkLocalInsights: 'yes', showUnknownFirmwareInsights: 'no', duplicateHostnameWarnings: 'yes' },
    safety: { panelProtocol: 'javascript', confirmBeforeOpenPanel: 'false' },
  })
  assert.equal(result.appearance.theme, 'system')
  assert.equal(result.appearance.accent, 'blue')
  assert.equal(result.discovery.preferredInterface, 'EthernetInjected')
  assert.equal(result.discovery.sendRounds, 5)
  assert.equal(result.monitoring.offlineAfterSeconds, 30)
  assert.equal(result.monitoring.historyRetentionDays, 3650)
  assert.equal(result.monitoring.autoPruneHistory, true)
  assert.equal(result.monitoring.serviceProbeIntervalSeconds, 5)
  assert.equal(result.monitoring.probeTimeoutMs, 3000)
  assert.equal(result.monitoring.monitoringSampleRetentionDays, 3650)
  assert.equal(result.insights.staleAfterHours, 8760)
  assert.equal(result.insights.showLinkLocalInsights, true)
  assert.equal(result.insights.showUnknownFirmwareInsights, true)
  assert.equal(result.insights.duplicateHostnameWarnings, true)
  assert.equal(result.safety.panelProtocol, 'http')
  assert.equal(result.safety.confirmBeforeOpenPanel, true)
})

test('combinatorial appearance/discovery/monitoring matrix stays inside invariants', () => {
  const themes = ['system', 'light', 'dark', 'invalid']
  const accents = [...ACCENT_PALETTES.map((item) => item.id), 'invalid']
  const scanWindows = [0, 2000, 5200, 10000, 999999]
  const offlineWindows = [-1, 30, 120, 86400, 999999]
  let cases = 0

  for (const theme of themes) {
    for (const accent of accents) {
      for (const scanWindowMs of scanWindows) {
        for (const offlineAfterSeconds of offlineWindows) {
          cases += 1
          const result = sanitizeSettings({
            appearance: { theme, accent, animationsEnabled: true, animationIntensity: 'balanced', respectReducedMotion: true },
            discovery: { scanWindowMs, sendRounds: 3 },
            monitoring: { offlineAfterSeconds },
          })
          assert.ok(['system', 'light', 'dark'].includes(result.appearance.theme))
          assert.ok(ACCENT_PALETTES.some((item) => item.id === result.appearance.accent))
          assert.ok(result.discovery.scanWindowMs >= 2000 && result.discovery.scanWindowMs <= 10000)
          assert.ok(result.monitoring.offlineAfterSeconds >= 30 && result.monitoring.offlineAfterSeconds <= 86400)
        }
      }
    }
  }

  assert.equal(cases, 1000)
})

test('numeric settings are independently bounded', () => {
  const values = [-10_000, 0, 1, 99, 140, 850, 5200, 999_999, Number.POSITIVE_INFINITY]
  for (const value of values) {
    const result = sanitizeSettings({ discovery: {
      autoScanIntervalSeconds: value,
      scanWindowMs: value,
      sendRounds: value,
      retryGapMs: value,
      quietAfterFirstDeviceMs: value,
      receiveTimeoutMs: value,
    }, monitoring: {
      offlineAfterSeconds: value,
      historyRetentionDays: value,
      serviceProbeIntervalSeconds: value,
      probeTimeoutMs: value,
      monitoringSampleRetentionDays: value,
    }, insights: { staleAfterHours: value } })
    assert.ok(result.discovery.autoScanIntervalSeconds >= 10 && result.discovery.autoScanIntervalSeconds <= 300)
    assert.ok(result.discovery.scanWindowMs >= 2000 && result.discovery.scanWindowMs <= 10000)
    assert.ok(result.discovery.sendRounds >= 1 && result.discovery.sendRounds <= 5)
    assert.ok(result.discovery.retryGapMs >= 50 && result.discovery.retryGapMs <= 500)
    assert.ok(result.discovery.quietAfterFirstDeviceMs >= 300 && result.discovery.quietAfterFirstDeviceMs <= 2500)
    assert.ok(result.discovery.receiveTimeoutMs >= 100 && result.discovery.receiveTimeoutMs <= 1000)
    assert.ok(result.monitoring.offlineAfterSeconds >= 30 && result.monitoring.offlineAfterSeconds <= 86400)
    assert.ok(result.monitoring.historyRetentionDays >= 1 && result.monitoring.historyRetentionDays <= 3650)
    assert.ok(result.monitoring.serviceProbeIntervalSeconds >= 5 && result.monitoring.serviceProbeIntervalSeconds <= 300)
    assert.ok(result.monitoring.probeTimeoutMs >= 100 && result.monitoring.probeTimeoutMs <= 3000)
    assert.ok(result.monitoring.monitoringSampleRetentionDays >= 1 && result.monitoring.monitoringSampleRetentionDays <= 3650)
    assert.ok(result.insights.staleAfterHours >= 1 && result.insights.staleAfterHours <= 8760)
  }
})

test('motion policy honors app toggle and reduced motion policy', () => {
  const base = sanitizeSettings(DEFAULT_SETTINGS)
  assert.equal(motionIsAllowed(base, false), true)
  assert.equal(motionIsAllowed(base, true), false)
  base.appearance.respectReducedMotion = false
  assert.equal(motionIsAllowed(base, true), true)
  base.appearance.animationsEnabled = false
  assert.equal(motionIsAllowed(base, false), false)
  assert.equal(motionIsAllowed(base, true), false)
})


test('all accent palettes choose an accessible primary-button foreground', () => {
  function luminance(hex: string) {
    const normalized = hex.slice(1)
    const rgb = [0, 2, 4].map((index) => Number.parseInt(normalized.slice(index, index + 2), 16) / 255)
    const linear = rgb.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
  }
  function contrast(a: string, b: string) {
    const left = luminance(a)
    const right = luminance(b)
    return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05)
  }

  let cases = 0
  for (const palette of ACCENT_PALETTES) {
    for (const accent of [palette.light, palette.dark]) {
      cases += 1
      const foreground = contrastTextForHex(accent)
      assert.ok(contrast(accent, foreground) >= 4.5, `${palette.id} ${accent} -> ${foreground}`)
    }
  }
  assert.equal(cases, ACCENT_PALETTES.length * 2)
})
