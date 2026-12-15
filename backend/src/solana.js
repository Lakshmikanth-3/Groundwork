// Minimal Solana helpers: base58, Ed25519 price-note signing, Job account reads.
import { createPrivateKey, createPublicKey, sign } from 'node:crypto'
import { address as toAddress, getAddressEncoder, getProgramDerivedAddress } from '@solana/kit'

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export function base58Decode(str) {
  let n = 0n
  for (const ch of str) {
    const i = ALPHABET.indexOf(ch)
    if (i < 0) throw new Error('invalid base58')
    n = n * 58n + BigInt(i)
  }
  const bytes = []
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn))
    n >>= 8n
  }
  for (const ch of str) {
    if (ch !== '1') break
    bytes.unshift(0)
  }
  return Uint8Array.from(bytes)
}

export function base58Encode(bytes) {
  let n = 0n
  for (const b of bytes) n = (n << 8n) | BigInt(b)
  let out = ''
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out
    n /= 58n
  }
  for (const b of bytes) {
    if (b !== 0) break
    out = '1' + out
  }
  return out
}

export function isAddress(s) {
  try {
    return typeof s === 'string' && base58Decode(s).length === 32
  } catch {
    return false
  }
}

const b64url = (b) => Buffer.from(b).toString('base64url')

/** Loads a Solana CLI keypair (64-byte JSON array) as a Node Ed25519 signer. */
export function loadSigner(secretJson) {
  const bytes = Uint8Array.from(JSON.parse(secretJson))
  if (bytes.length !== 64) throw new Error('PRICE_SIGNER_SECRET must be a 64-byte JSON array')
  const seed = bytes.slice(0, 32)
  const pub = bytes.slice(32)
  const privateKey = createPrivateKey({ key: { kty: 'OKP', crv: 'Ed25519', d: b64url(seed), x: b64url(pub) }, format: 'jwk' })
  // Guard against a mismatched pair.
  const derived = createPublicKey(privateKey).export({ format: 'jwk' }).x
  if (derived !== b64url(pub)) throw new Error('PRICE_SIGNER_SECRET public half does not match its seed')
  return { publicKey: base58Encode(pub), sign: (msg) => new Uint8Array(sign(null, Buffer.from(msg), privateKey)) }
}

/** USD price per whole token, scaled 1e12 (matches the program's PRICE_SCALE). */
export function toPriceE12(priceUsd) {
  const [int, frac = ''] = Number(priceUsd).toFixed(12).split('.')
  return BigInt(int) * 1_000_000_000_000n + BigInt(frac.padEnd(12, '0').slice(0, 12))
}

/** job (32) | mint (32) | price_e12 (u64 LE) | timestamp (i64 LE) — see programs/groundwork/src/constants.rs */
export function priceNoteMessage(job, mint, priceE12, timestamp) {
  const msg = new Uint8Array(80)
  msg.set(base58Decode(job), 0)
  msg.set(base58Decode(mint), 32)
  const view = new DataView(msg.buffer)
  view.setBigUint64(64, priceE12, true)
  view.setBigInt64(72, BigInt(timestamp), true)
  return msg
}

export async function getAccountData(rpcUrl, address) {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [address, { encoding: 'base64', commitment: 'confirmed' }] }),
  })
  const json = await res.json()
  const v = json.result?.value
  if (!v) return null
  return { owner: v.owner, data: Buffer.from(v.data[0], 'base64') }
}

/** The claim account of a worker on a job (seeds in programs/groundwork/src/constants.rs). */
export async function findClaim(programId, job, worker) {
  const enc = getAddressEncoder()
  const [claim] = await getProgramDerivedAddress({
    programAddress: toAddress(programId),
    seeds: ['claim', enc.encode(toAddress(job)), enc.encode(toAddress(worker))],
  })
  return claim
}

/** Claim layout: discriminator 8, job 32, worker 32, identity 32, sgt 1, status 1, photo_hash 32, ... */
export function decodeClaim(data) {
  return {
    job: base58Encode(data.subarray(8, 40)),
    worker: base58Encode(data.subarray(40, 72)),
    status: data[105],
    photoHash: data.subarray(106, 138).toString('hex'),
  }
}

/** Decodes a Job account (layout of programs/groundwork/src/state.rs). */
export function decodeJob(data) {
  let o = 8 // discriminator
  const key = () => base58Encode(data.subarray(o, (o += 32)))
  const u64 = () => ((o += 8), data.readBigUInt64LE(o - 8))
  const i64 = () => ((o += 8), data.readBigInt64LE(o - 8))
  const u16 = () => ((o += 2), data.readUInt16LE(o - 2))
  const poster = key()
  const mint = key()
  const jobId = u64()
  const usdPriceMicro = u64()
  const tokensPerSlot = u64()
  const slotsTotal = u16()
  const slotsTaken = u16()
  const slotsPaid = u16()
  const openClaims = u16()
  const deadline = i64()
  const geoCommit = Buffer.from(data.subarray(o, (o += 32))).toString('hex')
  const proofType = data[o++]
  const decimals = data[o++]
  return { poster, mint, jobId, usdPriceMicro, tokensPerSlot, slotsTotal, slotsTaken, slotsPaid, openClaims, deadline, geoCommit, proofType, decimals }
}
