# Demo video script (under 3:00)

Record the poster and worker clips separately, then join them. Cut out loading and waiting.

## Before recording

1. Open https://groundwork-backend-urpm.onrender.com and wait for it to load. Reload it every 10 minutes so the job is not lost.
2. Poster phone: wallet connected, test tokens received.
3. Worker phone: a different wallet, connected, with test tokens. Its location must be near the job pin.
4. On an emulator, set a location under Extended controls first.
5. In Fake Wallet, always tap **Authorize**, then **Send transaction to cluster**, within a minute.

## Shots

| Starts | Show | Say |
|---|---|---|
| 0:00 | Home | "You did the work and sent the photo, then the client disappeared. Groundwork locks the money before the work starts." |
| 0:08 | Connect, then test tokens | "Mobile Wallet Adapter on devnet, with Solana Mobile's Fake Wallet. A faucet gives free test tokens." |
| 0:20 | Check tab: USDC, then BONK | "Live CoinGecko data decides which tokens can pay a worker. USDC is blocked. BONK passes all seven checks." |
| 0:34 | Post: token, $15 job, pin, review | "The worker receives $14.70 and the platform fee is 2%, $0.30." |
| 1:03 | Sign, then the job page | "One signature locks the tokens in a Solana escrow." |
| 1:13 | Worker phone: map, job, accept | "The worker sees the pay, the fee and the rules before accepting." |
| 1:31 | Proof camera, submit | "Live photo, one-time code and several GPS readings. The photo's fingerprint is signed on Solana." |
| 1:48 | Countdown and Get paid | "If the poster goes silent, the worker collects without them. A dispute keeps the money locked until a reviewer decides." |
| 1:56 | Poster phone: proof, approve | "The token is checked again, then the payment is sent." |
| 2:08 | Worker phone: Paid | "The worker receives $14.70 in the community's token." |
| 2:14 | End card | "Real work, paid in your community's token. Powered by CoinGecko API." |

## Keep it accurate

- The test token on devnet is a stand-in that uses BONK's live mainnet price.
- The program refuses fake Seeker Genesis Tokens, and the backend finds real ones on mainnet. Do not say this was tested on a Seeker device.
- The narration is an AI clone of a team member's own voice, made with Fish Audio from their recording.
- Disputes are decided by the project's own reviewer. Do not call this decentralized.
