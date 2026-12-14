import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Button, Card, ErrorText, H2, P, Pill, Screen, Stat } from '../../components/ui'
import { colors } from '../../lib/theme'
import { api } from '../../lib/api'
import { fmtUsd } from '../../lib/chain'
import { useJobsOnChain } from '../../lib/use-jobs'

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
        <View className="flex-row gap-2">
          <Stat label="Jobs posted" value={list.length} color={colors.sky} />
          <Stat label="Paid out" value={fmtUsd(totals.usd)} color={colors.green} />
        </View>
        <View className="flex-row gap-2">
          <Stat label="Completed" value={totals.paid} color={colors.violet} />
          <Stat label="To review" value={totals.open} color={totals.open ? colors.amber : colors.text} />
        </View>
      </Card>
      <ErrorText error={jobs.error} />
      {jobs.data && list.length === 0 ? (
        <Card>
          <P muted>You have not posted any jobs yet.</P>
          <Button label="Post your first job" icon="add-circle" onPress={() => router.push('/post')} />
        </Card>
      ) : null}
      {list.map((j) => {
        const c = chain.data?.[j.job]
        return (
          <Pressable key={j.job} onPress={() => router.push({ pathname: '/job/[job]', params: { job: j.job } })}>
            <Card tone={c && c.openClaims > 0 ? 'warn' : 'plain'}>
              <View className="flex-row justify-between">
                <Text className="font-title text-white flex-1">{j.title}</Text>
                <Text className="font-title text-emerald-400">{c ? fmtUsd(Number(c.usdPriceMicro) / 1e6) : ''}</Text>
              </View>
              {c && c.openClaims > 0 ? <Pill label={`${c.openClaims} TO REVIEW`} tone="warn" icon="eye" /> : null}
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
