import { useCallback, useEffect, useState } from 'react'
import {
  getInventorySummary,
  getStorageInfo,
  isTauriRuntime,
  listDeviceEvents,
  listStoredDevices,
  updateDeviceAnnotation,
} from '../services/tauri'
import type {
  DeviceAnnotationInput,
  DeviceEvent,
  InventorySummary,
  StorageInfo,
  StoredDevice,
} from '../types/inventory'

export function useInventory(eventLimit = 100) {
  const [devices, setDevices] = useState<StoredDevice[]>([])
  const [events, setEvents] = useState<DeviceEvent[]>([])
  const [summary, setSummary] = useState<InventorySummary | null>(null)
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!isTauriRuntime()) {
      setError('Histórico real indisponível no navegador. Execute npm run dev na raiz.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [nextDevices, nextEvents, nextSummary, nextStorage] = await Promise.all([
        listStoredDevices(),
        listDeviceEvents(null, eventLimit),
        getInventorySummary(),
        getStorageInfo(),
      ])
      setDevices(nextDevices)
      setEvents(nextEvents)
      setSummary(nextSummary)
      setStorage(nextStorage)
    } catch (reason) {
      setError(normalizeError(reason))
    } finally {
      setLoading(false)
    }
  }, [eventLimit])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  const saveAnnotation = useCallback(async (input: DeviceAnnotationInput) => {
    const updated = await updateDeviceAnnotation(input)
    setDevices((current) => current.map((device) => device.id === updated.id ? updated : device))
    setSummary((current) => current ? {
      ...current,
      favorites: current.favorites
        + (updated.favorite && !devices.find((device) => device.id === updated.id)?.favorite ? 1 : 0)
        - (!updated.favorite && devices.find((device) => device.id === updated.id)?.favorite ? 1 : 0),
    } : current)
    return updated
  }, [devices])

  return { devices, events, summary, storage, loading, error, refresh, saveAnnotation }
}

function normalizeError(reason: unknown) {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  try { return JSON.stringify(reason) } catch { return 'Erro desconhecido.' }
}
