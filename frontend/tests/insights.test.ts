import test from 'node:test'
import assert from 'node:assert/strict'
import type { StoredDevice } from '../src/types/inventory.ts'
import {
  buildInventoryInsights,
  buildInventoryReport,
  buildTopologyGroups,
  safeSnapshotName,
} from '../src/utils/insights.ts'

function device(overrides: Partial<StoredDevice> = {}): StoredDevice {
  return {
    id: '02:11:22:33:44:55',
    mac: '02:11:22:33:44:55',
    primaryIp: '192.168.50.20',
    sourceIp: '192.168.50.20',
    hostname: 'LAB001',
    product: 'NanoStation loco M5',
    platform: 'LM5',
    firmware: '6.3.2',
    essid: 'LAB-NET',
    interfaceName: 'Ethernet',
    protocolVersion: 1,
    firstSeenMs: 1_000,
    lastSeenMs: 100_000,
    seenCount: 4,
    favorite: false,
    alias: '',
    notes: '',
    tags: [],
    addresses: [],
    ...overrides,
  }
}

const options = {
  staleAfterHours: 24,
  showLinkLocalInsights: true,
  showUnknownFirmwareInsights: true,
  duplicateHostnameWarnings: true,
}

test('inventory insights detect conflict, stale, link-local and unknown firmware without claiming physical topology', () => {
  const nowMs = 50 * 60 * 60 * 1000
  const devices = [
    device({ id: 'A', mac: 'AA:AA:AA:AA:AA:01', primaryIp: '192.168.50.10', hostname: 'dup', lastSeenMs: nowMs - 25 * 60 * 60 * 1000 }),
    device({ id: 'B', mac: 'AA:AA:AA:AA:AA:02', primaryIp: '192.168.50.10', hostname: 'dup', firmware: null, interfaceName: 'Wi-Fi' }),
    device({ id: 'C', mac: 'AA:AA:AA:AA:AA:03', primaryIp: '169.254.10.20', hostname: 'bench', interfaceName: 'Ethernet 2' }),
  ]
  const result = buildInventoryInsights(devices, nowMs, options)
  const types = new Set(result.map((item) => item.type))
  assert.ok(types.has('duplicate_ip'))
  assert.ok(types.has('duplicate_hostname'))
  assert.ok(types.has('stale_devices'))
  assert.ok(types.has('link_local'))
  assert.ok(types.has('unknown_firmware'))
  assert.equal(result[0].severity, 'critical')
})

test('insight configuration matrix respects toggles and stale threshold bounds', () => {
  const nowMs = 48 * 60 * 60 * 1000
  const devices = [
    device({ id: 'A', primaryIp: '169.254.1.1', hostname: 'same', firmware: null, lastSeenMs: 0 }),
    device({ id: 'B', mac: '02:11:22:33:44:56', primaryIp: '169.254.1.2', hostname: 'same', firmware: null, lastSeenMs: 0 }),
  ]
  let cases = 0
  for (const showLinkLocalInsights of [false, true]) {
    for (const showUnknownFirmwareInsights of [false, true]) {
      for (const duplicateHostnameWarnings of [false, true]) {
        for (const staleAfterHours of [-100, 1, 24, 8760, 999999]) {
          cases += 1
          const result = buildInventoryInsights(devices, nowMs, {
            staleAfterHours,
            showLinkLocalInsights,
            showUnknownFirmwareInsights,
            duplicateHostnameWarnings,
          })
          const types = new Set(result.map((item) => item.type))
          assert.equal(types.has('link_local'), showLinkLocalInsights)
          assert.equal(types.has('unknown_firmware'), showUnknownFirmwareInsights)
          assert.equal(types.has('duplicate_hostname'), duplicateHostnameWarnings)
        }
      }
    }
  }
  assert.equal(cases, 40)
})

test('logical topology groups by discovery interface and prioritizes favorites/recent devices', () => {
  const nowMs = 10_000_000
  const devices = [
    device({ id: 'old', interfaceName: 'Ethernet', lastSeenMs: 1, favorite: false }),
    device({ id: 'fav', mac: '02:11:22:33:44:56', interfaceName: 'Ethernet', lastSeenMs: nowMs, favorite: true }),
    device({ id: 'wifi', mac: '02:11:22:33:44:57', interfaceName: 'Wi-Fi', lastSeenMs: nowMs }),
  ]
  const groups = buildTopologyGroups(devices, nowMs, 1)
  assert.equal(groups.length, 2)
  assert.equal(groups[0].interfaceName, 'Ethernet')
  assert.equal(groups[0].devices[0].id, 'fav')
  assert.equal(groups[0].recentCount, 1)
  assert.equal(groups[0].staleCount, 1)
})

test('snapshot/report text is bounded and markdown escapes inventory-controlled separators', () => {
  assert.equal(safeSnapshotName(`  Bancada\u0000${'x'.repeat(200)}  `).length, 80)
  assert.equal(safeSnapshotName('A\nB'), 'AB')

  const devices = [device({ alias: 'Bancada | LAB', product: 'Nano\nStation' })]
  const report = buildInventoryReport(devices, [], [{ id: 1, name: 'Antes', createdAtMs: 1000, deviceCount: 1 }], 1_700_000_000_000)
  assert.match(report, /Poste \\| LAB/)
  assert.match(report, /Nano Station/)
  assert.match(report, /Snapshots armazenados: 1/)
  assert.doesNotMatch(report, /password|credential|private key/i)
})
