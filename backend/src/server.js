import express from 'express'
import { createHash, randomInt } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { CoinGeckoError, createCoinGecko } from './coingecko.js'
import { concentrationWarning, evaluateHealth, labelStandIn, quoteJob, topPools, volatilityBuffer } from './analysis.js'
import { decodeClaim, decodeJob, findClaim, getAccountData, isAddress, loadSigner, priceNoteMessage, toPriceE12 } from './solana.js'
import { createStore } from './store.js'
import { createFaucet } from './faucet.js'
import { checkGps, distanceM } from './gps.js'
import { createSeeker } from './seeker.js'

const env = process.env
const PORT = Number(env.PORT ?? 8787)
const RPC_URL = env.SOLANA_RPC_URL ?? 'https://api.devnet.solana.com'
const PROGRAM_ID = env.PROGRAM_ID ?? 'HDkSieR23f8uRMYgdm3649URYpNLucwzp6UMx3E7mcbZ'
const CODE_TTL_SECS = Number(env.PHOTO_CODE_TTL_SECS ?? 900)

// Devnet test mints priced from a real mainnet token: "devnetMint=mainnetMint,..."
// Mints not listed are looked up on CoinGecko as themselves.
const MINT_MAP = Object.fromEntries(
  (env.MINT_MAP ?? '')
    .split(',')
    .map((p) => p.trim().split('='))
    .filter((p) => p.length === 2 && isAddress(p[0]) && isAddress(p[1])),
)
const reference = (mint) => MINT_MAP[mint] ?? mint

const signerSecret = env.PRICE_SIGNER_SECRET ?? (env.PRICE_SIGNER_PATH ? readFileSync(env.PRICE_SIGNER_PATH, 'utf8') : null)
const signer = signerSecret ? loadSigner(signerSecret) : null
const cg = createCoinGecko({ apiKey: env.COINGECKO_API_KEY, plan: env.COINGECKO_PLAN ?? 'pro' })
const store = createStore(env.DATA_DIR ?? './data')
const { db } = store
db.faucet ??= {}
db.seekers ??= {} // `${job}:${seeker mint}` -> the wallet using it on that job

// Seeker Genesis Tokens live on mainnet, even while the escrow is on devnet.
const seekerMints = createSeeker(env.MAINNET_RPC_URL ?? 'https://api.mainnet-beta.solana.com')

const faucetSecret = env.FAUCET_SECRET ?? (env.FAUCET_PATH ? readFileSync(env.FAUCET_PATH, 'utf8') : null)
const faucet = faucetSecret && env.DEMO_MINT ? await createFaucet({ rpcUrl: RPC_URL, secretJson: faucetSecret, mint: env.DEMO_MINT }) : null

const app = express()
app.use(express.json({ limit: '8mb' }))

// Per-wallet (or per-IP) rate limit: 60 requests a minute.
const hits = new Map()
app.use('/api', (req, res, next) => {
  const who = req.get('x-wallet') || req.ip
  const now = Date.now()
  const h = hits.get(who) ?? { n: 0, reset: now + 60_000 }
  if (now > h.reset) Object.assign(h, { n: 0, reset: now + 60_000 })
  h.n++
  hits.set(who, h)
  if (h.n > 60) return res.status(429).json({ error: 'Too many requests, try again in a minute' })
  next()
})

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    const status = e instanceof CoinGeckoError ? e.status : (e.status ?? 500)
    if (status >= 500) console.error(e)
    res.status(status).json({ error: e.message })
  })
const fail = (status, message) => Object.assign(new Error(message), { status })
const requireAddress = (v, name) => {
  if (!isAddress(v)) throw fail(400, `${name} must be a Solana address`)
  return v
}
const ATTRIBUTION = 'Data by CoinGecko API'

async function healthFor(mint) {
  const ref = reference(mint)
  const [info, tokenData] = await Promise.all([cg.tokenInfo(ref), cg.tokenWithPools(ref)])
  const health = evaluateHealth(info, tokenData)
  return { ref, info, tokenData, health: ref === mint ? health : labelStandIn(health) }
}

