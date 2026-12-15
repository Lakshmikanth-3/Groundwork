# Demo video script (under 3:00)

Record the poster and worker clips separately, then join them. Cut out loading and waiting.

## Before recording

1. Open https://groundwork-backend-urpm.onrender.com and wait for it to load. Reload it every 10 minutes so the job is not lost.
2. Poster phone: wallet connected, test tokens received.
3. Worker phone: a different wallet, connected, with test tokens. Its location must be near the job pin.
4. On an emulator, set a location under Extended controls first.
5. In Fake Wallet, always tap **Authorize**, then **Send transaction to cluster**, within a minute.

## Shots

| Time | Show | Say |
|---|---|---|
| 0:00-0:15 | Home screen | "Groundwork turns any community token into paid real-world work. Communities post jobs on a map, and workers get paid from a Solana escrow in the community's own token." |
| 0:15-0:30 | Tap Connect wallet, approve | "I connect with Mobile Wallet Adapter. This is devnet, with Solana Mobile's Fake Wallet." |
| 0:30-0:55 | Check tab: USDC (blocked), then BONK (passes) | "Before a token can fund a job, live CoinGecko data has to show it is safe. USDC is blocked because its issuer can still mint and freeze. BONK passes all seven checks." |
| 0:55-1:30 | Post: test token, title, $15, pin, Review, Sign and post | "I set the pay in dollars. The app works out the tokens at the live price, adds a volatility buffer, and shows the largest payout the pool can absorb. Signing locks the tokens in escrow." |
| 1:30-1:40 | Job page, View escrow on Solana Explorer | "Here is the escrow on devnet." |
| 1:40-2:20 | Worker phone: Work map, job, Accept, Take proof photo, Submit | "A worker finds the job on the map and accepts it. The proof is a photo taken in the app, with a one-time code and GPS. The photo's hash is signed on-chain." |
| 2:20-2:45 | Poster phone: My jobs, photo, Approve and pay, status Paid | "I check the photo and its distance from the pin, then approve. The payout is priced again at the live rate, and unused tokens come back to me." |
| 2:45-2:55 | Worker phone: job page showing Paid and the amount | "The worker is paid fifteen dollars in the community's token. Groundwork. Powered by CoinGecko API." |

## Keep it accurate

- The test token on devnet is a stand-in that uses BONK's live mainnet price.
- The program refuses fake Seeker Genesis Tokens, and the backend finds real ones on mainnet. Do not say this was tested on a Seeker device.
- The demo video was recorded before the 2% platform fee. Its worker gets the full $15; now it is $14.70, and $0.30 goes to the company.
- Disputes are decided by the project's own reviewer. Do not call this decentralized.
