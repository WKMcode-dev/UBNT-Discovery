import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAppSettings } from '../context/AppSettingsContext'
import {
  getNetworkDiagnostics,
  isTauriRuntime,
  listMonitoringSamples,
  listStoredDevices,
  probeDeviceServices,
} from '../services/tauri'
import type { InterfaceDiagnostic, MonitoringSample, ServiceProbeResult } from '../types/diagnostics'
import type { StoredDevice } from '../types/inventory'

export function useDiagnostics() {
  const { settings } = useAppSettings()
  const [interfaces, setInterfaces] = useState<InterfaceDiagnostic[]>([])
  const [devices, setDevices] = useState<StoredDevice[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [samples, setSamples] = useState<MonitoringSample[]>([])
  const [latestProbe, setLatestProbe] = useState<ServiceProbeResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [probing, setProbing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(0)

  const selectedDevice = useMemo(
    () => devices.find((device) => device.id === selectedId) ?? devices[0] ?? null,
    [devices, selectedId],
  )

  const refresh = useCallback(async () => {
    if (!isTauriRuntime()) {
      setError('Diagnóstico real indisponível no navegador. Execute npm run dev na raiz.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [nextInterfaces, nextDevices] = await Promise.all([
        getNetworkDiagnostics(),
        listStoredDevices(),
      ])
      setInterfaces(nextInterfaces)
      setDevices(nextDevices)
      setSelectedId((current) => current || nextDevices[0]?.id || '')
    } catch (reason) {
      setError(normalizeError(reason))
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshSamples = useCallback(async (deviceId: string) => {
    if (!deviceId || !isTauriRuntime()) {
      setSamples([])
      return
    }
    try {
      setSamples(await listMonitoringSamples(deviceId, 60))
    } catch (reason) {
      setError(normalizeError(reason))
    }
  }, [])

  const probe = useCallback(async () => {
    if (!selectedDevice || !isTauriRuntime()) return null
    setProbing(true)
    setError(null)
    try {
      const result = await probeDeviceServices(
        selectedDevice.id,
        selectedDevice.primaryIp,
        settings.monitoring.probeTimeoutMs,
      )
      setLatestProbe(result)
      await refreshSamples(selectedDevice.id)
      return result
    } catch (reason) {
      setError(normalizeError(reason))
      return null
    } finally {
      setProbing(false)
    }
  }, [refreshSamples, selectedDevice, settings.monitoring.probeTimeoutMs])

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])

  useEffect(() => {
    if (!selectedDevice) return
    const timer = window.setTimeout(() => { void refreshSamples(selectedDevice.id) }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshSamples, selectedDevice])

  useEffect(() => {
    const initial = window.setTimeout(() => setNowMs(Date.now()), 0)
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!settings.monitoring.serviceProbeEnabled || !selectedDevice || !isTauriRuntime()) return
    const interval = Math.max(5, settings.monitoring.serviceProbeIntervalSeconds) * 1000
    const timer = window.setInterval(() => { void probe() }, interval)
    return () => window.clearInterval(timer)
  }, [probe, selectedDevice, settings.monitoring.serviceProbeEnabled, settings.monitoring.serviceProbeIntervalSeconds])

  return {
    interfaces,
    devices,
    selectedDevice,
    selectedId,
    samples,
    latestProbe,
    loading,
    probing,
    error,
    nowMs,
    setSelectedId,
    refresh,
    probe,
  }
}

function normalizeError(reason: unknown) {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  try { return JSON.stringify(reason) } catch { return 'Erro desconhecido.' }
}