app.get('/', (_req, res) =>
  res.json({
    service: 'groundwork-backend',
    programId: PROGRAM_ID,
    priceSigner: signer?.publicKey ?? null,
    coingecko: Boolean(env.COINGECKO_API_KEY),
    testMint: env.DEMO_MINT ?? null,
    attribution: ATTRIBUTION,
  }),
)

// Token health card + pass/fail gate.
app.get(
  '/api/token/:mint/health',
  wrap(async (req, res) => {
    const mint = requireAddress(req.params.mint, 'mint')
    const { ref, health, tokenData } = await healthFor(mint)
    res.json({ mint, referenceMint: ref, ...health, pools: topPools(tokenData).slice(0, 3), attribution: ATTRIBUTION })
  }),
)

// Live cost preview, payout cap and treasury concentration warning.
app.get(
  '/api/token/:mint/quote',
  wrap(async (req, res) => {
    const mint = requireAddress(req.params.mint, 'mint')
    const usd = Number(req.query.usd)
    const slots = Math.max(1, Math.min(100, Number(req.query.slots ?? 1) | 0))
    if (!(usd > 0 && usd <= 10_000)) throw fail(400, 'usd must be between 0 and 10,000')
    const treasury = req.query.treasury && isAddress(req.query.treasury) ? req.query.treasury : null

    const { ref, info, tokenData, health } = await healthFor(mint)
    const pools = topPools(tokenData)
    if (!pools.length) throw fail(422, 'No pools with liquidity found for this token')
    const [priceData, ohlcv, holders] = await Promise.all([
      cg.tokenPrice(ref),
      cg.poolOhlcv(pools[0].address),
      cg.topHolders(ref).catch(() => null), // Analyst plan endpoint; warning degrades gracefully
    ])
    const priceUsd = Number(priceData?.data?.attributes?.token_prices?.[ref])
    if (!(priceUsd > 0)) throw fail(422, 'No live price for this token')
    const vol = volatilityBuffer(ohlcv)
    res.json({
      mint,
      referenceMint: ref,
      healthPass: health.pass,
      quote: quoteJob({ usd, slots, priceUsd, poolReserveUsd: pools[0].reserveUsd, buffer: vol.buffer }),
      volatility: vol,
      pool: pools[0],
      concentration: holders ? concentrationWarning(holders, info, treasury) : { warn: false, reasons: [], unavailable: true },
      attribution: ATTRIBUTION,
    })
  }),
)

// Job metadata the chain does not hold (title, pin). The job must already exist on-chain.
app.post(
  '/api/jobs',
  wrap(async (req, res) => {
    const b = req.body ?? {}
    const job = requireAddress(b.job, 'job')
    const acct = await getAccountData(RPC_URL, job)
    if (!acct || acct.owner !== PROGRAM_ID) throw fail(404, 'Job account not found on-chain yet')
    const onchain = decodeJob(acct.data)
    const lat = Number(b.lat)
    const lng = Number(b.lng)
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw fail(400, 'Invalid location')
    const geo = createHash('sha256').update(`${b.geohash}:${b.geoSalt}`).digest('hex')
    if (geo !== onchain.geoCommit) throw fail(400, 'Location does not match the on-chain commitment')
    db.jobs[job] = {
      job,
      poster: onchain.poster,
      mint: onchain.mint,
      title: String(b.title ?? '').slice(0, 80),
      description: String(b.description ?? '').slice(0, 1000),
      lat,
      lng,
      radiusM: Math.max(25, Math.min(5000, Number(b.radiusM) || 200)),
      tokenSymbol: String(b.tokenSymbol ?? '').slice(0, 12),
      createdAt: Date.now(),
    }
    store.save()
    res.json(db.jobs[job])
  }),
)

