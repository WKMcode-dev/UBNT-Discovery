import test from 'node:test'
import assert from 'node:assert/strict'
import type { UbntDevice } from '../src/types/device.ts'
import { devicesToCsv, formatUptime, matchesDevice, wirelessModeLabel, upsertLiveDevice } from '../src/utils/device.ts'

const device: UbntDevice = {
  id: '02:11:22:33:44:55',
  protocolVersion: 1,
  primaryIp: '192.168.50.20',
  sourceIp: '169.254.50.21',
  mac: '02:11:22:33:44:55',
  hostname: 'LAB001',
  product: 'NanoStation loco M5',
  platform: 'LM5',
  firmware: 'XW.ar934x.v6.3.2',
  essid: 'LAB-NET',
  wirelessMode: 2,
  uptimeSeconds: 90061,
  addresses: [{ mac: '02:11:22:33:44:55', ip: '192.168.50.20' }],
  interfaceName: 'Ethernet',
  observedVia: ['Ethernet · 169.254.10.5', 'Compatibilidade wildcard'],
  responseCount: 3,
  lastSeenMs: 0,
}

test('search covers operational identity fields', () => {
  const queries = ['192.168.50', '169.254.50', '02:11:22', 'LAB001', 'nanostation', 'lm5', 'LAB-NET', 'ethernet', 'station', 'wildcard']
  for (const query of queries) assert.equal(matchesDevice(device, query), true, query)
  assert.equal(matchesDevice(device, 'definitely-not-present'), false)
})

test('wireless mode preserves legacy semantic mapping', () => {
  assert.equal(wirelessModeLabel(0), 'Auto')
  assert.equal(wirelessModeLabel(2), 'Station')
  assert.equal(wirelessModeLabel(3), 'Access Point')
  assert.equal(wirelessModeLabel(6), 'Monitor')
  assert.equal(wirelessModeLabel(99), 'Desconhecido (99)')
  assert.equal(wirelessModeLabel(null), '—')
})

test('CSV escapes data and includes operational fields', () => {
  const csv = devicesToCsv([{ ...device, hostname: 'rack,"A"' }])
  assert.match(csv, /"rack,""A"""/)
  assert.match(csv, /"3"/)
  assert.match(csv, /"Station"/)
  assert.match(csv, /Compatibilidade wildcard/)
})

test('uptime formatting handles boundaries', () => {
  assert.equal(formatUptime(null), '—')
  assert.equal(formatUptime(59), '0m')
  assert.equal(formatUptime(3600), '1h 0m')
  assert.equal(formatUptime(90061), '1d 1h 1m')
})


test('live discovery upsert adds then replaces the same MAC identity', () => {
  const base = {
    id: '02:11:22:33:44:55', protocolVersion: 1, primaryIp: '192.168.50.20', sourceIp: '192.168.50.20',
    mac: '02:11:22:33:44:55', hostname: 'LAB001', product: 'NanoStation loco M5', platform: 'LM5',
    firmware: 'v1', essid: 'LAB-NET', wirelessMode: null, uptimeSeconds: null, addresses: [],
    interfaceName: 'Ethernet', observedVia: ['Ethernet'], responseCount: 1, lastSeenMs: 1,
  }
  const first = upsertLiveDevice([], base)
  assert.equal(first.length, 1)
  const updated = upsertLiveDevice(first, { ...base, primaryIp: '192.168.50.21', responseCount: 3, lastSeenMs: 2 })
  assert.equal(updated.length, 1)
  assert.equal(updated[0].primaryIp, '192.168.50.21')
  assert.equal(updated[0].responseCount, 3)
})
