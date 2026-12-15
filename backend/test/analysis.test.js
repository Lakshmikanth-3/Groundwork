import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPublicKey, verify } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { concentrationWarning, evaluateHealth, labelStandIn, maxPayoutUsd, quoteJob, sellValueUsd, volatilityBuffer } from '../src/analysis.js'
import { base58Decode, base58Encode, decodeJob, loadSigner, priceNoteMessage, toPriceE12 } from '../src/solana.js'

// Shapes follow the documented CoinGecko responses.
const healthy = {
  data: {
    attributes: {
      name: 'Good',
      symbol: 'GOOD',
      gt_score: 72.7,
      holders: { count: 19901, distribution_percentage: { top_10: '32.95', '11_20': '7.1', '21_40': '9.5', rest: '50.4' } },
      mint_authority: 'no',
      freeze_authority: 'no',
      is_honeypot: false,
      developer_holding_percentage: '4.2',
    },
  },
}
const pools = { data: { attributes: { total_reserve_in_usd: '850000', price_usd: '0.0117' } } }
const withAttrs = (patch) => ({ data: { attributes: { ...healthy.data.attributes, ...patch } } })
const failed = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id)

test('a healthy token passes every check', () => {
  const r = evaluateHealth(healthy, pools)
  assert.equal(r.pass, true, JSON.stringify(failed(r)))
})

test('honeypot, live authorities, thin liquidity and concentration each fail with a reason', () => {
  assert.deepEqual(failed(evaluateHealth(withAttrs({ is_honeypot: true }), pools)), ['honeypot'])
  assert.deepEqual(failed(evaluateHealth(withAttrs({ freeze_authority: 'Fz1...' }), pools)), ['freeze_authority'])
  assert.deepEqual(failed(evaluateHealth(withAttrs({ mint_authority: 'yes' }), pools)), ['mint_authority'])
  assert.deepEqual(failed(evaluateHealth(healthy, { data: { attributes: { total_reserve_in_usd: '900' } } })), ['liquidity'])
  const whale = withAttrs({ holders: { count: 50, distribution_percentage: { top_10: '91.0' } } })
  assert.deepEqual(failed(evaluateHealth(whale, pools)), ['concentration'])
})

test('unknown data counts as a fail, except an unknown honeypot flag', () => {
  const r = evaluateHealth(withAttrs({ is_honeypot: 'unknown', developer_holding_percentage: undefined }), pools)
  assert.equal(r.pass, false)
  assert.deepEqual(failed(r), ['developer'])
  assert.equal(evaluateHealth({}, {}).pass, false)
})

test('quote converts dollars to tokens with buffer, sell value and cap', () => {
  const q = quoteJob({ usd: 15, slots: 2, priceUsd: 0.0117, poolReserveUsd: 850_000, buffer: 0.08 })
  assert.ok(Math.abs(q.tokensAtPrice - 1282.05) < 0.1)
  assert.ok(Math.abs(q.tokensPerSlot - 1384.6) < 0.1)
  assert.ok(q.sellableForUsd < 15 && q.sellableForUsd > 14.9)
  assert.equal(q.withinCap, true)
})

test('payout cap is about 2% price impact', () => {
  const reserve = 100_000
  const cap = maxPayoutUsd(reserve)
  const x = reserve / 2 // token side, priced at $1
  const impact = 1 - (x / (x + cap)) ** 2
  assert.ok(Math.abs(impact - 0.02) < 1e-9)
  assert.ok(sellValueUsd(cap, 1, reserve) < cap)
})

test('volatility buffer is clamped and grows with volatility', () => {
  const candles = (step) => ({
    data: { attributes: { ohlcv_list: Array.from({ length: 24 }, (_, i) => [1000 - i, 1, 1, 1, 1 + (i % 2) * step, 1]) } },
  })
  assert.equal(volatilityBuffer(candles(0)).buffer, 0.03)
  assert.ok(volatilityBuffer(candles(0.02)).buffer > 0.03)
  assert.equal(volatilityBuffer(candles(0.5)).buffer, 0.3)
})

test('concentration warning names the treasury share', () => {
  const holders = { data: { attributes: { holders: [{ address: 'TREASURY', percentage: '31.0' }] } } }
  const w = concentrationWarning(holders, healthy, 'TREASURY')
  assert.equal(w.warn, true)
  assert.match(w.reasons[0], /31\.0%/)
})

test('base58 round-trips and price scaling matches the program', () => {
  const addr = 'HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ'
  assert.equal(base58Encode(base58Decode(addr)), addr)
  assert.equal(toPriceE12(0.01), 10_000_000_000n)
  assert.equal(toPriceE12(0.0000123456), 12_345_600n)
})

test('price note signature verifies against the signer key', () => {
  const path = '.secrets/price-signer.json'
  if (!existsSync(path)) return
  const s = loadSigner(readFileSync(path, 'utf8'))
  const msg = priceNoteMessage('HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ', s.publicKey, 10n ** 10n, 1_765_000_000)
  assert.equal(msg.length, 80)
  const pub = base58Decode(s.publicKey)
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(pub).toString('base64url') }, format: 'jwk' })
  assert.equal(verify(null, Buffer.from(msg), key, Buffer.from(s.sign(msg))), true)
})

test('decodes a Job account', () => {
  const buf = Buffer.alloc(8 + 32 + 32 + 24 + 8 + 8 + 32 + 3)
  let o = 8
  buf.set(base58Decode('HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ'), o)
  o += 64
  buf.writeBigUInt64LE(7n, o)
  buf.writeBigUInt64LE(15_000_000n, o + 8)
  buf.writeUInt16LE(3, o + 24)
  const j = decodeJob(buf)
  assert.equal(j.poster, 'HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ')
  assert.equal(j.jobId, 7n)
  assert.equal(j.usdPriceMicro, 15_000_000n)
  assert.equal(j.slotsTotal, 3)
})

test('a devnet test mint is labelled as a stand-in and keeps the verdict', () => {
  const real = evaluateHealth(healthy, pools)
  const r = labelStandIn(real)
  assert.equal(r.pass, real.pass)
  assert.equal(r.token.symbol, 'TEST')
  assert.match(r.token.name, /^Test token \(uses GOOD data\)$/)
  assert.equal(r.token.priceUsd, real.token.priceUsd)
  assert.ok(r.checks.every((c) => c.detail.startsWith('GOOD data: ')))
  assert.equal(real.token.symbol, 'GOOD')
})
