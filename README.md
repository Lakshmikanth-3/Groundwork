<p align="center">
  <img src="app/public/favicon.svg" alt="Groundwork logo" width="110">
</p>

<h1 align="center">Groundwork</h1>

<p align="center"><b>Real work. Paid in your community's token.</b></p>

<p align="center">
  Solana Mobile (Seeker) &nbsp;·&nbsp; Anchor escrow on devnet &nbsp;·&nbsp; Powered by <a href="https://www.coingecko.com/en/api/">CoinGecko API</a>
</p>

<p align="center">
  <img src="docs/screenshots/landing.png" width="860" alt="Groundwork landing page: the logo in 3D over a map with job pins and token coins">
</p>

<p align="center">
  <img src="docs/screenshots/home.png" width="250" alt="Home screen with the four steps of a job">
  <img src="docs/screenshots/token-gate.png" width="250" alt="USDC blocked by the token check">
  <img src="docs/screenshots/post.png" width="250" alt="Review step: a $15 job pays the worker $14.70 and the platform $0.30">
</p>

<p align="center"><a href="https://youtu.be/UGRrFrb1iWA"><b>Watch the demo video</b></a> &nbsp;·&nbsp; <a href="https://github.com/Lakshmikanth-3/Groundwork/releases/latest/download/groundwork.apk"><b>Download the APK</b></a></p>

<p align="center"><sub>App screens from the release APK on an Android emulator.</sub></p>

---

## Contents

