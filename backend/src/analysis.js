// Pure functions turning CoinGecko data into the gate verdict, quote and warnings.
// Kept free of I/O so they are unit-tested in test/analysis.test.js.

export const RULES = {
  minGtScore: 40,
  minLiquidityUsd: 20_000,
  maxTop10Pct: 70,
  maxDeveloperPct: 25,
  maxPriceImpact: 0.02, // payout cap: ~2% price impact on the top pool
  poolFee: 0.0025,
  minBuffer: 0.03,
  maxBuffer: 0.3,
}

const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v))

/** Mint/freeze authority is safe only when CoinGecko reports it absent. */
function authorityRevoked(v) {
  return v === null || v === 'no' || v === false
}

/**
 * Pass/fail gate. Every check must pass; unknown data fails that check (PRD §6.1).
 */
export function evaluateHealth(info, tokenData) {
  const a = info?.data?.attributes ?? {}
  const liquidity = num(tokenData?.data?.attributes?.total_reserve_in_usd)
  const top10 = num(a.holders?.distribution_percentage?.top_10)
  const dev = num(a.developer_holding_percentage)
  const score = num(a.gt_score)

  const checks = [
    {
      id: 'honeypot',
      label: 'Can be sold (not a honeypot)',
      // CoinGecko reports "unknown" for Solana tokens, so only a positive flag fails;
      // the freeze-authority check covers the usual Solana "can't sell" trick.
      pass: !(a.is_honeypot === true || a.is_honeypot === 'yes'),
      detail:
        a.is_honeypot === false || a.is_honeypot === 'no'
          ? 'CoinGecko reports it is not a honeypot'
          : a.is_honeypot === true || a.is_honeypot === 'yes'
            ? 'CoinGecko flags this token as a honeypot: buyers cannot sell'
            : 'CoinGecko has no honeypot flag for this token; freeze authority is checked separately',
    },
    {
      id: 'mint_authority',
      label: 'No one can mint more',
      pass: authorityRevoked(a.mint_authority),
      detail: authorityRevoked(a.mint_authority)
        ? 'Mint authority is revoked'
        : a.mint_authority === undefined
          ? 'Mint authority is unknown'
          : 'Someone can still mint new tokens and dilute payouts',
    },
    {
      id: 'freeze_authority',
      label: 'No one can freeze wallets',
      pass: authorityRevoked(a.freeze_authority),
      detail: authorityRevoked(a.freeze_authority)
        ? 'Freeze authority is revoked'
        : a.freeze_authority === undefined
          ? 'Freeze authority is unknown'
          : "Someone can freeze a worker's tokens",
    },
    {
      id: 'liquidity',
      label: `At least $${RULES.minLiquidityUsd.toLocaleString('en-US')} pool liquidity`,
      pass: liquidity >= RULES.minLiquidityUsd,
      detail: Number.isFinite(liquidity)
        ? `$${Math.round(liquidity).toLocaleString('en-US')} in pools`
        : 'Liquidity is unknown',
    },
    {
      id: 'concentration',
      label: `Top 10 holders own at most ${RULES.maxTop10Pct}%`,
      pass: top10 <= RULES.maxTop10Pct,
      detail: Number.isFinite(top10) ? `Top 10 holders own ${top10.toFixed(1)}%` : 'Holder distribution is unknown',
    },
    {
      id: 'developer',
      label: `Developer holds at most ${RULES.maxDeveloperPct}%`,
      // No developer field means no known developer wallet; that is treated as unknown.
      pass: dev <= RULES.maxDeveloperPct,
      detail: Number.isFinite(dev) ? `Developer holds ${dev.toFixed(1)}%` : 'Developer holding is unknown',
    },
    {
      id: 'gt_score',
      label: `GeckoTerminal score at least ${RULES.minGtScore}`,
      pass: score >= RULES.minGtScore,
      detail: Number.isFinite(score) ? `Score ${score.toFixed(0)} / 100` : 'Score is unknown',
    },
  ]

  return {
    pass: checks.every((c) => c.pass),
    checks,
    token: {
      name: a.name ?? null,
      symbol: a.symbol ?? null,
      decimals: a.decimals ?? null,
      image: a.image_url ?? null,
      gtScore: Number.isFinite(score) ? score : null,
      gtScoreDetails: a.gt_score_details ?? null,
      holders: a.holders?.count ?? null,
      distribution: a.holders?.distribution_percentage ?? null,
      developerHoldingPct: Number.isFinite(dev) ? dev : null,
      liquidityUsd: Number.isFinite(liquidity) ? liquidity : null,
      volume24hUsd: num(tokenData?.data?.attributes?.volume_usd?.h24) || null,
      priceUsd: num(tokenData?.data?.attributes?.price_usd) || null,
    },
  }
}

/**
 * A devnet test mint borrows a mainnet token's data. Say so on the card, so nobody
 * reads the verdict as being about the test token itself.
 */
