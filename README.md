<img src="app/public/logo.png" alt="Groundwork logo" width="72">

# Groundwork

**Groundwork turns any community token into paid real-world work.** Communities drop dollar-priced jobs on a map: hang posters, staff a meetup table, clean a park. Workers prove the work with a location-tagged photo taken in the app, and get paid from a Solana escrow in the community's own token at the live price. Before a token can fund any job, CoinGecko onchain data has to show it is real: no honeypot, safe mint and freeze authority, sellable liquidity and acceptable holder concentration. *Data by CoinGecko API.*

Built for the Long Tail hackathon (CoinGecko API × Superteam × Solana Mobile), **Seeker Mobile Apps** track.

> **Status:** the program is deployed on devnet and its tests pass there. The Android app and the backend are complete in code. The APK release and demo video are not published yet; links will be added here when they are.

## Screenshots

| Home | Token gate | Cost preview |
|---|---|---|
| <img src="docs/screenshots/home.png" width="240" alt="Home screen"> | <img src="docs/screenshots/token-gate.png" width="240" alt="USDC blocked by the token gate"> | <img src="docs/screenshots/cost-preview.png" width="240" alt="Cost preview with live price"> |

## APK and demo

- APK: *not released yet* (GitHub Releases)
- Demo video: *not recorded yet*

## Try it in 60 seconds (once the APK is released)

1. Install a Mobile Wallet Adapter wallet on Android. For testing, use the Solana Mobile **Fake Wallet** (mock MWA wallet) on an emulator or device.
2. Install the Groundwork APK and open it.
3. Tap **Connect wallet** and approve in the wallet.
4. Tap **Get test tokens**: the backend sends 0.05 devnet SOL and 100,000 demo community tokens (once per wallet).
5. Open the **Post** tab: tap **Use the devnet test token**, then go through Token, Job, Place and Review and sign the deposit.
6. With a second wallet (or device): open the **Work** tab → open the job → **Accept** → **Take proof photo** → **Submit proof and sign claim**.
7. Back as the poster: **My jobs** → the job → **Approve and pay at live price**. The worker sees the tokens arrive, worth the dollar price at that moment.

## Groundwork vs Echo Protocol vs Pump.fun GO

| | Groundwork | Echo Protocol | Pump.fun GO |
|---|---|---|---|
| Pays for | Doing a job | Visiting a location | Bounties |
| Paid in | The community's own token | Rewards | SOL |
| Who approves | The poster, or a timeout with no dispute | — | Pump.fun's team |
| Checks the paying token | Yes, with CoinGecko onchain data, before posting and again at payout | No | No |
| Dollar-priced | Yes: re-priced at payout, surplus returns to the poster | — | — |

## How CoinGecko API is used

All calls go through our backend ([backend/src/coingecko.js](backend/src/coingecko.js)), which holds the key. Responses are cached for 60 seconds. Every screen that shows this data carries **"Data by CoinGecko API"**.