- [The idea](#the-idea)
- [The problem](#the-problem)
- [How it works](#how-it-works)
- [Sequence diagram](#sequence-diagram)
- [App flow](#app-flow)
- [How to use the app](#how-to-use-the-app)
- [The token gate](#the-token-gate)
- [Money flow](#money-flow)
- [CoinGecko API](#how-coingecko-api-is-used)
- [Solana Mobile](#how-solana-mobile-is-used)
- [Solana program](#how-solana-is-used)
- [What is in the repository](#what-is-in-the-repository)
- [Proof on Solana](#proof-on-solana)
- [Status](#status)
- [Run it yourself](#run-it-yourself)
- [Trust model and limits](#trust-model-and-limits)

## The idea

Groundwork turns a community token into paid real-world work.

A community posts a job on a map: hang posters, staff a meetup table, clean a park, photograph a venue. The pay is set in **dollars** and locked on Solana in the **community's own token**. Someone nearby does the job, proves it with a photo taken inside the app, and is paid tokens worth that dollar amount at the live price, less a 2% platform fee.

Before a token can pay for anything, it has to pass a safety check built on CoinGecko onchain data. A worker should never be paid in a token that cannot be sold.

```
      ┌──────────────┐        $15 job         ┌──────────────┐
      │   COMMUNITY  │ ─────────────────────▶ │    WORKER    │
      │  has tokens, │                        │  has a phone │
      │  needs help  │ ◀───────────────────── │  and is near │
      └──────┬───────┘      photo proof       └──────▲───────┘
             │                                       │
             │ deposit                  tokens worth │ $14.70
             ▼                                       │
      ┌──────────────────────────────────────────────┴───────┐
      │                   SOLANA ESCROW                       │
      │     only accepts tokens that pass the safety gate     │
      └───────────────────────────────────────────────────────┘
```

### One job, start to finish

A meetup organiser in Chennai holds a community token. They need 10 posters up before Saturday.

1. They check the token. It passes all seven checks.
2. They post "Put up a poster near the café", $3 each, 10 workers, with a pin and a 200 m radius. Tokens worth $30 plus a safety buffer go into escrow.
3. A student nearby sees the pin, accepts, walks over, puts the poster up and photographs it in the app. A one-time code and their location go with the photo.
4. The organiser sees the photo and approves. The student receives $2.94 of the token at that minute's price, and the 2% platform fee ($0.06) goes to the company, in the same transaction.
5. Slots nobody took are refunded after the deadline.

### Who it is for

| You are | You get |
|---|---|
| A token community | Real tasks done on the ground, paid from your own treasury |
| A worker with an Android phone | Paid work nearby, in a token that has passed a sell-ability check |
| A token holder | A use for the token beyond trading |

```
   treasury tokens ──▶ real jobs ──▶ workers hold the token ──▶ more people
        ▲                                                       know the
        └───────────── stronger community ◀─────────────────────  project
```

## The problem

**For the worker.** You cleaned the beach for two hours and sent the photo. The client stopped replying. No pay, no contract, no one to complain to. Or the client did pay, in a token you could not sell.

**For the community.** You have thousands of holders, a full treasury and an event on Saturday, and nobody to put up one poster. Paying a stranger first feels like throwing the money away. Asking them to work first sounds like a scam. So nothing happens, and the token is only ever traded.

Both sides are stuck on the same question: who trusts whom first?

| The pain | What Groundwork does |
|---|---|
| "I did the work and they vanished" | The pay is locked before work starts. If the poster goes silent, the worker collects without them |
| "They said my work was bad, just to avoid paying" | A dispute cannot return the money by itself. A reviewer checks the proof |
| "I got paid in a token nobody buys" | A token must pass CoinGecko checks to post a job, and again at payout |
| "The token fell before I was paid" | Pay is set in dollars and converted at the live price |
| "I paid, and nobody went there" | Live photo, one-time code and repeated GPS readings before any payout |

| | Groundwork | Echo Protocol | Pump.fun GO |
|---|---|---|---|
| Pays for | Doing a job | Visiting a location | Bounties |
| Paid in | The community's own token | Rewards | SOL |
| Who approves | The poster, a timeout if they stay silent, or a reviewer if they dispute | — | Pump.fun's team |
| Checks the paying token | Yes, before posting and again at payout | No | No |
| Dollar-priced | Yes, with surplus returned to the poster | — | — |

## How it works

```
  1. CHECK          2. POST            3. DO               4. PAY
 ┌─────────┐      ┌─────────┐       ┌─────────┐        ┌─────────┐
 │  token  │      │  $ pay  │       │ accept  │        │ approve │
 │  safe?  │ ───▶ │  + pin  │ ────▶ │ + photo │ ─────▶ │ + price │
 │         │      │ + lock  │       │ + sign  │        │ + send  │
 └─────────┘      └─────────┘       └─────────┘        └─────────┘
  CoinGecko        escrow on         GPS, code,         live price,
  data             Solana            photo hash         signed note
```

```
 ┌────────────────────────────────────────────────────────────────────┐
 │                       ANDROID APP (Expo)                           │
 │   Mobile Wallet Adapter  ·  camera  ·  GPS  ·  MapLibre map        │
 └───────────────┬──────────────────────────────────┬─────────────────┘
                 │ HTTPS                            │ signed transactions
                 ▼                                  ▼
 ┌───────────────────────────────┐    ┌───────────────────────────────┐
 │           BACKEND             │    │     SOLANA DEVNET PROGRAM     │
 │  holds the CoinGecko key      │    │  jobs, claims, escrow vaults  │
 │  runs the token gate          │    │  checks the signed price note │
 │  signs price notes            │    │  pays the worker              │
 │  stores titles, pins, photos  │    │  returns the surplus          │
 └───────────────┬───────────────┘    └───────────────────────────────┘
                 ▼
          ┌─────────────┐
          │ CoinGecko   │
          │ onchain API │
          └─────────────┘
```

## Sequence diagram

```mermaid
sequenceDiagram
    actor P as Poster
    participant A as App
    participant B as Backend
    participant C as CoinGecko
    participant S as Solana program
    actor W as Worker

    P->>A: Choose token, pay, place
    A->>B: Check token and quote
    B->>C: Token info, pools, price, candles
    C-->>B: Onchain data
    B-->>A: Pass or fail, cost preview
    P->>S: create_job (deposit to escrow)

    W->>S: accept_slot
    W->>A: Take photo in the app
    A->>B: Photo, code, location
    B-->>A: Proof accepted, photo hash
    W->>S: submit_claim (photo hash)

    P->>A: Review proof
    A->>B: Request price note
    B->>C: Re-check token, live price
    B-->>A: Signed price note
    P->>S: approve + price note + settle
    S-->>W: Tokens worth the dollar price
    S-->>P: Surplus
```

## App flow

```
 ┌──────────┬──────────┬──────────┬──────────┬──────────┐
 │   Home   │   Work   │   Post   │ My jobs  │  Check   │   bottom tabs
 └────┬─────┴────┬─────┴────┬─────┴────┬─────┴────┬─────┘
      │          │          │          │          │
  wallet      map of     4 steps    your jobs   any token:
  earnings    open jobs     │       and totals  pass / fail
  history        │          │          │
      │          ▼          ▼          ▼
      └──────▶ ┌──────────────────────────┐
               │        Job screen        │
               └──────┬───────────┬───────┘
                      │ worker    │ poster
                      ▼           ▼
                 proof camera   review, pay, dispute, refund
```

### Posting a job

```
  Token            Job               Place             Review
 ┌───────────┐    ┌───────────┐     ┌───────────┐     ┌───────────────┐
 │ mint addr │    │ title     │     │ map pin   │     │ $15 = N tokens│
 │ 7 checks  │ ─▶ │ details   │ ──▶ │ radius    │ ──▶ │ sellable for  │
 │ pass?     │    │ pay, slots│     │           │     │ buffer, cap   │
 └───────────┘    │ deadline  │     └───────────┘     │ Sign and post │
                  └───────────┘                       └───────────────┘
```

### Doing a job

```
  Work tab          Job screen         Camera                Done
 ┌───────────┐     ┌───────────┐      ┌────────────────┐    ┌──────────┐
 │  ● $15    │     │ $15 BONK  │      │  CODE  481 207 │    │  + 8.3M  │
 │     ● $8  │ ──▶ │ Accept    │ ───▶ │  [ viewfinder ]│ ─▶ │  tokens  │
 │  ◉ you    │     │ Take photo│      │  Submit proof  │    │  = $15   │
 └───────────┘     └───────────┘      └────────────────┘    └──────────┘
```

### Life of a claim

```
             accept_slot          submit_claim
 (open slot) ───────────▶ ACCEPTED ───────────▶ SUBMITTED
                                                 │     │
                    poster approves, or stays ───┘     └─── poster disputes
                    silent past the window                        │
                            │                                     ▼
                            │   reviewer sides with worker,  UNDER REVIEW
                            ▼   or gives no ruling in time   (tokens locked)
                         APPROVED ◀───────────────────────────────┤
                            │ settle                              │ reviewer sides
                            ▼                                     ▼ with poster
                          PAID                                 REJECTED ──▶ refund
```

### How Groundwork earns

The program takes a **2% platform fee** from each payout, in the same transaction. Nobody pays anything when a job is cancelled or refunded.

| A $15 job | |
|---|---|
| Worker receives | $14.70 |
| Company receives | $0.30 |

The fee goes to the company wallet stored in the program's config, so a caller cannot send it elsewhere. The app shows the split before a worker accepts and before a poster signs.

### If the poster does not pay

| The poster… | What happens | Devnet wait | Planned wait |
|---|---|---|---|
| says nothing | The worker taps **Get paid** and collects without the poster | 20 seconds | 24 hours |
| disputes good work | The tokens stay locked. The poster cannot refund them, and a reviewer compares the photo, its on-chain hash, the place and the time with the job | — | — |
| disputes, and the reviewer never rules | The worker taps **Get paid** | 140 seconds | 7 days |

So a dispute alone never returns the money. Only a ruling for the poster does.

**Who reviews:** a member of the Groundwork company, using [review-dispute.mjs](backend/scripts/review-dispute.mjs), as on freelance sites. Every ruling is a public Solana transaction, so anyone can check how the company decides. This is not decentralized arbitration.

**Next steps, not built:**

1. A small deposit to open a dispute, which goes to the worker if the poster loses. Optimistic oracles such as [UMA](https://docs.uma.xyz/developers/setting-custom-bond-and-liveness-parameters) use bonds in this way.
2. Independent reviewers chosen at random and paid from dispute fees, as in [Kleros escrow](https://docs.kleros.io/products/escrow/kleros-escrow-specifications).
3. A watermarked preview until payment, and each poster's lost disputes shown on their jobs.

## How to use the app

### Before you start

1. An Android phone or emulator.
2. A wallet that supports Mobile Wallet Adapter, set to **devnet**. For testing, Solana Mobile's Fake Wallet works.
3. Groundwork installed: [download the APK](https://github.com/Lakshmikanth-3/Groundwork/releases/latest/download/groundwork.apk). It already points at the hosted backend.
4. To try both sides, use two wallets on two devices. A poster cannot accept their own job.

**Testing with Fake Wallet or an emulator**

- Each transaction takes two taps in Fake Wallet: **Authorize**, then **Send transaction to cluster**. Finish within about a minute, or the transaction expires and the app shows "transactions not submitted". Tap the button again to retry.
- If **Work** says "Could not find your location" on an emulator, set a location in the emulator's controls, then tap **Try again**. Until then, Work lists every open job.
- The first request after a quiet period can take about 30 seconds while the hosted backend wakes up.

### First run

1. Open the app and tap **Connect wallet** on Home. Approve in your wallet.
2. Tap **Get test tokens**. You receive devnet SOL for fees and a test community token, once per wallet.

### As a poster

1. Open **Post**.
2. **Token:** paste a mint address, or tap **Use the devnet test token**. Wait for the safety check.
3. **Job:** enter a title, what the photo should show, pay per worker, number of workers and a deadline.
4. **Place:** long-press the map to set the pin, then set the radius.
5. **Review:** check the token amount, what it is sellable for, the buffer and the safe payout limit.
6. Tap **Sign and post**. Your wallet signs the escrow deposit.

### As a worker

1. Open **Work** and allow location. Pins show open jobs and their pay.
2. Tap a job, read it, and check the token's safety card.
3. Tap **Accept job** to lock a slot.
4. Go to the place and tap **Take proof photo**. A one-time code appears on the camera screen.
5. Tap **Take photo**, then **Submit proof and sign claim**.
6. Watch **Home** for the status: To do, In review, Approved, Paid.
7. If the poster does not answer in time, open the job and tap **Get paid**.

### Reviewing and paying

1. Open **My jobs** and tap a job marked **To review**.
2. Look at the photo, distance to the pin, time and any warnings.
3. Tap **Approve and pay at live price**, or **Dispute**. A dispute locks the tokens until a reviewer decides.
4. If the token fails the check at this point, the app shows **Payout paused** with the reasons.
5. After the deadline, tap **Refund unclaimed** to take back unused tokens.

### Checking any token

Open **Check**, paste a mint or tap BONK, WIF, JUP or USDC. USDC is blocked because its issuer can still mint and freeze.

### What each side sees

```
  POSTER                              WORKER
  ──────                              ──────
  Check token ......... pass?         Work map ............ pins near me
  Job, pay, place                     Job screen .......... pay + token safety
  Sign deposit  ──────────────────▶   Accept (sign)
                                      Camera + code + GPS
  Review photo  ◀──────────────────   Submit (sign)
  Approve and pay ────────────────▶   Tokens arrive
  Refund leftovers                    Earnings on Home
```

## The token gate

```
   mint address
        │
        ▼
 ┌──────────────────────────────────────────┐
 │ [ ] not flagged as a honeypot            │
 │ [ ] mint authority revoked               │
 │ [ ] freeze authority revoked             │     all pass ──▶  CAN FUND JOBS
 │ [ ] pool liquidity  >= $20,000           │ ─┤
 │ [ ] top 10 holders  <= 70%               │     any fail ──▶  BLOCKED
 │ [ ] developer holds <= 25%               │
 │ [ ] GeckoTerminal score >= 40            │
 └──────────────────────────────────────────┘
```

Unknown data counts as a fail. The one exception is the honeypot flag: CoinGecko reports `unknown` for Solana tokens, so only a positive flag fails, and the freeze-authority check covers the usual way a Solana token is made unsellable.

The token is checked again before every payout.

## Money flow

```
 POSTING                                  PAYING (price fell 4%)

 poster wallet                            escrow vault: 1,620 tokens
      │  1,620 tokens                          │
      │  ($15 + 8% buffer                      ├──▶ worker   1,531.25 tokens  = $14.70
      ▼   at $0.01)                            ├──▶ company     31.25 tokens  = $0.30 (2% fee)
 escrow vault                                  └──▶ poster      57.50 tokens  surplus
```

If the price falls so far that $15 needs more than the escrowed slot, the program refuses the payout (`PayoutAboveCap`).

## How CoinGecko API is used

All calls go through the backend ([backend/src/coingecko.js](backend/src/coingecko.js)), which holds the key. Responses are cached for 60 seconds. Screens showing this data carry a **"Powered by [CoinGecko API](https://www.coingecko.com/en/api/)"** link.

| Use | Endpoint | Code |
|---|---|---|
| Health gate: `gt_score`, authorities, honeypot, holders, developer share | `GET /onchain/networks/solana/tokens/{address}/info` | [`evaluateHealth`](backend/src/analysis.js) |
| Liquidity, "sellable for", ~2% price-impact payout cap | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | [`topPools`, `sellValueUsd`, `maxPayoutUsd`](backend/src/analysis.js) |
| Volatility buffer (about 2σ of the 24h move, 3–30%) | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` | [`volatilityBuffer`](backend/src/analysis.js) |
| Live price for quotes and settlement | `GET /onchain/simple/networks/solana/token_price/{address}` | [server.js](backend/src/server.js) |
| Treasury concentration warning | `GET /onchain/networks/solana/tokens/{address}/top_holders` | [`concentrationWarning`](backend/src/analysis.js) |

## How Solana Mobile is used

- Built from the official template (`npx solana-mobile@latest create`, `expo-kit-anchor`).
- **Mobile Wallet Adapter** signs connect, deposit, accept, claim and approve-and-pay ([use-send-instructions.ts](app/src/lib/use-send-instructions.ts)).
- **One signature to approve and pay:** `[approve, Ed25519 price note, settle]`.
- **In-app camera only**, no gallery.
- **GPS burst:** up to five live readings with each photo. Fake-location apps are refused, and the readings must be accurate, agree with each other and match the pin ([gps.js](backend/src/gps.js)).
- **Seeker ID:** the backend looks on mainnet for a genuine Seeker Genesis Token with Solana Mobile's own [`@solana-mobile/skr-genesis-token`](https://www.npmjs.com/package/@solana-mobile/skr-genesis-token). Home and the poster's review show the result, and one Seeker cannot do the same job twice from another wallet ([seeker.js](backend/src/seeker.js)).
- **Native map** with MapLibre and OpenFreeMap vector tiles (OpenStreetMap data, no API key): streets, places, zoom, 3D view, my location, and directions to the job.
- **Earnings and history** read from the program's claim accounts.
- **Nearby-job alerts** while the app is open.

Not built yet: SKR tips, home-screen widget, background push, dApp Store listing.

## How Solana is used

Program **`HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ`** on devnet: [explorer](https://explorer.solana.com/address/HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ?cluster=devnet). Source: [app/anchor/programs/groundwork](app/anchor/programs/groundwork/src).

| Instruction | What it does |
|---|---|
| `initialize_config` / `update_config` | Price-signer key, price-note age limit, dispute window |
| `create_job` | Creates the job and its escrow vault; deposits `tokens_per_slot × slots` |
| `accept_slot` | Locks a slot. One claim per `(job, identity)` |
| `submit_claim` | Records the photo's SHA-256 and time |
| `approve` / `dispute` | Poster review. A dispute keeps the tokens reserved |
| `resolve_dispute` | The reviewer (config admin) rules for the worker or the poster |
| `release_after_timeout` | Releases an unanswered claim after the window, or a disputed one the reviewer never ruled on |
| `settle` | Verifies the signed price note, pays the worker, takes the 2% platform fee, returns the surplus |
| `refund_unclaimed` | After the deadline, returns tokens not tied to an open or disputed claim |

SPL Token and Token-2022 are both supported.

**Tests** ([groundwork.test.ts](app/anchor/tests/groundwork.test.ts)) run against devnet and cover the re-priced payout, the platform fee, the cap, a wrong or stale price note, approval order, double claims, fake Seeker tokens, disputes and rulings, timeouts and refunds.

The program accepts a Seeker Genesis Token only when Solana Mobile minted it. The tests cover refusing fakes; accepting a real one is untested, because only Solana Mobile can mint them.

Devnet settings: dispute window 20 seconds (24 hours intended in production), reviewer window 7 times that, price notes valid for 60 seconds.

## What is in the repository

```
Groundwork/
├── app/                    Expo / React Native Android app
│   ├── src/app/            screens: Home, Work, Post, My jobs, Check, Job, Camera
│   ├── src/lib/            chain reads, signing, backend calls, location
│   └── anchor/             Solana program (Rust) and its tests
├── backend/                Express: CoinGecko proxy, token gate, price signer, faucet
├── landing/                website with the 3D hero, and the browser preview server
├── docs/screenshots/       images used in this file
└── render.yaml             backend hosting setup
```

## Proof on Solana

Every link opens Solana Explorer on **devnet**. The transactions were made with the Android app on emulators, except the ruling, which the reviewer signs with a script. Tokens are test tokens with no real value.

### Contract and accounts

| What | Address |
|---|---|
| Escrow program | [`HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ`](https://explorer.solana.com/address/HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ?cluster=devnet) |
| Program config (fee wallet, price signer, dispute window) | [`HhHp…FhNS`](https://explorer.solana.com/address/HhHpJzmeALrSvqf49jhPf7fcEetxdHECV8JoavjrFhNS?cluster=devnet) |
| Company wallet: receives the 2% fee and reviews disputes | [`8voZ…ZEhv`](https://explorer.solana.com/address/8voZwqnd9z2ELAD86Ma4sao4H4aCA3wx99RZMF2dZEhv?cluster=devnet) |
| Test token mint | [`EnrJ…FNGY`](https://explorer.solana.com/address/EnrJP4CAaz5xsp8jW86EaLrcGmAqmxMovZ4u1kpnFNGY?cluster=devnet) |
| Latest program upgrade | [`4w9Enu7S…`](https://explorer.solana.com/tx/4w9Enu7SJTu18dqfGqo5NXQa5FVobgcUZqWD1oK8wFaEbzDfE8YNLJNz3pniYRKMBrF4eCpwvqxyQ5aTBJCtxvCg?cluster=devnet) |

### A $15 job, approved by the poster

Job account: [`5ryw…7UNQ`](https://explorer.solana.com/address/5rywsvUySAZY7eG8ZMVKPUstKFVmZTA1Rtz6qY8q7UNQ?cluster=devnet)

| Step | Who signs | Program instruction | Transaction |
|---|---|---|---|
| 1. Post and lock the tokens | Poster | `CreateJob` | [`4EZVCZpY…`](https://explorer.solana.com/tx/4EZVCZpYqSCwfno9o3gEehteQY74N3CakXoNKmrpH8HuLtMmA1BdcWSBm1X6ktxW21ukF8LagjwxvhCxWfATzCZE?cluster=devnet) |
| 2. Accept | Worker | `AcceptSlot` | [`2FLbsjSf…`](https://explorer.solana.com/tx/2FLbsjSfY7yUJyAVpqWxcaXsWCfMZuHSQkSUn7TX95YzpNAZ3hpJeQF41LhKofoAxKm8HFoeGVgNs5oYY7dSa75P?cluster=devnet) |
| 3. Submit the photo hash | Worker | `SubmitClaim` | [`39WPWeeU…`](https://explorer.solana.com/tx/39WPWeeUbwGX3qCdy4JcY3QvCCtBzqL3cABhV6S5u3cDDG13Hn4oYUq9AorGy9xnE2ncBfvVzjmPqG79Se1hmr9v?cluster=devnet) |
| 4. Approve and pay | Poster | `Approve`, `Settle` | [`3T3e4yzi…`](https://explorer.solana.com/tx/3T3e4yziRn8SY21uRM9wab4fBW8BYvncP6zGFcdM8C7nBoNS8qVs3cEzkYBKwdMdshVAHdCtcRAN5ATnTcc6vFya?cluster=devnet) |

Where the 8,819,480 escrowed tokens went in step 4:

| Receiver | Tokens | Value |
|---|---|---|
| Worker | 8,146,373 | $14.70 |
| Company (2%) | 166,253 | $0.30 |
| Poster (unused buffer) | 506,855 | returned |

### The poster goes silent

| Case | Program instructions | Transaction |
|---|---|---|
| $20 job: the worker collects alone, $19.60 to the worker and $0.40 to the company | `ReleaseAfterTimeout`, `Settle` | [`sARXSXj6…`](https://explorer.solana.com/tx/sARXSXj6Nvt9ZSRsCd1sbQ3MpuC7YJx1is5d1zDPXqwecVbjusGN7wUrAos79aPW22Dn51afXXxck1sGXVUugw7?cluster=devnet) |

### The poster disputes good work

Job account: [`CtDD…w5Bj`](https://explorer.solana.com/address/CtDDQ5wEByCDKyH1ZpNS65sWowgo5Yub3zSDoms5w5Bj?cluster=devnet). This ran before the 2% fee was added, so the worker received the full $15.

| Step | Who signs | Program instruction | Transaction |
|---|---|---|---|
| 1. Post | Poster | `CreateJob` | [`59XuaaZ6…`](https://explorer.solana.com/tx/59XuaaZ615YCoxFDnFcvt9xrkwgfNiyaBSUBkHvXPX4eb2jiHFpJBXD2HyHnvxjCXnQL1HYsBteqRzEjkCscGd5A?cluster=devnet) |
| 2. Submit proof | Worker | `SubmitClaim` | [`5DhnP6V7…`](https://explorer.solana.com/tx/5DhnP6V7Pshr7wSixYv6FtTKVc3hagjZj8w8PpcaWH8VR5fcwPq3iF6WZdqRLf8Mr4LR6vcc6CUZx94PU4MuxAd1?cluster=devnet) |
| 3. Dispute: the tokens stay locked | Poster | `Dispute` | [`3rdzLEa4…`](https://explorer.solana.com/tx/3rdzLEa4KNmcMqepuAA7ke1XJD7ogyZHeCSP9xoEQzabgP9nCSYhhAzRAxZWRnnbLKNEKCpa55KBYvKA4ZZTutab?cluster=devnet) |
| 4. Rule for the worker | Reviewer | `ResolveDispute` | [`kbi7z8kL…`](https://explorer.solana.com/tx/kbi7z8kL486grgUdr1um9RF6MyHh6wjvUupYWdyPHmYRtRfGXHMSfVEV8KcgoN87KQeBEj4a456TDBnA2zDv1MW?cluster=devnet) |
| 5. Get paid | Worker | `Settle` | [`hziaPLS8…`](https://explorer.solana.com/tx/hziaPLS8Mgxg5oGMWEzrwECTrHvB9sobtoZcaPd7svq34mxgaiKGAwC7jHfhed9sM4beNyGVhTcAE4oWaLuBfdU?cluster=devnet) |

### Refund after the deadline

The poster took back 8,911,186 unused tokens with `RefundUnclaimed`: [`39HAiaiE…`](https://explorer.solana.com/tx/39HAiaiEVM69B3ZN7Lzt34z23cWDmkXeXHLCWLgFuFhmz2dvoXFEMx6HbGczmH2z3RXfe2NjKZX52AdJSskvLVqH?cluster=devnet)

### Check the APK

The [release APK](https://github.com/Lakshmikanth-3/Groundwork/releases/latest/download/groundwork.apk) is version 1.0.7, 64,209,523 bytes. SHA-256:

```
55cbe6718d85972c5cfa4ac4fdece6208d479a083f5c5eb6b02aeec16919d281
```

## Status

| Part | State |
|---|---|
| Token gate and live quotes | Working against CoinGecko; backend unit tests pass |
| Program on devnet | Deployed; all 17 tests pass against it |
| App screens | Run on an Android emulator and in the browser preview |
| Wallet signing, posting, photo proof, payout, dispute, refund | Completed end to end on devnet with the release APK, two Android emulators and Fake Wallet. Transactions are in [Proof on Solana](#proof-on-solana). A proof taken 2.7 km from the pin was refused. Not yet tested on a physical phone or Seeker |
| Hosted backend | Live on Render (free tier, sleeps when idle, so the first request can take about 30 seconds): https://groundwork-backend-urpm.onrender.com |
| Release APK | [Download groundwork.apk](https://github.com/Lakshmikanth-3/Groundwork/releases/latest/download/groundwork.apk). Built with EAS and installed on an Android emulator; the Check tab returns live CoinGecko data through the hosted backend |
| Jobs on the map | 60 demo jobs, titled "Demo: …" in the app, each a different task with its own funded escrow on devnet, in Chennai and other cities worldwide. They were posted by the project's devnet wallet, not by real communities, and nobody is watching to approve proofs on them. After 20 seconds on devnet, **Get paid** lets the worker collect anyway. To see an approval, post your own job and approve it from a second wallet |
| Demo video | [Watch on YouTube](https://youtu.be/UGRrFrb1iWA) (2:15). Recorded on Android emulators with Fake Wallet on devnet. The narration is an AI clone of a team member's own voice |

## Run it yourself

Requirements: Node 20+, Android SDK, JDK 17. For the program: Rust, Solana CLI, Anchor 1.x.

```bash
# Backend
cd backend
cp .env.example .env      # CoinGecko key, price signer, faucet, demo mint
npm install
npm test
node --env-file=.env src/server.js      # http://localhost:8787

# App (Expo development build; Expo Go cannot run the native modules)
cd app
npm install
npx expo run:android      # build and install once
npx expo start --dev-client

# Release APK (set expo.extra.backendUrl in app.json to an HTTPS backend first)
npx expo prebuild -p android
cd android && ./gradlew assembleRelease

# Program
cd app/anchor
anchor build
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com npx vitest run --testTimeout=120000 --hookTimeout=180000 tests/groundwork.test.ts
```

In a development build, a phone on the same Wi-Fi reaches the backend on your computer automatically.

On Windows, keep the Android SDK and project on paths without spaces, and keep paths short.

[backend/.env.example](backend/.env.example) lists every setting. `MINT_MAP` prices a devnet test mint from a mainnet token, because CoinGecko indexes mainnet while the escrow runs on devnet.

## Landing page and browser preview

The website has a three.js scene built from the logo: job pins on a map, community tokens circling it and a blocked token kept outside. It loads three.js and fonts from a CDN, so it needs a network connection.

```bash
cd app
npm install
GW_WEB=1 EXPO_NO_WEB_SETUP=1 npx expo export -p web --output-dir ../landing/app-web
cd ..
node landing/server.js      # http://localhost:3000 and http://localhost:3000/app
```

The preview runs the app screens in a browser for looking around and checking tokens. Start the backend first. Wallets, signing and the proof camera need the Android app.

## Trust model and limits

- **GPS is harder to fake, not impossible.** The server refuses mock locations, vague, stale or jumping readings, readings outside the radius, and impossible travel since the worker's last proof. A rooted phone can still lie, so the photo, one-time code (15 minutes), on-chain photo hash and the poster's own review matter too.
- **Disputes rely on one reviewer**, a company team member holding the admin key. See [If the poster does not pay](#if-the-poster-does-not-pay).
- **If the token falls more than the buffer before payout**, `settle` refuses until the price recovers, because it never pays less than the promised dollars.
- **The price note is signed by the backend.** The program trusts that one key and checks freshness and job binding. It cannot verify the price itself.
- **Devnet tokens are priced from mainnet tokens**, so the checks and prices are real while the escrowed token is a stand-in. The app names it "Test token (uses Bonk data)", with the symbol TEST. The safety card for the test token describes BONK: our faucet can still mint the test token itself.
- **Seeker identity is checked by the backend**, because Seeker tokens exist only on mainnet and the escrow is on devnet. The lookup was verified against a real mainnet holder, but the app has not been used on a Seeker. The record of which Seeker did which job is in the backend's storage. Without a Seeker, each wallet is its own identity.
- **Real money:** devnet only. The program has had no security audit, so it should not hold mainnet funds yet.
- **Payout cap** on-chain is the escrowed slot. The 2% price-impact limit is applied when the job is priced.
- **Backend storage** is a JSON file and a photo folder. A host with a temporary disk, such as the free Render plan used here, resets it on redeploy or after it sleeps, so titles, pins and photos of newly posted jobs can disappear. On-chain data stays, and the 60 demo jobs reload from [backend/seed/jobs.json](backend/seed/jobs.json).

## Release

**[Download the latest Android APK (64 MB)](https://github.com/Lakshmikanth-3/Groundwork/releases/latest/download/groundwork.apk)** or see the [release page](https://github.com/Lakshmikanth-3/Groundwork/releases/latest).

The release APK is built with EAS (`eas build --platform android --profile preview`, see [app/eas.json](app/eas.json)) and points at the hosted backend above. [Watch the demo video](https://youtu.be/UGRrFrb1iWA).

## Built from 1 Dec 2026

The history starts with the unmodified official template, then small steps.

## Team

- Lakshmikanth-3
- SamuelDharshi
