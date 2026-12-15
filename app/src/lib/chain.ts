import { address, getBase64Encoder, type Address, type Instruction, type Rpc, type SolanaRpcApi, type TransactionSigner } from '@solana/kit'
import { fetchConfig, findConfigPda, getSettleInstructionAsync, PLATFORM_FEE_BPS } from '@project/anchor'
import * as Crypto from 'expo-crypto'
import type { PriceNote } from './api'

export const ED25519_PROGRAM = address('Ed25519SigVerify111111111111111111111111111')

/** Mint decimals and its token program (SPL Token or Token-2022), read from raw account data. */
export async function getMintInfo(rpc: Rpc<SolanaRpcApi>, mint: Address) {
  const { value } = await rpc.getAccountInfo(mint, { encoding: 'base64' }).send()
  if (!value) throw new Error('Token mint not found on this network')
  const data = getBase64Encoder().encode(value.data[0])
  return { decimals: data[44], tokenProgram: value.owner }
}

/** The platform's share of a payout, and what is left for the worker. Same split as `settle`. */
export const FEE_PERCENT = Number(PLATFORM_FEE_BPS) / 100
export const feeOf = (usd: number) => (usd * FEE_PERCENT) / 100
export const workerGets = (usd: number) => usd - feeOf(usd)

/** Pays a claim at the price in the signed note: worker, company fee, and surplus back to the poster. */
export async function settleInstructions(
  rpc: Rpc<SolanaRpcApi>,
  note: PriceNote,
  a: { payer: TransactionSigner; job: Address; claim: Address; mint: Address; worker: Address; poster: Address },
): Promise<Instruction[]> {
  const { tokenProgram } = await getMintInfo(rpc, a.mint)
  const config = await fetchConfig(rpc, (await findConfigPda())[0])
  return [priceNoteInstruction(note), await getSettleInstructionAsync({ ...a, treasury: config.data.admin, tokenProgram })]
}

/** Ed25519 signature-check instruction carrying the backend's price note (read on-chain by `settle`). */
export function priceNoteInstruction(note: PriceNote): Instruction {
  const b64 = getBase64Encoder()
  const sig = b64.encode(note.signature)
  const msg = b64.encode(note.message)
  const pubkey = new Uint8Array(32)
  pubkey.set(addressBytes(note.signer))
  const data = new Uint8Array(16 + 64 + 32 + msg.length)
  const view = new DataView(data.buffer)
  data[0] = 1
  ;[16, 0xffff, 80, 0xffff, 112, msg.length, 0xffff].forEach((v, i) => view.setUint16(2 + i * 2, v, true))
  data.set(sig, 16)
  data.set(pubkey, 80)
  data.set(msg, 112)
  return { programAddress: ED25519_PROGRAM, accounts: [], data }
}

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function addressBytes(a: string): Uint8Array {
  let n = 0n
  for (const ch of a) n = n * 58n + BigInt(ALPHABET.indexOf(ch))
  const out = new Uint8Array(32)
  for (let i = 31; i >= 0; i--) {
    out[i] = Number(n & 0xffn)
    n >>= 8n
  }
  return out
}

/** Whole tokens (float) to base units, rounded up so the escrow never comes up short. */
export function toBaseUnits(tokens: number, decimals: number): bigint {
  const [i, f = ''] = tokens.toFixed(decimals).split('.')
  const units = BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0')
  return units + 1n
}

export function fromBaseUnits(units: bigint, decimals: number): number {
  return Number(units) / 10 ** decimals
}

// ---- location commitment: sha256("<geohash>:<salt>"), stored on-chain in the job

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'
export function geohash(lat: number, lng: number, precision = 9): string {
  let latR = [-90, 90]
  let lngR = [-180, 180]
  let even = true
  let bit = 0
  let ch = 0
  let out = ''
  while (out.length < precision) {
    const r = even ? lngR : latR
    const v = even ? lng : lat
    const mid = (r[0] + r[1]) / 2
    if (v >= mid) {
      ch = (ch << 1) | 1
      r[0] = mid
    } else {
      ch <<= 1
      r[1] = mid
    }
    even = !even
    if (++bit === 5) {
      out += BASE32[ch]
      bit = 0
      ch = 0
    }
  }
  return out
}

export async function geoCommit(lat: number, lng: number) {
  const hash = geohash(lat, lng)
  const salt = Crypto.randomUUID()
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${hash}:${salt}`)
  return { geohash: hash, salt, commit: hexToBytes(hex) }
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export const fmtUsd = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : `$${v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`
export const fmtTokens = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 4 : 0 })

/** 850 -> "850 m", 1118 -> "1.1 km", 2431000 -> "2,431 km". */
export const fmtDistance = (m: number) =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('en-US', { maximumFractionDigits: m < 100_000 ? 1 : 0 })} km`

/** Short form for large figures on small tiles, e.g. $296.8M. */
export function fmtUsdShort(v: number | null | undefined) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  for (const [size, unit] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) {
    if (v >= size) return `$${(v / size).toFixed(1)}${unit}`
  }
  return fmtUsd(v, 0)
}
