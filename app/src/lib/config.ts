import Constants from 'expo-constants'

// Public URL of the Groundwork backend (CoinGecko proxy + price-note signer).
// Not a secret: the CoinGecko key stays on the server.
export const BACKEND_URL: string =
  (Constants.expoConfig?.extra?.backendUrl as string | undefined) ?? 'http://10.0.2.2:8787'

export const ATTRIBUTION = 'Data by CoinGecko API'

// The demo community token on devnet, priced from a real mainnet token (see backend MINT_MAP).
export const DEMO_MINT: string | undefined = Constants.expoConfig?.extra?.demoMint as string | undefined
