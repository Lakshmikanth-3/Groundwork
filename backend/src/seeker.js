// Seeker ID: does this wallet hold a genuine Seeker Genesis Token? Those exist only on mainnet,
// so this is a read-only mainnet lookup, whatever network the escrow runs on.
import { address, createSolanaRpc } from '@solana/kit'
import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token'

const TTL_MS = 10 * 60_000

export function createSeeker(rpcUrl) {
  const rpc = createSolanaRpc(rpcUrl)
  const cache = new Map()
  /** Mints of the wallet's Seeker tokens ([] for none), or null when mainnet could not be read. */
  return async function seekerMints(wallet) {
    const hit = cache.get(wallet)
    if (hit && hit.until > Date.now()) return hit.mints
    try {
      const tokens = await Promise.race([
        getSeekerGenesisTokens(rpc, address(wallet)),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), 8000).unref()),
      ])
      const mints = tokens.map((t) => String(t.mint))
      if (cache.size > 5000) cache.clear()
      cache.set(wallet, { mints, until: Date.now() + TTL_MS })
      return mints
    } catch (e) {
      console.error('Seeker lookup failed:', e.message)
      return null
    }
  }
}
