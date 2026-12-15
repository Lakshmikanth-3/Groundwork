import { BACKEND_URL } from './config'

export type HealthCheck = { id: string; label: string; pass: boolean; detail: string }
export type Health = {
  mint: string
  referenceMint: string
  pass: boolean
  checks: HealthCheck[]
  token: {
    name: string | null
    symbol: string | null
    image: string | null
    gtScore: number | null
    gtScoreDetails: Record<string, number> | null
    holders: number | null
    distribution: Record<string, string> | null
    developerHoldingPct: number | null
    liquidityUsd: number | null
    volume24hUsd: number | null
    priceUsd: number | null
  }
  pools: { address: string; name: string; reserveUsd: number; volume24hUsd: number }[]
}
export type Quote = {
  healthPass: boolean
  quote: {
    usd: number
    slots: number
    priceUsd: number
    buffer: number
    tokensAtPrice: number
    tokensPerSlot: number
    totalTokens: number
    sellableForUsd: number
    maxPayoutUsd: number
    withinCap: boolean
  }
  concentration: { warn: boolean; message: string | null; reasons: string[]; unavailable?: boolean }
}
export type JobMeta = {
  job: string
  poster: string
  mint: string
  title: string
  description: string
  lat: number
  lng: number
  radiusM: number
  tokenSymbol: string
  createdAt: number
  distanceM?: number
}
export type Proof = {
  job: string
  worker: string
  photoHash: string
  photoUrl: string
  distanceM: number
  takenAt: number
  proofLevel: string
  flags: string[]
  seekerVerified?: boolean
  gps?: { readings: number; accuracyM: number }
}
export type PriceNote = {
  job: string
  mint: string
  priceUsd: number
  priceE12: string
  timestamp: number
  message: string
  signature: string
  signer: string
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: any,
  ) {
    super(message)
  }
}

// Long enough for the free host to wake up and for a photo on mobile data.
const TIMEOUT_MS = 60_000

/** Fails a request that a weak connection left hanging, so the user can retry. */
export async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), ms)
  try {
    return await run(abort.signal)
  } catch (e) {
    if (abort.signal.aborted) throw new Error('The connection is too slow. Check your internet and try again.')
    throw e
  } finally {
    clearTimeout(timer)
  }
}

const call = <T>(path: string, init?: RequestInit & { wallet?: string }) => withTimeout((signal) => request<T>(path, signal, init), TIMEOUT_MS)

async function request<T>(path: string, signal: AbortSignal, init?: RequestInit & { wallet?: string }): Promise<T> {
  const res = await fetch(BACKEND_URL + path, {
    ...init,
    signal,
    headers: { 'content-type': 'application/json', ...(init?.wallet ? { 'x-wallet': init.wallet } : {}) },
  })
  const body = await res.json().catch((e) => {
    if (signal.aborted) throw e
    return {}
  })
  if (!res.ok) throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status, body)
  return body as T
}
const post = <T>(path: string, data: unknown, wallet?: string) =>
  call<T>(path, { method: 'POST', body: JSON.stringify(data), wallet })

export const api = {
  health: (mint: string) => call<Health>(`/api/token/${mint}/health`),
  quote: (mint: string, usd: number, slots: number, treasury?: string) =>
    call<Quote>(`/api/token/${mint}/quote?usd=${usd}&slots=${slots}${treasury ? `&treasury=${treasury}` : ''}`),
  jobs: (q: { lat?: number; lng?: number; km?: number; poster?: string }) => {
    const params = Object.entries(q)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&')
    return call<{ jobs: JobMeta[] }>(`/api/jobs?${params}`)
  },
  saveJob: (data: Record<string, unknown>) => post<JobMeta>('/api/jobs', data),
  photoCode: (job: string, worker: string) => post<{ code: string; expiresAt: number }>('/api/photo-code', { job, worker }, worker),
  uploadProof: (data: Record<string, unknown>) => post<Proof>('/api/proofs', data, data.worker as string),
  proofs: (job: string) => call<{ proofs: Proof[] }>(`/api/proofs?job=${job}`),
  priceNote: (job: string) => post<PriceNote>('/api/price-note', { job }),
  faucet: (wallet: string) => post<{ signature: string; mint: string }>('/api/faucet', { wallet }, wallet),
  /** Genuine Seeker Genesis Token on mainnet? `null` when the lookup failed. */
  seeker: (wallet: string) => call<{ verified: boolean | null }>(`/api/seeker/${wallet}`),
  photoUrl: (path: string) => BACKEND_URL + path,
}
