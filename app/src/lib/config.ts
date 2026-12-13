import Constants from 'expo-constants'

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>

// Public URL of the Groundwork backend (CoinGecko proxy + price-note signer).
// Not a secret: the CoinGecko key stays on the server.
export const BACKEND_URL: string = extra.backendUrl ?? 'http://10.0.2.2:8787'

// Which Solana cluster the escrow program lives on, set in app.json `extra.cluster`.
export const CLUSTER: 'mainnet' | 'devnet' = extra.cluster === 'mainnet' ? 'mainnet' : 'devnet'
export const IS_MAINNET = CLUSTER === 'mainnet'
export const NETWORK_LABEL = IS_MAINNET ? 'Mainnet' : 'Devnet'
// Mainnet needs a real RPC provider; the public endpoint rate-limits hard.
export const RPC_URL: string | undefined = extra.rpcUrl || undefined

export const ATTRIBUTION = 'Data by CoinGecko API'

// Devnet only: a test community token from the backend faucet, priced from BONK on mainnet (backend MINT_MAP).
export const TEST_MINT: string | undefined = IS_MAINNET ? undefined : extra.testMint
