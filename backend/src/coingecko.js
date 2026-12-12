// CoinGecko API client. The key lives only here, on the server (never in the APK).
// Endpoints verified against docs.coingecko.com; see README "How CoinGecko API is used".

const NETWORK = 'solana'
const TTL_MS = 60_000

export class CoinGeckoError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
  }
}

export function createCoinGecko({ apiKey, plan = 'pro', fetchImpl = fetch }) {
  const base = plan === 'demo' ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3'
  const header = plan === 'demo' ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key'
  const cache = new Map()

  async function get(path) {
    if (!apiKey) throw new CoinGeckoError('COINGECKO_API_KEY is not set on the server', 503)
    const hit = cache.get(path)
    if (hit && hit.expires > Date.now()) return hit.value
    const res = await fetchImpl(base + path, { headers: { accept: 'application/json', [header]: apiKey } })
    if (res.status === 404) throw new CoinGeckoError('Token not found on CoinGecko', 404)
    if (!res.ok) throw new CoinGeckoError(`CoinGecko ${res.status} for ${path.split('?')[0]}`, 502)
    const value = await res.json()
    cache.set(path, { value, expires: Date.now() + TTL_MS })
    return value
  }

  return {
    tokenInfo: (mint) => get(`/onchain/networks/${NETWORK}/tokens/${mint}/info`),
    topHolders: (mint) => get(`/onchain/networks/${NETWORK}/tokens/${mint}/top_holders?holders=40`),
    tokenWithPools: (mint) => get(`/onchain/networks/${NETWORK}/tokens/${mint}?include=top_pools`),
    poolOhlcv: (pool, timeframe = 'hour', limit = 48) =>
      get(`/onchain/networks/${NETWORK}/pools/${pool}/ohlcv/${timeframe}?aggregate=1&limit=${limit}`),
    tokenPrice: (mint) => get(`/onchain/simple/networks/${NETWORK}/token_price/${mint}`),
  }
}
