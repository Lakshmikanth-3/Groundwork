import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { TextInput } from 'react-native'
import { HealthCard } from '../components/health-card'
import { Button, Card, ErrorText, H2, P, Screen } from '../components/ui'
import { api } from '../lib/api'

// Check any Solana token's health with CoinGecko onchain data, e.g. to see a scam-like token blocked.
export default function Check() {
  const [mint, setMint] = useState('')
  const check = useMutation({ mutationFn: (m: string) => api.health(m.trim()) })

  return (
    <Screen>
      <Card>
        <H2>Is this token safe to be paid in?</H2>
        <P muted>Paste a Solana token mint address. Groundwork only lets tokens that pass every check fund jobs.</P>
        <TextInput
          value={mint}
          onChangeText={setMint}
          placeholder="Token mint address"
          autoCapitalize="none"
          autoCorrect={false}
          className="border border-stone-300 dark:border-stone-700 rounded-xl px-3 py-3 text-stone-900 dark:text-white"
          placeholderTextColor="#a8a29e"
        />
        <Button label="Check token" busy={check.isPending} disabled={mint.trim().length < 32} onPress={() => check.mutate(mint)} />
        <ErrorText error={check.error} />
      </Card>
      {check.data ? <HealthCard health={check.data} /> : null}
    </Screen>
  )
}
