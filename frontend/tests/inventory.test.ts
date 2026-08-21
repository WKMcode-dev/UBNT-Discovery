import test from 'node:test'
import assert from 'node:assert/strict'
import type { StoredDevice } from '../src/types/inventory.ts'
import {
  matchesStoredDevice,
  sanitizeAnnotationDraft,
  storedDeviceDisplayName,
  storedDeviceStatus,
} from '../src/utils/inventory.ts'

const device: StoredDevice = {
  id: '02:11:22:33:44:55', mac: '02:11:22:33:44:55', primaryIp: '192.168.50.20', sourceIp: '169.254.50.21',
  hostname: 'LAB001', product: 'NanoStation loco M5', platform: 'LM5', firmware: '6.3.2', essid: 'LAB-NET',
  interfaceName: 'Ethernet', protocolVersion: 1, firstSeenMs: 1000, lastSeenMs: 100_000, seenCount: 4,
  favorite: true, alias: 'Laboratório A', notes: 'bancada de testes', tags: ['LAB', 'Teste'],
  addresses: [{ mac: '02:11:22:33:44:55', ip: '192.168.50.20', firstSeenMs: 1000, lastSeenMs: 100_000 }],
}

test('inventory search includes annotations and network identity', () => {
  for (const query of ['laboratório', 'teste', '192.168', '169.254', 'nanostation', 'LAB001', 'lm5', 'LAB-NET', 'bancada']) {
    assert.equal(matchesStoredDevice(device, query), true, query)
  }
  assert.equal(matchesStoredDevice(device, 'not-present'), false)
  assert.equal(storedDeviceDisplayName(device), 'Laboratório A')
})

test('recent/offline status has bounded threshold', () => {
  assert.equal(storedDeviceStatus(device, 110_000, 30), 'online')
  assert.equal(storedDeviceStatus(device, 140_001, 30), 'offline')
  assert.equal(storedDeviceStatus(device, 110_000, -999), 'online')
})

test('annotation sanitization enforces bounds and deduplicates tags', () => {
  const result = sanitizeAnnotationDraft({
    deviceId: 'AA:BB:CC:DD:EE:FF\u0000',
    alias: 'A'.repeat(200),
    favorite: true,
    notes: `linha 1\n${'N'.repeat(2000)}`,
    tags: ['LAB', 'lab', ...Array.from({ length: 30 }, (_, index) => `tag-${index}-${'x'.repeat(80)}`)],
  })
  assert.equal(result.alias.length, 80)
  assert.ok(result.notes.length <= 1200)
  assert.ok(result.tags.length <= 12)
  assert.ok(result.tags.every((tag) => tag.length <= 32))
  assert.equal(result.deviceId.includes('\u0000'), false)
})

test('combinatorial annotation matrix remains bounded', () => {
  let cases = 0
  for (const aliasSize of [0, 1, 80, 81, 500]) {
    for (const notesSize of [0, 1, 1200, 1201, 5000]) {
      for (const tagCount of [0, 1, 12, 13, 50]) {
        cases += 1
        const result = sanitizeAnnotationDraft({
          deviceId: 'AA:BB:CC:DD:EE:FF', alias: 'a'.repeat(aliasSize), favorite: false,
          notes: 'n'.repeat(notesSize), tags: Array.from({ length: tagCount }, (_, index) => `tag-${index}-${'x'.repeat(40)}`),
        })
        assert.ok(result.alias.length <= 80)
        assert.ok(result.notes.length <= 1200)
        assert.ok(result.tags.length <= 12)
        assert.ok(result.tags.every((tag) => tag.length <= 32))
      }
    }
  }
  assert.equal(cases, 125)
})
