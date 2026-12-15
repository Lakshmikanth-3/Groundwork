import test from 'node:test'
import assert from 'node:assert/strict'
import { checkGps } from '../src/gps.js'

const pin = { lat: 13.03, lng: 80.26, radiusM: 150 }
const T = 1_790_000_000_000
// A phone held still: readings wander by a metre or so.
const real = () => [0, 1, 2, 3].map((i) => ({ lat: 13.03 + i * 1e-5, lng: 80.26 - i * 1e-5, accuracy: 8, mocked: false, at: T - 3000 + i * 1000 }))
const errorsOf = (change, last) => {
  const r = real()
  change?.(r)
  return checkGps(r, pin, T, last).errors.join('; ')
}

test('a phone at the pin passes with no warnings', () => {
  const r = checkGps(real(), pin, T)
  assert.deepEqual([r.errors, r.warnings, r.accuracyM, r.readings], [[], [], 8, 4])
  assert.ok(r.distanceM < 5)
})

test('refuses a fake-location app, even for one reading', () => {
  assert.match(errorsOf((r) => (r[2].mocked = true)), /fake-location/)
})

test('refuses missing, malformed, vague, old or unordered readings', () => {
  assert.match(checkGps(undefined, pin, T).errors[0], /Not enough/)
  assert.match(checkGps(real().slice(0, 2), pin, T).errors[0], /Not enough/)
  assert.match(errorsOf((r) => (r[0].accuracy = null)), /Not enough/)
  assert.match(errorsOf((r) => r.forEach((x) => (x.accuracy = 900))), /only accurate to 900 m/)
  assert.match(errorsOf((r) => (r[0].at -= 3_600_000)), /not from the time/)
  assert.match(errorsOf((r) => (r[3].at = r[1].at)), /out of order/)
})

test('refuses a location that jumps or is away from the pin', () => {
  assert.match(errorsOf((r) => (r[3].lat += 0.1)), /jumped/)
  assert.match(errorsOf((r) => r.forEach((x) => (x.lat += 0.01))), /from the pin/)
})

test('refuses impossible travel since the last proof', () => {
  const singapore = { lat: 1.2868, lng: 103.8545 }
  assert.match(errorsOf(null, { ...singapore, at: T - 600_000 }), /too far from your last proof/)
  assert.equal(errorsOf(null, { ...singapore, at: T - 86_400_000 }), '')
})

test('warns the poster when the readings never move', () => {
  const r = checkGps(real().map((x) => ({ ...x, lat: pin.lat, lng: pin.lng })), pin, T)
  assert.equal(r.errors.length, 0)
  assert.match(r.warnings[0], /did not move/)
})
