# PRD: Groundwork — paid real-world work in a community's own token

**Hackathon:** Long Tail (CoinGecko API × Superteam × Solana Mobile)
**Track:** Seeker Mobile Apps (only this track; one project, one track)
**Submissions close:** 15 Dec 2026, 23:59 UTC (16 Dec, 05:29 IST)
**Claim the free CoinGecko Analyst key by:** 12 Dec 2026, 23:59 UTC (13 Dec, 05:29 IST)
**Results:** 22 Dec 2026

---

## 1. One-line pitch

**Communities post dollar-priced jobs on a map. People nearby do them, prove it with their phone, and get paid from a Solana escrow in the community's own token — but only if CoinGecko data shows that token is safe and sellable.**

Demo line: *"Echo pays you for showing up. Groundwork pays you for doing work, in your community's own token, and only after CoinGecko data shows the token can be sold."*

## 2. Problem

- Thousands of community tokens have treasuries and eager holders, but the token has almost no real use beyond trading.
- Communities still need real-world help: posters, meetup tables, flyers, cleanups, photos of venues, local translation, merch hand-outs.
- Paying people in a small token is risky for the worker: the token may be a scam, frozen, or too thin to sell, so "$15" may really be worth $3.
- Existing options:
  - **Echo Protocol** (Solana Mobile MONOLITH winner): rewards for visiting a location, not for doing work.
  - **Pump.fun GO**: bounties paid in SOL, approved by Pump.fun's own team; no check of the paying token.

## 3. Solution

1. **Gate the token with CoinGecko.** Before a community can post, its token must pass a health check: not a honeypot, safe mint and freeze authority, enough pool liquidity, acceptable holder concentration.
2. **Price jobs in dollars, pay in the token.** "$15" becomes a token amount at the live price, plus a volatility buffer, locked in escrow.
3. **Prove the work on the phone.** In-app camera photo with location and a one-time code, signed by the phone's secure key.
4. **Pay from escrow.** The poster approves (or a time limit passes with no dispute); the worker receives tokens worth the dollar price at that moment.

## 4. Users

- **Community lead / poster:** runs a token community, holds a treasury, wants real-world help.
- **Worker:** a Seeker owner nearby who wants paid tasks.
- **Judge:** installs the APK, connects a wallet, and completes or approves a job without help.

## 5. Track requirements (hard gates — missing one disqualifies)

| # | Requirement | How Groundwork meets it | Proof |
|---|---|---|---|
| R1 | **Native Android app** (Expo/React Native or Kotlin). No web wrappers, PWAs, Bubblewrap or webshell | Expo / React Native app | `app.json` Android-only; no WebView screens |
| R2 | **Start from the official template** (`npx solana-mobile@latest create`) | Scaffold from the Expo MWA template | First commit = unmodified template, dated on/after 1 Dec |
| R3 | **Working wallet flow** via Mobile Wallet Adapter or Seeker Connect; judges install the APK and connect/sign themselves | MWA connect, sign deposit, sign claim, sign approval | Demo video + README steps with Fake Wallet |
| R4 | **CoinGecko API at the core**, attributed wherever shown | Token gate, pay value, dollar→token conversion, volatility buffer, concentration warning | "Data by CoinGecko API" on every data screen; endpoint table |
| R5 | **No API key in the APK**; none committed | All CoinGecko calls through a backend proxy | `.env.example` only; grep of APK finds no key |
| R6 | **Deployed** on devnet or mainnet | Program on devnet | Program ID + explorer links |
| R7 | **Built during the hackathon** (from 1 Dec) | New project | Commit history |
| R8 | **One project, one track** | Seeker only | Submitted once |
| R9 | **Submission:** public repo; installable APK linked in README (GitHub Release); demo ≤3 min showing wallet flow on a Seeker/Android/emulator with Fake Wallet; README with setup, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used", 2–4 screenshots | See §13 | Checklist |
| R10 | **Not eligible:** web apps, broken wallet flow, integrations claimed but not in code, reskinned template, mock-ups, leaked keys, fabricated results | Everything claimed is in code and shown working | Links from README to code and transactions |

**Judging:** usefulness (would someone use it next week?) · CoinGecko data at work · execution · Solana integration via MWA/Seeker Connect · design and 3-minute demo.
**Lens:** "Does it only make sense on a phone, and does the wallet flow work when a judge installs the APK?"
**Bonus:** SKR, Seeker Genesis Token, dApp Store readiness.

## 6. Full feature scope

