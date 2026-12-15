import { useQuery } from '@tanstack/react-query'
import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, Image, Pressable, Text, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { JobMap, type MapMarker } from '../../components/job-map'
import { Attribution, Button, ErrorText, P } from '../../components/ui'
import { api, type JobMeta } from '../../lib/api'
import { useJobsOnChain } from '../../lib/use-jobs'
import { fmtDistance, fmtUsd } from '../../lib/chain'
import { currentPosition } from '../../lib/location'
import { useNow } from '../../lib/use-now'

const NEAR_M = 50_000
const ANYWHERE_KM = 25_000 // farther than any two points on Earth

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export default function Work() {
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null)
  const [locError, setLocError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const now = useNow()

  useEffect(() => {
    ;(async () => {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') return setLocError('Location permission is needed to find jobs near you')
      await Notifications.requestPermissionsAsync()
      const pos = await currentPosition()
      setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude })
    })().catch(() => setLocError('Could not find your location'))
  }, [attempt])

  const jobs = useQuery({
    // Without a location, still show every open job instead of an empty screen.
    enabled: !!here || !!locError,
    queryKey: ['jobs', here?.lat.toFixed(3), here?.lng.toFixed(3)],
    queryFn: () => api.jobs(here ? { lat: here.lat, lng: here.lng, km: ANYWHERE_KM } : {}),
    refetchInterval: 20_000,
  })
  const chain = useJobsOnChain((jobs.data?.jobs ?? []).slice(0, 100).map((j) => j.job)) // RPC limit: 100 accounts
  const open = (jobs.data?.jobs ?? []).filter((j) => {
    const c = chain.data?.[j.job]
    return c && c.slotsTaken < c.slotsTotal && Number(c.deadline) * 1000 > now
  })
  // The map shows every open job; the list shows the ones near you, or the closest ones if there are none.
  const near = open.filter((j) => (j.distanceM ?? 0) <= NEAR_M)
  const noneNear = !!here && open.length > 0 && near.length === 0
  const listed = noneNear ? open.slice(0, 20) : near
  const health = useQuery({
    enabled: open.length > 0,
    queryKey: ['health-many', [...new Set(open.map((j) => j.mint))].sort().join(',')],
    queryFn: async () => {
      const mints = [...new Set(open.map((j) => j.mint))]
      const results = await Promise.all(mints.map((m) => api.health(m).catch(() => null)))
      return Object.fromEntries(mints.map((m, i) => [m, results[i]]))
    },
  })

  // Alert when a new job appears nearby while the app is open.
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!jobs.data || !here) return
    const ids = new Set(jobs.data.jobs.map((j) => j.job))
    if (seen.current) {
      const fresh = jobs.data.jobs.filter((j) => !seen.current!.has(j.job) && (j.distanceM ?? 0) <= 2000)
      for (const j of fresh) {
        void Notifications.scheduleNotificationAsync({
          content: { title: `New job ${fmtDistance(j.distanceM ?? 0)} away`, body: j.title, data: { job: j.job } },
          trigger: null,
        })
      }
    }
    seen.current = ids
  }, [jobs.data, here])

  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = open.map((j) => {
      const c = chain.data?.[j.job]
      const h = health.data?.[j.mint]
      return {
        id: j.job,
        lat: j.lat,
        lng: j.lng,
        label: fmtUsd(Number(c?.usdPriceMicro ?? 0n) / 1e6, 0),
        tone: h === undefined ? 'warn' : h?.pass ? 'good' : 'bad',
      }
    })
    if (here) m.push({ id: 'me', lat: here.lat, lng: here.lng, label: 'You', tone: 'me' })
    return m
  }, [open, chain.data, health.data, here])

  return (
    <View className="flex-1 bg-slate-950">
      <View className="h-[48%]">
        <JobMap
          markers={markers}
          center={here ?? (open[0] ? { lat: open[0].lat, lng: open[0].lng } : null)}
          centerZoom={noneNear || !here ? 1 : 11}
          onLocated={(lat, lng) => {
            setHere({ lat, lng })
            setLocError(null)
          }}
          onPressMarker={(id) => id !== 'me' && router.push({ pathname: '/job/[job]', params: { job: id } })}
        />
      </View>
      <FlatList
        data={listed}
        keyExtractor={(j) => j.job}
        contentContainerClassName="p-4 gap-3"
        ListHeaderComponent={
          <View className="gap-1">
            {locError ? (
              <View className="gap-2">
                <ErrorText error={locError} />
                <P muted>Showing all open jobs until your location is found.</P>
                <Button
                  label="Try again"
                  kind="secondary"
                  icon="refresh"
                  onPress={() => {
                    setLocError(null)
                    setAttempt((n) => n + 1)
                  }}
                />
              </View>
            ) : null}
            <ErrorText error={jobs.error} />
            {!here && !locError ? <P muted>Finding your location…</P> : null}
            {(here || locError) && !jobs.error && !chain.error && (!jobs.data || chain.isLoading) ? <P muted>Loading jobs…</P> : null}
            <ErrorText error={chain.error} />
            {noneNear ? <P muted>No open jobs within 50 km. These are the closest ones.</P> : null}
            {jobs.data && !chain.isLoading && open.length === 0 ? <P muted>No open jobs yet.</P> : null}
          </View>
        }
        ListFooterComponent={open.length ? <Attribution /> : undefined}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 6) * 50).duration(300)}>
            <JobRow job={item} chainJob={chain.data?.[item.job]} health={health.data?.[item.mint]} />
          </Animated.View>
        )}
      />
    </View>
  )
}

function JobRow({
  job,
  chainJob,
  health,
}: {
  job: JobMeta
  chainJob?: { usdPriceMicro: bigint; slotsTotal: number; slotsTaken: number }
  health?: any
}) {
  const usd = Number(chainJob?.usdPriceMicro ?? 0n) / 1e6
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/job/[job]', params: { job: job.job } })}
      className="rounded-3xl bg-slate-900 border border-slate-800 p-4 gap-1.5 active:bg-slate-800"
    >
      <View className="flex-row items-center justify-between gap-2">
        {health?.token.image ? (
          <Image source={{ uri: health.token.image }} style={{ width: 28, height: 28, borderRadius: 14 }} />
        ) : null}
        <Text className="font-title text-base text-white flex-1">{job.title}</Text>
        <Text className="font-title text-emerald-400 text-lg">{fmtUsd(usd)}</Text>
      </View>
      <Text className="font-body text-slate-500 text-sm">
        {job.distanceM !== undefined ? `${fmtDistance(job.distanceM)} away · ` : ''}paid in {job.tokenSymbol} ·{' '}
        {chainJob ? `${chainJob.slotsTotal - chainJob.slotsTaken} of ${chainJob.slotsTotal} slots left` : '…'}
      </Text>
      <Text
        className={`text-sm font-semi ${health?.pass ? 'text-emerald-400' : health ? 'text-rose-400' : 'text-slate-400'}`}
      >
        {health?.pass ? 'Token passes CoinGecko checks' : health ? 'Token no longer passes checks' : 'Checking token…'}
      </Text>
    </Pressable>
  )
}
