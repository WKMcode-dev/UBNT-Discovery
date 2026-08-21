import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { contrastTextForHex, getAccentPalette, motionIsAllowed, sanitizeSettings, type AppSettings } from '../config/settings'
import { loadSettings, resetStoredSettings, saveSettings } from '../config/settingsStorage'

type EffectiveTheme = 'light' | 'dark'

interface AppSettingsContextValue {
  settings: AppSettings
  effectiveTheme: EffectiveTheme
  motionEnabled: boolean
  updateSettings: (updater: (current: AppSettings) => AppSettings) => void
  resetSettings: () => void
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null)

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadSettings)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  const effectiveTheme: EffectiveTheme = settings.appearance.theme === 'system'
    ? systemDark ? 'dark' : 'light'
    : settings.appearance.theme
  const motionEnabled = motionIsAllowed(settings, reducedMotion)

  useEffect(() => {
    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onDark = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    const onMotion = (event: MediaQueryListEvent) => setReducedMotion(event.matches)
    darkQuery.addEventListener('change', onDark)
    motionQuery.addEventListener('change', onMotion)
    return () => {
      darkQuery.removeEventListener('change', onDark)
      motionQuery.removeEventListener('change', onMotion)
    }
  }, [])

  useEffect(() => {
    const palette = getAccentPalette(settings.appearance.accent)
    const root = document.documentElement
    root.dataset.theme = effectiveTheme
    root.dataset.motion = motionEnabled ? 'on' : 'off'
    const accent = effectiveTheme === 'dark' ? palette.dark : palette.light
    root.style.setProperty('--accent', accent)
    root.style.setProperty('--accent-soft', effectiveTheme === 'dark' ? palette.softDark : palette.softLight)
    root.style.setProperty('--accent-foreground', contrastTextForHex(accent))
    root.style.colorScheme = effectiveTheme
    saveSettings(settings)
  }, [effectiveTheme, motionEnabled, settings])

  const updateSettings = useCallback((updater: (current: AppSettings) => AppSettings) => {
    setSettings((current) => sanitizeSettings(updater(current)))
  }, [])

  const resetSettings = useCallback(() => {
    resetStoredSettings()
    setSettings(structuredClone(sanitizeSettings(undefined)))
  }, [])

  const value = useMemo(() => ({ settings, effectiveTheme, motionEnabled, updateSettings, resetSettings }), [
    settings,
    effectiveTheme,
    motionEnabled,
    updateSettings,
    resetSettings,
  ])

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppSettings() {
  const context = useContext(AppSettingsContext)
  if (!context) throw new Error('useAppSettings must be used inside AppSettingsProvider')
  return context
}