### 6.1 For communities (posters)
- Connect treasury wallet through MWA.
- **Token health card** (CoinGecko): `gt_score` and breakdown, mint and freeze authority, `is_honeypot`, holder count and distribution, developer holding %, top pools and liquidity, 24h volume.
- **Pass / fail verdict** on whether the token may fund jobs, with each reason in plain words. Unknown data counts as a fail for that check.
- **Treasury concentration warning:** if the treasury, developer or top holders own most of the supply, show "your payouts may move the price".
- **Post a job:** title, description, photo example, dollar price, location pin, radius, deadline, number of slots, proof type (photo / photo + code / two-worker co-sign).
- **Live cost preview:** "$15 = 1,284 tokens incl. 8% volatility buffer · sellable for $14.70".
- **Payout cap:** a job can't pay more than the pool can absorb at about 2% price impact.
- Deposit to escrow (MWA sign).
- Recurring jobs and templates (weekly poster run, monthly cleanup).
- Approve or dispute submissions; refund unclaimed slots after the deadline.
- Dashboard: dollars paid, tokens released, jobs completed, treasury runway in dollars.

### 6.2 For workers
- **Map of jobs** with dollar value, "sellable for" value and a token risk badge on each pin.
- Filters: distance, pay, token, deadline.
- Push alert when a job appears nearby.
- Accept a job (locks a slot for a set time).
- Navigate to the spot.
- **Proof capture:** in-app camera only (no gallery), with GPS, timestamp and a one-time code from the server shown on screen; photo hash signed with the phone's key.
- Submit claim (MWA sign).
- Payout at the current price; any shortfall handled by the buffer.
- One-tap link to swap the payout to USDC.
- History, earnings in dollars, badges, reputation.

### 6.3 Trust and safety
- **One claim per Seeker:** Seeker Genesis Token (SGT) mint recorded in each claim; a mint can't claim the same job twice, even from another wallet.
- Proof level shown on every claim.
- Location checks: Android mock-location flag, location consistency, distance to pin.
- **24-hour dispute window** before escrow releases (shortened in the demo).
- Two-worker co-sign for high-value jobs.
- **Re-check the token at payout:** if it has become a honeypot, freeze authority appears, or `gt_score` collapses, pause payout and alert both sides.
- Report a fake job or fake proof; reputation stake for disputes.

### 6.4 Seeker extras
- SGT check unlocks worker tier and premium posting.
- SKR tips to workers; optional SKR fee discount for posters.
- Home-screen widget: nearby jobs and today's earnings.
- dApp Store release build and listing material.

### 6.5 Program (Anchor, Solana devnet)
- `create_job`: job PDA (poster, mint, dollar price, token amount, geohash commitment, deadline, slots, proof type); escrow token account owned by the PDA.
- `accept_slot`: slot PDA locks a slot for a worker.
- `submit_claim`: claim PDA (worker, SGT mint, photo hash, timestamp).
- `approve` / `dispute` / `release_after_timeout`.
- `settle`: checks a backend-signed price note `(mint, price, timestamp, job)` with the Ed25519 precompile, pays the token amount worth the dollar price, returns surplus to the poster.
- `refund_unclaimed` after deadline.
- `mint_badge` (compressed NFT) on completion.
- `tip` into an SKR tip pool PDA.
- SPL Token and Token-2022 support.
- Tests: double claim by same SGT refused; payout above cap refused; wrong price signer refused; stale price note refused; refund after deadline; dispute blocks release.

### 6.6 Backend
- Proxy holding the CoinGecko key; caching; rate limits per wallet.
- Signs price notes for settlement.
- Issues one-time photo codes.
- Push notifications (Expo Notifications / FCM).
- Stores photos (or hashes plus storage link).

## 7. CoinGecko endpoints (verify each in the docs before building)

| Use | Endpoint |
|---|---|
| Token health (gate) | `GET /onchain/networks/solana/tokens/{address}/info` — `gt_score`, `gt_score_details`, holders, `mint_authority`, `freeze_authority`, `is_honeypot` (true/false/unknown), developer holding % |
| Concentration warning | `GET /onchain/networks/solana/tokens/{address}/top_holders` (Analyst plan, beta, up to 40 holders on Solana) |
| Pools and liquidity ("sellable for", payout cap) | `GET /onchain/networks/solana/tokens/{address}?include=top_pools`, `GET /onchain/networks/solana/pools/{address}` |
| Volatility buffer | `GET /onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` (hour/minute) |
| Price for conversion and settlement | `GET /onchain/simple/networks/solana/token_price/{addresses}` |
| Fiat display | `GET /simple/price` with `vs_currencies` |

Show **"Data by CoinGecko API"** on every screen that shows this data.

## 8. Architecture

