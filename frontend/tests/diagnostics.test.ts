import test from 'node:test'
import assert from 'node:assert/strict'
import type { StoredDevice } from '../src/types/inventory.ts'
import type { InterfaceDiagnostic, MonitoringSample } from '../src/types/diagnostics.ts'
import { benchRecommendation, deriveDeviceHealth } from '../src/types/diagnostics.ts'

const device: StoredDevice = {
  id: '02:11:22:33:44:55', mac: '02:11:22:33:44:55', primaryIp: '192.168.50.20', sourceIp: '192.168.50.20',
  hostname: 'LAB001', product: 'NanoStation loco M5', platform: 'LM5', firmware: '6.3.2', essid: 'LAB-NET',
  interfaceName: 'Ethernet', protocolVersion: 1, firstSeenMs: 1000, lastSeenMs: 100_000, seenCount: 4,
  favorite: false, alias: '', notes: '', tags: [], addresses: [],
}

function sample(id: number, reachable: boolean, checkedAtMs = 200_000): MonitoringSample {
  return {
    id,
    deviceId: device.id,
    ip: device.primaryIp,
    serviceStatus: reachable ? 'http' : 'unavailable',
    httpReachable: reachable,
    httpsReachable: false,
    bestLatencyMs: reachable ? 12 : null,
    checkedAtMs,
  }
}

test('bench recommendation prefers APIPA over ordinary LAN', () => {
  const interfaces: InterfaceDiagnostic[] = [
    { name: 'Wi-Fi', localIp: '192.168.10.30', netmask: '255.255.255.0', broadcastIp: '192.168.10.255', isApipa: false, isPrivate: true, isLoopback: false, modeHint: 'lan' },
    { name: 'Ethernet', localIp: '169.254.10.20', netmask: '255.255.0.0', broadcastIp: '169.254.255.255', isApipa: true, isPrivate: false, isLoopback: false, modeHint: 'bench' },
  ]
  const recommendation = benchRecommendation(interfaces)
  assert.equal(recommendation.level, 'ready')
  assert.equal(recommendation.interfaceName, 'Ethernet')
  assert.match(recommendation.message, /169\.254\.10\.20/)
})

test('health favors recent real discovery over web-port failure', () => {
  assert.equal(deriveDeviceHealth(device, [sample(1, false)], 110_000, 30), 'online')
})

test('health becomes unstable when old discovery has mixed service probes', () => {
  assert.equal(deriveDeviceHealth(device, [sample(3, true), sample(2, false), sample(1, true)], 500_000, 30), 'unstable')
})

test('health only declares offline after multiple failures and stale discovery', () => {
  assert.equal(deriveDeviceHealth(device, [sample(3, false), sample(2, false), sample(1, false)], 500_000, 30), 'offline')
  assert.equal(deriveDeviceHealth(device, [sample(1, false)], 500_000, 30), 'unknown')
})
