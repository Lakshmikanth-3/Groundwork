import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import { HealthCard } from '../../components/health-card'
import { Button, Card, ErrorText, Field, Screen } from '../../components/ui'
import { api } from '../../lib/api'

// Well-known Solana mints. USDC is blocked: its issuer can still mint and freeze.
const EXAMPLES = [
  { symbol: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', logo: require('../../../public/brands/bonk.jpg') },
  { symbol: 'WIF', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', logo: require('../../../public/brands/wif.jpg') },
  { symbol: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', logo: require('../../../public/brands/jup.png') },
  { symbol: 'USDC', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', logo: require('../../../public/brands/usdc.png') },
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
      <Card>
        <Field label="Token mint address" value={mint} onChange={setMint} placeholder="Paste a Solana mint address…" mono />
        <View className="flex-row gap-2">
          {EXAMPLES.map((e) => (
            <Pressable key={e.symbol} accessibilityRole="button" accessibilityLabel={`Check ${e.symbol}`} onPress={() => run(e.mint)} className="flex-row items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1.5 active:bg-slate-800">
              <Image source={e.logo} style={{ width: 18, height: 18, borderRadius: 9 }} />
              <Text className="font-semi text-slate-200 text-xs">{e.symbol}</Text>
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