```
Android app (Expo / React Native, MWA, camera, GPS, push)
   ├── Backend (CoinGecko proxy, price-note signer, photo codes, push)
   │      └── CoinGecko API
   └── Solana devnet: Groundwork program (jobs, slots, claims, escrow, settle, badges, tips)
```

## 9. Example walkthrough

1. A community lead connects the treasury. The token passes the health check.
2. Posts "Put up 10 posters near this café, $15, by Friday".
3. App shows "$15 = 1,284 tokens incl. 8% buffer · sellable for $14.70 · treasury holds 31% of supply ⚠". Lead signs the deposit.
4. Sam's phone buzzes: a job 400 m away. He accepts, walks there, does the work, takes the in-app photo with the code on screen, and signs.
5. The lead approves. The price moved −4%, so Sam receives 1,337 tokens, worth $15.00. Surplus goes back to the treasury. Sam gets a badge.

## 10. Demo video (3:00 maximum)

| Time | Shot |
|---|---|
| 0:00–0:20 | Hook and the comparison: Echo pays for showing up, Pump.fun GO pays SOL after its team reviews, Groundwork pays in the community's token after a data check |
| 0:20–0:55 | Connect with MWA; a scam-like token is **blocked** live with reasons; a healthy token passes |
| 0:55–1:30 | Post a $15 job; cost preview and concentration warning; sign deposit; show escrow on the explorer |
| 1:30–2:20 | Second phone: push alert, map pin, walk, in-app photo with code, sign claim |
| 2:20–2:45 | **Wow moment:** approve; worker's phone receives the re-priced payout live; price-note check, badge and an SKR tip shown |
| 2:45–3:00 | Summary and APK / dApp Store link |

## 11. README structure

1. Name, pitch, GIF
2. APK (GitHub Release) and demo video
3. Try it in 60 seconds (Fake Wallet steps)
4. Groundwork vs Echo Protocol vs Pump.fun GO (one table)
5. How CoinGecko API is used (endpoint table)
6. How Solana Mobile is used (MWA, Seed Vault signing, SGT, SKR, push, widget, camera, GPS)
7. How Solana is used (program ID, instructions, explorer links)
8. Screenshots (2–4)
9. Setup and `.env.example`
10. Trust model and limits (GPS can be faked; how proof is layered; price note signed by our backend)
11. Built from 1 Dec
12. Team, named accurately

**README opening:**
> **Groundwork turns any community token into paid real-world work.** Communities drop dollar-priced jobs on a map: hang posters, staff a meetup table, clean a park. Workers on Seeker prove the work with a location-tagged photo taken in the app and signed with their phone's key, and get paid from a Solana escrow in the community's own token at the live price. Before a token can fund any job, CoinGecko onchain data has to show it is real: no honeypot, safe mint and freeze authority, sellable liquidity and acceptable holder concentration. *Data by CoinGecko API.*

## 12. Success measures

- A judge installs the APK and completes the poster and worker flow in under three minutes.
- A scam-like token is always refused, with reasons shown.
- No payout exceeds the pool's safe size.
- The same Seeker can't claim the same job twice.
- Real use: at least 2–3 communities and 10+ completed jobs reported honestly in the README.

## 13. Deliverables

- [ ] Public GitHub repo
- [ ] Signed APK in GitHub Releases, linked in README
- [ ] Demo video ≤3 min, public link, wallet flow on a device or emulator with Fake Wallet
- [ ] README per §11
- [ ] `.env.example` with no real values
- [ ] 2–4 screenshots or GIFs
- [ ] "Data by CoinGecko API" on every data screen
- [ ] Program deployed on devnet; ID in README
- [ ] dApp Store listing material in `/dapp-store`
- [ ] Posts on X tagging @solanamobile, @coingecko_api and @superteam

## 14. Final checks before submitting

- [ ] Analyst key claimed by 12 Dec, 23:59 UTC
- [ ] Fresh install on a clean device: connect, post, claim, approve and payout all work
- [ ] No CoinGecko key in the APK or repo
- [ ] Not a WebView or webshell app
- [ ] First commit is the official template
- [ ] Every claim in the README backed by code, a transaction or a screen
- [ ] Entered in the Seeker track only
- [ ] Team names correct
- [ ] Submitted before 15 Dec, 23:59 UTC

## 15. First tasks, in order

1. Claim the Analyst key.
2. Verify every endpoint in §7 against the docs.
3. Scaffold from the official Expo template; get MWA connect and sign working with Fake Wallet.
4. Write the program and its tests (§6.5).
5. Build the token health gate and cost preview.
6. Build the map, job posting, proof capture and payout flow.
7. Recruit 2–3 real communities on day one so real jobs are done before submission.
