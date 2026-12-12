import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Card, ErrorText, H2, P, Row, Screen } from '../components/ui'
import { api } from '../lib/api'
import { fmtUsd } from '../lib/chain'
import { useJobsOnChain } from '../lib/use-jobs'

// Poster dashboard: dollars paid, jobs completed, and each job's submissions.
export default function Poster() {
  const { account } = useMobileWallet()
  const jobs = useQuery({
    enabled: !!account,
    queryKey: ['my-jobs', account?.address],
    queryFn: () => api.jobs({ poster: account!.address }),
  })
  const list = jobs.data?.jobs ?? []
  const chain = useJobsOnChain(list.map((j) => j.job))
  const totals = list.reduce(
    (t, j) => {
      const c = chain.data?.[j.job]
      if (!c) return t
      t.paid += c.slotsPaid
      t.usd += (c.slotsPaid * Number(c.usdPriceMicro)) / 1e6
      t.open += c.openClaims
      return t
    },
    { paid: 0, usd: 0, open: 0 },
  )

  return (
    <Screen>
      <Card>
        <H2>Dashboard</H2>
        <Row label="Jobs posted" value={list.length} />
        <Row label="Completed and paid" value={totals.paid} />
        <Row label="Dollars paid out" value={fmtUsd(totals.usd)} />
        <Row label="Waiting for your review" value={totals.open} />
      </Card>
      <ErrorText error={jobs.error} />
      {jobs.data && list.length === 0 ? <P muted>You have not posted any jobs yet.</P> : null}
      {list.map((j) => {
        const c = chain.data?.[j.job]
        return (
          <Pressable key={j.job} onPress={() => router.push({ pathname: '/job/[job]', params: { job: j.job } })}>
            <Card tone={c && c.openClaims > 0 ? 'warn' : 'plain'}>
              <View className="flex-row justify-between">
                <Text className="font-bold text-stone-900 dark:text-white flex-1">{j.title}</Text>
                <Text className="font-bold text-emerald-700">{c ? fmtUsd(Number(c.usdPriceMicro) / 1e6) : ''}</Text>
              </View>
              <P muted>
                {c
                  ? `${c.slotsTaken}/${c.slotsTotal} taken · ${c.slotsPaid} paid${c.openClaims ? ` · ${c.openClaims} to review` : ''}`
                  : 'Loading…'}
              </P>
            </Card>
          </Pressable>
        )
      })}
    </Screen>
  )
}
