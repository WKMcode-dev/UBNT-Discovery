import { DEFAULT_SETTINGS, sanitizeSettings, type AppSettings } from './settings'

const STORAGE_KEY = 'ubnt-discovery-2026.settings.v1'

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? sanitizeSettings(JSON.parse(raw)) : structuredClone(DEFAULT_SETTINGS)
  } catch {
    return structuredClone(DEFAULT_SETTINGS)
  }
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)))
}

export function resetStoredSettings() {
  localStorage.removeItem(STORAGE_KEY)
}
