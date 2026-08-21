import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAppSettings } from '../context/AppSettingsContext'
import {
  discoverDevices,
  isTauriRuntime,
  listDeviceEvents,
  listNetworkInterfaces,
  pruneDeviceHistory,
  sendNativeNotification,
  stopDiscovery,
} from '../services/tauri'
import type { DiscoveryDiagnostics, LocalInterface, ScanOptionsInput, UbntDevice } from '../types/device'
import type { DeviceEvent } from '../types/inventory'
import { deviceDisplayName, matchesDevice, upsertLiveDevice } from '../utils/device'

export function useDiscovery() {
  const { settings, updateSettings } = useAppSettings()
  const [devices, setDevices] = useState<UbntDevice[]>([])
  const [interfaces, setInterfaces] = useState<LocalInterface[]>([])
  const [selectedInterface, setSelectedInterfaceState] = useState(settings.discovery.preferredInterface)
  const [query, setQuery] = useState('')
  const [isScanning, setIsScanning] = useState(false)
  const [isStopping, setIsStopping] = useState(false)
  const scanningRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [lastScanAt, setLastScanAt] = useState<number | null>(null)
  const [diagnostics, setDiagnostics] = useState<DiscoveryDiagnostics | null>(null)
  const [scanSequence, setScanSequence] = useState(0)
  const [recentEvents, setRecentEvents] = useState<DeviceEvent[]>([])

  const setSelectedInterface = useCallback((value: string) => {
    setSelectedInterfaceState(value)
    updateSettings((current) => ({
      ...current,
      discovery: { ...current.discovery, preferredInterface: value },
    }))
  }, [updateSettings])

  const refreshInterfaces = useCallback(async () => {
    if (!isTauriRuntime()) return []
    const result = await listNetworkInterfaces()
    setInterfaces(result)
    return result
  }, [])

  useEffect(() => {
    if (!isTauriRuntime()) return
    let active = true

    listNetworkInterfaces()
      .then((result) => {
        if (!active) return
        setInterfaces(result)
        const preferredExists = result.some((item) => item.name === selectedInterface)
        if (selectedInterface && !preferredExists) setSelectedInterfaceState('')
      })
      .catch((reason) => active && setError(normalizeError(reason)))

    return () => { active = false }
  }, [selectedInterface])

  const notifyEvents = useCallback(async (events: DeviceEvent[], liveDevices: UbntDevice[]) => {
    if (!settings.monitoring.desktopNotificationsEnabled || events.length === 0) return

    for (const event of events.slice(0, 6).reverse()) {
      const device = liveDevices.find((item) => item.id === event.deviceId)
      const name = device ? deviceDisplayName(device) : event.deviceId
      let title: string | null = null
      let body = ''

      if (event.eventType === 'new_device' && settings.monitoring.notifyNewDevices) {
        title = 'Novo dispositivo encontrado'
        body = `${name} · ${event.newValue || device?.primaryIp || 'IPv4 detectado'}`
      } else if (event.eventType === 'ip_changed' && settings.monitoring.notifyIpChanges) {
        title = 'IPv4 alterado'
        body = `${name}: ${event.previousValue || '—'} → ${event.newValue || '—'}`
      } else if (event.eventType === 'firmware_changed' && settings.monitoring.notifyFirmwareChanges) {
        title = 'Firmware alterado'
        body = `${name}: ${event.previousValue || '—'} → ${event.newValue || '—'}`
      }

      if (title) {
        try { await sendNativeNotification(title, body) } catch { /* notification is best-effort */ }
      }
    }
  }, [settings.monitoring])

  const scan = useCallback(async () => {
    if (scanningRef.current) return
    if (!isTauriRuntime()) {
      setError('O backend Tauri/Rust não está ativo. Execute npm run dev na raiz.')
      return
    }

    scanningRef.current = true
    setIsScanning(true)
    setIsStopping(false)
    setError(null)
    setDiagnostics(null)
    setRecentEvents([])
    const scanStartedAt = Date.now()
    const previousDevices = devices
    setDevices([])

    let unlistenDevice: UnlistenFn | null = null
    try {
      unlistenDevice = await listen<UbntDevice>('discovery-device', (event) => {
        setDevices((current) => upsertLiveDevice(current, event.payload))
      })

      await refreshInterfaces()
      const options: ScanOptionsInput = {
        interfaceName: selectedInterface || null,
        scanWindowMs: settings.discovery.scanWindowMs,
        sendRounds: settings.discovery.sendRounds,
        retryGapMs: settings.discovery.retryGapMs,
        quietAfterFirstDeviceMs: settings.discovery.quietAfterFirstDeviceMs,
        receiveTimeoutMs: settings.discovery.receiveTimeoutMs,
      }
      const result = await discoverDevices(options)
      setDevices(result.devices)
      setDiagnostics(result.diagnostics)
      setLastScanAt(Date.now())
      setScanSequence((current) => current + 1)

      if (settings.monitoring.showRecentChangesAfterScan || settings.monitoring.desktopNotificationsEnabled) {
        const events = await listDeviceEvents(null, 80)
        const fresh = events.filter((event) => event.timestampMs >= scanStartedAt - 500)
        setRecentEvents(settings.monitoring.showRecentChangesAfterScan ? fresh : [])
        await notifyEvents(fresh, result.devices)
      }
      if (settings.monitoring.autoPruneHistory) {
        await pruneDeviceHistory(settings.monitoring.historyRetentionDays)
      }
    } catch (reason) {
      if (settings.discovery.retainResultsOnFailure) setDevices(previousDevices)
      else setDevices([])
      setError(normalizeError(reason))
    } finally {
      unlistenDevice?.()
      scanningRef.current = false
      setIsScanning(false)
      setIsStopping(false)
    }
  }, [devices, notifyEvents, refreshInterfaces, selectedInterface, settings.discovery, settings.monitoring])

  const stop = useCallback(async () => {
    if (!scanningRef.current || isStopping) return
    setIsStopping(true)
    try {
      await stopDiscovery()
    } catch (reason) {
      setError(normalizeError(reason))
      setIsStopping(false)
    }
  }, [isStopping])

  useEffect(() => {
    if (!settings.discovery.autoScanEnabled || !isTauriRuntime()) return
    const timer = window.setInterval(() => {
      if (!scanningRef.current) void scan()
    }, settings.discovery.autoScanIntervalSeconds * 1000)
    return () => window.clearInterval(timer)
  }, [scan, settings.discovery.autoScanEnabled, settings.discovery.autoScanIntervalSeconds])

  const filteredDevices = useMemo(
    () => devices.filter((device) => matchesDevice(device, query)),
    [devices, query],
  )

  return {
    devices,
    filteredDevices,
    interfaces,
    selectedInterface,
    setSelectedInterface,
    query,
    setQuery,
    isScanning,
    isStopping,
    error,
    lastScanAt,
    diagnostics,
    scanSequence,
    recentEvents,
    refreshInterfaces,
    scan,
    stop,
  }
}

function normalizeError(reason: unknown) {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  try { return JSON.stringify(reason) } catch { return 'Erro desconhecido.' }
}