app.get(
  '/api/jobs',
  wrap(async (req, res) => {
    const here = { lat: Number(req.query.lat), lng: Number(req.query.lng) }
    const withinKm = Number(req.query.km ?? 50)
    let jobs = Object.values(db.jobs)
    if (Number.isFinite(here.lat) && Number.isFinite(here.lng)) {
      jobs = jobs
        .map((j) => ({ ...j, distanceM: Math.round(distanceM(here, j)) }))
        .filter((j) => j.distanceM <= withinKm * 1000)
        .sort((a, b) => a.distanceM - b.distanceM)
    }
    if (req.query.poster) jobs = jobs.filter((j) => j.poster === req.query.poster)
    res.json({ jobs })
  }),
)

app.get(
  '/api/seeker/:wallet',
  wrap(async (req, res) => {
    const mints = await seekerMints(requireAddress(req.params.wallet, 'wallet'))
    res.json({ verified: mints === null ? null : mints.length > 0 })
  }),
)

/** The same Seeker may not do one job twice, even after its token moves to another wallet. */
async function seekerFor(job, worker) {
  const mints = (await seekerMints(worker)) ?? []
  if (mints.some((m) => (db.seekers[`${job}:${m}`] ?? worker) !== worker)) throw fail(409, 'This Seeker has already worked on this job from another wallet')
  return mints
}

/** Accepting signs on-chain, so an open claim proves the caller's wallet took this job. */
async function requireOpenClaim(job, worker) {
  const acct = await getAccountData(RPC_URL, await findClaim(PROGRAM_ID, job, worker))
  if (!acct || acct.owner !== PROGRAM_ID) throw fail(403, 'Accept the job before taking the photo')
  if (decodeClaim(acct.data).status !== 0) throw fail(409, 'Proof was already submitted for this job')
}

// One-time code shown on the camera screen and burned into the proof.
app.post(
  '/api/photo-code',
  wrap(async (req, res) => {
    const job = requireAddress(req.body?.job, 'job')
    const worker = requireAddress(req.body?.worker, 'worker')
    if (!db.jobs[job]) throw fail(404, 'Unknown job')
    await requireOpenClaim(job, worker)
    await seekerFor(job, worker)
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const expiresAt = Math.floor(Date.now() / 1000) + CODE_TTL_SECS
    db.codes[`${job}:${worker}`] = { code, expiresAt, used: false }
    store.save()
    res.json({ code, expiresAt })
  }),
)

// Proof upload: code, location and photo hash, checked before the worker signs submit_claim.
app.post(
  '/api/proofs',
  wrap(async (req, res) => {
    const b = req.body ?? {}
    const job = requireAddress(b.job, 'job')
    const worker = requireAddress(b.worker, 'worker')
    const meta = db.jobs[job]
    if (!meta) throw fail(404, 'Unknown job')
    const entry = db.codes[`${job}:${worker}`]
    const now = Math.floor(Date.now() / 1000)
    if (!entry || entry.code !== b.code || entry.expiresAt < now) throw fail(400, 'Photo code is wrong or expired')
    const photo = Buffer.from(String(b.photoBase64 ?? ''), 'base64')
    if (photo.length < 1000) throw fail(400, 'Photo missing')
    const photoHash = createHash('sha256').update(photo).digest('hex')
    const takenAt = Number(b.takenAt)
    if (!(Math.abs(takenAt / 1000 - now) <= 600)) throw fail(400, 'Photo timestamp is more than 10 minutes off')
    const last = Object.values(db.proofs)
      .filter((p) => p.worker === worker && p.job !== job)
      .sort((x, y) => y.takenAt - x.takenAt)[0]
    const gps = checkGps(b.readings, meta, takenAt, last && { lat: last.lat, lng: last.lng, at: last.takenAt })
    if (gps.errors.length) throw fail(400, gps.errors.join('; '))
    await requireOpenClaim(job, worker)
    const seekers = await seekerFor(job, worker)
    for (const m of seekers) db.seekers[`${job}:${m}`] = worker

    writeFileSync(store.photoPath(`${photoHash}.jpg`), photo)
    entry.used = true
    db.proofs[`${job}:${worker}`] = {
      job,
      worker,
      photoHash,
      photoUrl: `/photos/${photoHash}.jpg`,
      lat: gps.lat,
      lng: gps.lng,
      distanceM: gps.distanceM,
      gps: { readings: gps.readings, accuracyM: gps.accuracyM },
      seekerVerified: seekers.length > 0,
      takenAt,
      code: b.code,
      identity: isAddress(b.identity) ? b.identity : worker,
      deviceSignature: b.deviceSignature ?? null,
      proofLevel: b.deviceSignature ? 'photo + code + GPS + wallet signature' : 'photo + code + GPS',
      flags: gps.warnings,
      receivedAt: Date.now(),
    }
    store.save()
    res.json(db.proofs[`${job}:${worker}`])
  }),
)