| Use in Groundwork | Endpoint | Code |
|---|---|---|
| Token health gate: `gt_score` and its breakdown, `mint_authority`, `freeze_authority`, `is_honeypot`, holder count and distribution, developer holding % | `GET /onchain/networks/solana/tokens/{address}/info` | [analysis.js `evaluateHealth`](backend/src/analysis.js) |
| Pool liquidity for the gate, "sellable for" value and the ~2% price-impact payout cap | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | [analysis.js `topPools`, `sellValueUsd`, `maxPayoutUsd`](backend/src/analysis.js) |
| Volatility buffer (≈2σ of the 24h move from hourly candles, clamped to 3–30%) | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` | [analysis.js `volatilityBuffer`](backend/src/analysis.js) |
| Live price for the dollar → token conversion and for the signed settlement price | `GET /onchain/simple/networks/solana/token_price/{address}` | [server.js `/api/token/:mint/quote`, `/api/price-note`](backend/src/server.js) |
| Treasury concentration warning ("your payouts may move the price") | `GET /onchain/networks/solana/tokens/{address}/top_holders` (Analyst plan) | [analysis.js `concentrationWarning`](backend/src/analysis.js) |

Gate rules: every check must pass, and **unknown data counts as a fail**. The checks are: not a honeypot, mint and freeze authority revoked, at least $20,000 pool liquidity, top 10 holders own at most 70%, developer holds at most 25%, and a GeckoTerminal score of at least 40. The token is checked again before every payout. If it has turned into a honeypot, gained a freeze authority or dropped below the score, the backend refuses to sign a price note, and the app shows **"Payout paused"** with the reasons.

## How Solana Mobile is used

- **Built from the official template** `npx solana-mobile@latest create` (`expo-kit-anchor`). The first commit is the unmodified template.
- **Mobile Wallet Adapter** for every signature: connect, escrow deposit (`create_job`), `accept_slot`, `submit_claim`, and approve-and-pay. On Seeker, these signatures come from the Seed Vault through the wallet ([use-send-instructions.ts](app/src/lib/use-send-instructions.ts)).
- **Approve and pay in one signature:** `[approve, Ed25519 price note, settle]` in a single transaction.
- **Camera:** in-app only, no gallery picker; gallery permissions are blocked in `app.json`.
- **GPS:** proof photos are location-tagged, and Android's mock-location flag is reported.
- **Native map:** MapLibre with OpenStreetMap tiles, so no API key is needed.
- **Earnings and history** on Home are read from the program's claim accounts, not from the backend.
- **Nearby-job alerts:** local notifications while the app is open.

Not done yet: Seeker Genesis Token detection in the app (see Trust model), SKR tips, a home-screen widget, background push and dApp Store listing material.

## How Solana is used

Program **`HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ`** on devnet: [explorer](https://explorer.solana.com/address/HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ?cluster=devnet). Source: [app/anchor/programs/groundwork](app/anchor/programs/groundwork/src).

| Instruction | What it does |
|---|---|
| `initialize_config` / `update_config` | Price-signer key, maximum price-note age, dispute window |
| `create_job` | Job PDA (poster, mint, dollar price, tokens per slot, geohash commitment, deadline, slots, proof type) and an escrow vault owned by the PDA; deposits `tokens_per_slot × slots` |
| `accept_slot` | Claim PDA seeded by `(job, identity)` locks a slot. Identity is the worker's Seeker Genesis Token mint when one is passed (the program checks the worker holds it and that Solana Mobile minted it), otherwise the wallet. |
| `submit_claim` | Records the proof photo's SHA-256 and timestamp |
| `approve` / `dispute` | Poster review |
| `release_after_timeout` | Anyone can release an unanswered claim once the dispute window passes |
| `settle` | Reads the backend-signed price note `(job, mint, price, timestamp)` from the Ed25519 precompile instruction just before it. Checks the signer, job, mint and freshness. Pays the worker tokens worth the dollar price at that price, refuses if that needs more than the escrowed slot (the cap), and returns the surplus to the poster. |
| `refund_unclaimed` | After the deadline, returns tokens for slots not tied to an open claim |

SPL Token and Token-2022 mints are both supported (`token_interface`).

**Tests** ([groundwork.test.ts](app/anchor/tests/groundwork.test.ts), run against devnet). Each refusal is checked by its exact program error:
escrow deposit · re-priced payout with surplus returned · payout above cap refused (`PayoutAboveCap`) · wrong price signer refused (`WrongPriceSigner`) · stale price note refused (`StalePriceNote`) · note for another job refused (`PriceNoteMismatch`) · settle before approval refused · second claim by the same identity refused · self-made token posing as an SGT refused · SGT the worker does not hold refused (`InvalidIdentity`) · dispute blocks release, and an unanswered claim releases after the window · refund only after the deadline, keeping open claims reserved.

Devnet config: dispute window **20 seconds** for the demo (24 hours intended in production), price notes valid for 60 seconds.

## Setup

Requirements: Node 20+, Rust, Solana CLI, Anchor 1.x, Android SDK.

```bash
# Backend
cd backend
cp .env.example .env        # fill in COINGECKO_API_KEY, PRICE_SIGNER_SECRET (or _PATH), FAUCET_*, DEMO_MINT, MINT_MAP
npm install
npm test
npm start                   # http://localhost:8787

# Program
cd app/anchor
anchor build
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com npx vitest run --testTimeout=120000 --hookTimeout=180000 tests/groundwork.test.ts

# App
cd app
npm install
# set expo.extra.backendUrl in app.json to your backend URL
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```

`MINT_MAP` maps devnet test mints to the mainnet tokens they are priced from (`devnetMint=mainnetMint`), because CoinGecko indexes mainnet while the escrow runs on devnet. See [backend/.env.example](backend/.env.example). No real values are committed.

## Trust model and limits

- **GPS can be faked.** Proof is layered: an in-app camera photo (no gallery), a one-time code from the server that expires after 15 minutes, distance to the pin, Android's mock-location flag, a timestamp check, and the photo's SHA-256 recorded on-chain in a transaction signed by the worker's wallet. The poster sees all of it and can dispute.
- **The price note is signed by our backend**, from CoinGecko data. The program trusts that one key (stored in its config) and checks freshness and job binding. It cannot verify the price itself.
- **Devnet tokens are priced from mainnet tokens** through `MINT_MAP`, so the health check and prices are real, but the escrowed token is a devnet stand-in.
- **Seeker Genesis Token:** the program allows one claim per SGT mint per job and only accepts mints signed by Solana Mobile's SGT authority. The devnet deployment predates that check until it is upgraded. The app does not yet detect a device's SGT, so today each wallet is its own identity.
- **Payout cap** is enforced on-chain as "no more than the escrowed slot". The ~2% price-impact limit is applied when the job is priced, from CoinGecko pool liquidity.
- **Backend storage** (job titles, pins, photos) is a JSON file plus a photo folder. On a host with an ephemeral disk it resets on redeploy; on-chain state does not.

## Built from 1 Dec 2026

The commit history starts with the unmodified official template, then the work in small steps.

## Team

- Lakshmikanth-3