export function labelStandIn(health) {
  const source = health.token.symbol ?? 'the reference token'
  return {
    ...health,
    checks: health.checks.map((c) => ({ ...c, detail: `${source} data: ${c.detail}` })),
    token: { ...health.token, name: `Test token (uses ${source} data)`, symbol: 'TEST', image: null },
  }
}

/** Pools from `?include=top_pools`, deepest first. */
export function topPools(tokenData) {
  return (tokenData?.included ?? [])
    .filter((x) => x.type === 'pool')
    .map((p) => ({
      address: p.attributes.address,
      name: p.attributes.name,
      reserveUsd: num(p.attributes.reserve_in_usd),
      volume24hUsd: num(p.attributes.volume_usd?.h24),
    }))
    .filter((p) => Number.isFinite(p.reserveUsd))
    .sort((a, b) => b.reserveUsd - a.reserveUsd)
}

/**
 * Volatility buffer from hourly candles: ~2 standard deviations of the 24h move,
 * so the escrow still covers the dollar price if the token falls before payout.
 */
export function volatilityBuffer(ohlcv) {
  const closes = (ohlcv?.data?.attributes?.ohlcv_list ?? [])
    .slice()
    .sort((x, y) => x[0] - y[0])
    .map((c) => Number(c[4]))
    .filter((v) => v > 0)
  if (closes.length < 6) return { buffer: RULES.maxBuffer / 2, stdevHourly: null, candles: closes.length }
  const rets = []
  for (let i = 1; i < closes.length; i++) rets.push(Math.log(closes[i] / closes[i - 1]))
  const mean = rets.reduce((s, r) => s + r, 0) / rets.length
  const sd = Math.sqrt(rets.reduce((s, r) => s + (r - mean) ** 2, 0) / (rets.length - 1))
  const daily = sd * Math.sqrt(24)
  const buffer = Math.min(RULES.maxBuffer, Math.max(RULES.minBuffer, 2 * daily))
  return { buffer, stdevHourly: sd, candles: closes.length }
}

/** Constant-product pool split 50/50: USD received for selling `tokens` at `price`. */
export function sellValueUsd(tokens, priceUsd, poolReserveUsd) {
  const y = poolReserveUsd / 2
  const x = y / priceUsd
  return ((y * tokens) / (x + tokens)) * (1 - RULES.poolFee)
}

/** Largest USD amount sellable into the pool at ~2% price impact. */
export function maxPayoutUsd(poolReserveUsd) {
  // Selling d tokens into reserve x moves the price by 1 - (x/(x+d))^2 ≈ 2d/x.
  const tokenSideUsd = poolReserveUsd / 2
  return tokenSideUsd * (1 / Math.sqrt(1 - RULES.maxPriceImpact) - 1)
}

/**
 * Cost preview for posting a job: "$15 = 1,284 tokens incl. 8% buffer · sellable for $14.70".
 * Amounts are whole tokens; the app converts to base units with the mint's decimals.
 */
export function quoteJob({ usd, slots, priceUsd, poolReserveUsd, buffer }) {
  const baseTokens = usd / priceUsd
  const tokensPerSlot = baseTokens * (1 + buffer)
  const capUsd = maxPayoutUsd(poolReserveUsd)
  return {
    usd,
    slots,
    priceUsd,
    buffer,
    tokensAtPrice: baseTokens,
    tokensPerSlot,
    totalTokens: tokensPerSlot * slots,
    sellableForUsd: sellValueUsd(baseTokens, priceUsd, poolReserveUsd),
    maxPayoutUsd: capUsd,
    withinCap: usd <= capUsd,
  }
}

/** Warnings when a few wallets (including the poster's treasury) own most of the supply. */
export function concentrationWarning(topHoldersData, info, treasury) {
  const holders = topHoldersData?.data?.attributes?.holders ?? []
  const treasuryRow = treasury ? holders.find((h) => h.address === treasury) : null
  const treasuryPct = treasuryRow ? num(treasuryRow.percentage) : 0
  const top10 = num(info?.data?.attributes?.holders?.distribution_percentage?.top_10)
  const dev = num(info?.data?.attributes?.developer_holding_percentage)
  const reasons = []
  if (treasuryPct >= 10) reasons.push(`Your treasury holds ${treasuryPct.toFixed(1)}% of supply`)
  if (dev >= 10) reasons.push(`The developer holds ${dev.toFixed(1)}% of supply`)
  if (top10 >= 50) reasons.push(`The top 10 holders own ${top10.toFixed(1)}%`)
  return {
    warn: reasons.length > 0,
    message: reasons.length ? 'Your payouts may move the price' : null,
    reasons,
    treasuryPct,
    topHolders: holders.slice(0, 10).map((h) => ({ address: h.address, label: h.label, pct: num(h.percentage) })),
  }
}