app.get(
  '/api/proofs',
  wrap(async (req, res) => {
    const job = requireAddress(req.query.job, 'job')
    res.json({ proofs: Object.values(db.proofs).filter((p) => p.job === job) })
  }),
)

app.get('/photos/:name', (req, res) => {
  if (!/^[0-9a-f]{64}\.jpg$/.test(req.params.name)) return res.status(400).end()
  res.sendFile(store.photoPath(req.params.name), { root: '.' }, (err) => err && res.status(404).end())
})

// Devnet test funds (SOL for fees + a test community token), once per wallet.
app.post(
  '/api/faucet',
  wrap(async (req, res) => {
    if (!faucet) throw fail(503, 'Test-token faucet is not configured')
    const wallet = requireAddress(req.body?.wallet, 'wallet')
    if (db.faucet[wallet]) throw fail(429, 'Test tokens were already sent to this wallet')
    db.faucet[wallet] = Date.now()
    store.save()
    try {
      const signature = await faucet.fund(wallet)
      res.json({ signature, mint: faucet.mint })
    } catch (e) {
      delete db.faucet[wallet]
      store.save()
      throw e
    }
  }),
)

// Signs the settlement price, after re-checking the token (PRD §6.3).
app.post(
  '/api/price-note',
  wrap(async (req, res) => {
    if (!signer) throw fail(503, 'PRICE_SIGNER_SECRET is not set on the server')
    const job = requireAddress(req.body?.job, 'job')
    const acct = await getAccountData(RPC_URL, job)
    if (!acct || acct.owner !== PROGRAM_ID) throw fail(404, 'Job account not found on-chain')
    const { mint } = decodeJob(acct.data)
    const { ref, health } = await healthFor(mint)
    if (!health.pass) {
      return res.status(409).json({
        error: 'Payout paused: the token no longer passes the health check',
        failed: health.checks.filter((c) => !c.pass),
        attribution: ATTRIBUTION,
      })
    }
    const priceData = await cg.tokenPrice(ref)
    const priceUsd = Number(priceData?.data?.attributes?.token_prices?.[ref])
    if (!(priceUsd > 0)) throw fail(422, 'No live price for this token')
    const priceE12 = toPriceE12(priceUsd)
    const timestamp = Math.floor(Date.now() / 1000)
    const message = priceNoteMessage(job, mint, priceE12, timestamp)
    res.json({
      job,
      mint,
      priceUsd,
      priceE12: priceE12.toString(),
      timestamp,
      message: Buffer.from(message).toString('base64'),
      signature: Buffer.from(signer.sign(message)).toString('base64'),
      signer: signer.publicKey,
      attribution: ATTRIBUTION,
    })
  }),
)

app.listen(PORT, () => {
  console.log(`groundwork-backend on :${PORT} · signer ${signer?.publicKey ?? 'MISSING'} · CoinGecko key ${env.COINGECKO_API_KEY ? 'set' : 'MISSING'}`)
})
