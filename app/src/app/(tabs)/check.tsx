import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { HealthCard } from '../../components/health-card'
import { Button, Card, ErrorText, Field, H2, Icon, P, Screen } from '../../components/ui'
import { api } from '../../lib/api'
import { colors } from '../../lib/theme'

// Well-known Solana mints, so anyone can try the check without hunting for an address.
const EXAMPLES = [
  { symbol: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { symbol: 'WIF', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { symbol: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
]

// Check any Solana token's health with CoinGecko onchain data.
export default function Check() {
  const [mint, setMint] = useState('')
  const check = useMutation({ mutationFn: (m: string) => api.health(m.trim()) })
  const run = (m: string) => {
    setMint(m)
    check.mutate(m)
  }

  return (
    <Screen>
      <Card tone="info">
        <View className="flex-row items-center gap-3">
          <View className="w-11 h-11 rounded-2xl bg-sky-500/20 items-center justify-center">
            <Icon name="shield-checkmark" size={22} color={colors.sky} />
          </View>
          <View className="flex-1">
            <H2>Is this token safe to be paid in?</H2>
          </View>
        </View>
        <P muted>Groundwork only lets tokens that pass every check fund jobs: no honeypot, no mint or freeze authority, real liquidity, and no whale control.</P>
        <Field label="Token mint address" value={mint} onChange={setMint} placeholder="Paste a Solana mint address" mono />
        <View className="flex-row gap-2">
          {EXAMPLES.map((e) => (
            <Pressable key={e.symbol} onPress={() => run(e.mint)} className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 active:bg-slate-800">
              <Text className="text-slate-200 text-xs font-title">{e.symbol}</Text>
            </Pressable>
          ))}
        </View>
        <Button label="Run safety check" icon="search" busy={check.isPending} disabled={mint.trim().length < 32} onPress={() => check.mutate(mint)} />
        <ErrorText error={check.error} />
      </Card>
      {check.data ? <HealthCard health={check.data} /> : null}
    </Screen>
  )
}
