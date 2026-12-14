import { Image, Text, View } from 'react-native'
import type { Health } from '../lib/api'
import { fmtUsd, fmtUsdShort } from '../lib/chain'
import { colors } from '../lib/theme'
import { Attribution, Card, Divider, Icon, Pill, Stat } from './ui'

// Token health card: CoinGecko onchain data, every gate check with its reason in plain words.
export function HealthCard({ health }: { health: Health }) {
  const t = health.token
  const passed = health.checks.filter((c) => c.pass).length
  return (
    <Card tone={health.pass ? 'good' : 'bad'}>
      <View className="flex-row items-center gap-3">
        {t.image ? <Image source={{ uri: t.image }} style={{ width: 44, height: 44, borderRadius: 22 }} /> : null}
        <View className="flex-1 gap-1">
          <Text className="text-white text-xl font-title">{t.name ?? 'Unknown token'}</Text>
          {t.symbol ? <Text className="text-slate-400 text-sm font-semi">${t.symbol}</Text> : null}
        </View>
        <Pill label={health.pass ? 'CAN FUND JOBS' : 'BLOCKED'} tone={health.pass ? 'good' : 'bad'} icon={health.pass ? 'shield-checkmark' : 'ban'} />
      </View>

      <View className="flex-row gap-2">
        <Stat label="Price" value={fmtUsd(t.priceUsd, t.priceUsd && t.priceUsd < 0.01 ? 6 : 4)} />
        <Stat label="Liquidity" value={fmtUsdShort(t.liquidityUsd)} color={colors.cyan} />
      </View>
      <View className="flex-row gap-2">
        <Stat label="24h volume" value={fmtUsdShort(t.volume24hUsd)} color={colors.violet} />
        <Stat label="Holders" value={t.holders?.toLocaleString('en-US') ?? '—'} color={colors.amber} />
      </View>

      <Divider />
      <Text className="text-slate-400 text-xs font-semi uppercase tracking-wider">
        Safety checks · {passed}/{health.checks.length} passed
      </Text>
      {health.checks.map((c) => (
        <View key={c.id} className="flex-row gap-3">
          <View className={`w-7 h-7 rounded-full items-center justify-center ${c.pass ? 'bg-emerald-500/15' : 'bg-rose-500/15'}`}>
            <Icon name={c.pass ? 'checkmark' : 'close'} size={16} color={c.pass ? colors.green : colors.rose} />
          </View>
          <View className="flex-1">
            <Text className="text-white font-semi">{c.label}</Text>
            <Text className="font-body text-slate-400 text-sm">{c.detail}</Text>
          </View>
        </View>
      ))}
      {t.gtScoreDetails ? (
        <Text className="font-body text-slate-500 text-xs">
          GT score breakdown:{' '}
          {Object.entries(t.gtScoreDetails)
            .map(([k, v]) => `${k} ${Math.round(Number(v))}`)
            .join(' · ')}
        </Text>
      ) : null}
      <Attribution />
    </Card>
  )
}
