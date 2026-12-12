import { Text, View } from 'react-native'
import type { Health } from '../lib/api'
import { fmtUsd } from '../lib/chain'
import { Attribution, Card, H2, Row } from './ui'

// Token health card: CoinGecko onchain data, every gate check with its reason in plain words.
export function HealthCard({ health }: { health: Health }) {
  const t = health.token
  return (
    <Card tone={health.pass ? 'good' : 'bad'}>
      <View className="flex-row items-center justify-between">
        <H2>
          {t.name ?? 'Unknown token'} {t.symbol ? `(${t.symbol})` : ''}
        </H2>
        <Text
          className={`px-3 py-1 rounded-full text-white font-bold text-xs ${health.pass ? 'bg-emerald-700' : 'bg-red-600'}`}
        >
          {health.pass ? 'CAN FUND JOBS' : 'BLOCKED'}
        </Text>
      </View>
      {health.checks.map((c) => (
        <View key={c.id} className="flex-row gap-2">
          <Text className="text-base">{c.pass ? '✅' : '⛔'}</Text>
          <View className="flex-1">
            <Text className="text-stone-900 dark:text-white font-semibold">{c.label}</Text>
            <Text className="text-stone-500 dark:text-stone-400 text-sm">{c.detail}</Text>
          </View>
        </View>
      ))}
      <View className="h-px bg-stone-200 dark:bg-stone-700 my-1" />
      <Row label="Price" value={fmtUsd(t.priceUsd, t.priceUsd && t.priceUsd < 0.01 ? 8 : 4)} />
      <Row label="Liquidity" value={fmtUsd(t.liquidityUsd, 0)} />
      <Row label="24h volume" value={fmtUsd(t.volume24hUsd, 0)} />
      <Row label="Holders" value={t.holders?.toLocaleString('en-US') ?? '—'} />
      {t.gtScoreDetails ? (
        <Row
          label="Score breakdown"
          value={Object.entries(t.gtScoreDetails)
            .map(([k, v]) => `${k} ${Math.round(Number(v))}`)
            .join(' · ')}
        />
      ) : null}
      {health.mint !== health.referenceMint ? (
        <Text className="text-xs text-stone-500">Devnet test token priced from mainnet {health.referenceMint.slice(0, 6)}…</Text>
      ) : null}
      <Attribution />
    </Card>
  )
}
