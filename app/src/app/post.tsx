import { useMutation, useQuery } from '@tanstack/react-query'
import * as Location from 'expo-location'
import { router } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { address } from '@solana/kit'
import { findAssociatedTokenPda } from '@solana-program/token'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ProofType, findJobPda, getCreateJobInstructionAsync } from '@project/anchor'
import { HealthCard } from '../components/health-card'
import { JobMap } from '../components/job-map'
import { Attribution, Button, Card, ErrorText, H2, P, Row, Screen } from '../components/ui'
import { api } from '../lib/api'
import { fmtTokens, fmtUsd, geoCommit, getMintInfo, toBaseUnits } from '../lib/chain'
import { DEMO_MINT } from '../lib/config'
import { useSendInstructions } from '../lib/use-send-instructions'

const DEADLINES = [
  { label: '1 hour', secs: 3600 },
  { label: '1 day', secs: 86_400 },
  { label: '3 days', secs: 3 * 86_400 },
  { label: '1 week', secs: 7 * 86_400 },
]

export default function Post() {
  const { account, client } = useMobileWallet()
  const send = useSendInstructions()
  const [mint, setMint] = useState(DEMO_MINT ?? '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [usd, setUsd] = useState('15')
  const [slots, setSlots] = useState('1')
  const [radius, setRadius] = useState('150')
  const [deadline, setDeadline] = useState(DEADLINES[1])
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)

  useEffect(() => {
    ;(async () => {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') return
      const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      setPin((p) => p ?? { lat: here.coords.latitude, lng: here.coords.longitude })
    })()
  }, [])

  const validMint = mint.trim().length >= 32
  const health = useQuery({ enabled: validMint, queryKey: ['health', mint.trim()], queryFn: () => api.health(mint.trim()) })
  const usdNum = Number(usd)
  const slotsNum = Math.max(1, Math.min(100, Number(slots) | 0))
  const quote = useQuery({
    enabled: validMint && !!health.data?.pass && usdNum > 0,
    queryKey: ['quote', mint.trim(), usdNum, slotsNum, account?.address],
    queryFn: () => api.quote(mint.trim(), usdNum, slotsNum, account?.address),
  })
  const q = quote.data?.quote

  const canPost = !!account && !!health.data?.pass && !!q?.withinCap && !!pin && title.trim().length >= 4

  const post = useMutation({
    mutationFn: async () => {
      if (!account || !q || !pin) throw new Error('Missing details')
      const mintAddr = address(mint.trim())
      const { decimals, tokenProgram } = await getMintInfo(client.rpc, mintAddr)
      const tokensPerSlot = toBaseUnits(q.tokensPerSlot, decimals)
      const [posterTokenAccount] = await findAssociatedTokenPda({ mint: mintAddr, owner: account.address, tokenProgram })
      const jobId = BigInt(Date.now())
      const [job] = await findJobPda({ poster: account.address, jobId })
      const geo = await geoCommit(pin.lat, pin.lng)
      const signature = await send(async (poster) => [
        await getCreateJobInstructionAsync({
          poster,
          mint: mintAddr,
          posterTokenAccount,
          job,
          tokenProgram,
          jobId,
          usdPriceMicro: BigInt(Math.round(usdNum * 1e6)),
          tokensPerSlot,
          slots: slotsNum,
          deadline: BigInt(Math.floor(Date.now() / 1000) + deadline.secs),
          geoCommit: geo.commit,
          proofType: ProofType.PhotoWithCode,
        }),
      ])
      await api.saveJob({
        job,
        title: title.trim(),
        description: description.trim(),
        lat: pin.lat,
        lng: pin.lng,
        radiusM: Number(radius) || 150,
        geohash: geo.geohash,
        geoSalt: geo.salt,
        tokenSymbol: health.data?.token.symbol ?? '',
      })
      return { job, signature }
    },
    onSuccess: ({ job }) => router.replace({ pathname: '/job/[job]', params: { job } }),
  })

  const markers = useMemo(() => (pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng, label: `$${usd}` }] : []), [pin, usd])

  return (
    <Screen>
      <Card>
        <H2>1 · Your community token</H2>
        <TextInput
          value={mint}
          onChangeText={setMint}
          placeholder="Token mint address (devnet)"
          autoCapitalize="none"
          autoCorrect={false}
          className="border border-stone-300 dark:border-stone-700 rounded-xl px-3 py-3 text-stone-900 dark:text-white"
          placeholderTextColor="#a8a29e"
        />
        {health.isFetching ? <P muted>Checking the token with CoinGecko…</P> : null}
        <ErrorText error={health.error} />
      </Card>
      {health.data ? <HealthCard health={health.data} /> : null}

      {health.data?.pass ? (
        <>
          <Card>
            <H2>2 · The job</H2>
            <Field label="Title" value={title} onChange={setTitle} placeholder="Put up 10 posters near the café" />
            <Field label="What to do" value={description} onChange={setDescription} placeholder="Details, what the photo should show" multiline />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Field label="Pay per worker (USD)" value={usd} onChange={setUsd} numeric />
              </View>
              <View className="flex-1">
                <Field label="Workers" value={slots} onChange={setSlots} numeric />
              </View>
            </View>
            <Text className="text-sm text-stone-500">Deadline</Text>
            <View className="flex-row flex-wrap gap-2">
              {DEADLINES.map((d) => (
                <Pressable
                  key={d.label}
                  onPress={() => setDeadline(d)}
                  className={`px-3 py-2 rounded-full ${d === deadline ? 'bg-emerald-700' : 'bg-stone-200 dark:bg-stone-800'}`}
                >
                  <Text className={d === deadline ? 'text-white font-semibold' : 'text-stone-800 dark:text-stone-200'}>{d.label}</Text>
                </Pressable>
              ))}
            </View>
          </Card>

          <Card>
            <H2>3 · Where</H2>
            <P muted>Long-press the map to move the pin. Proof photos must be taken within the radius.</P>
            <View className="h-64 rounded-xl overflow-hidden">
              <JobMap markers={markers} center={pin} onLongPress={(lat, lng) => setPin({ lat, lng })} />
            </View>
            <Field label="Radius (metres)" value={radius} onChange={setRadius} numeric />
          </Card>

          <Card tone={q && !q.withinCap ? 'bad' : quote.data?.concentration.warn ? 'warn' : 'plain'}>
            <H2>4 · Cost preview</H2>
            {quote.isFetching ? <P muted>Pricing with live CoinGecko data…</P> : null}
            <ErrorText error={quote.error} />
            {q ? (
              <>
                <Text className="text-lg font-bold text-stone-900 dark:text-white">
                  {fmtUsd(q.usd)} = {fmtTokens(q.tokensPerSlot)} {health.data.token.symbol} incl. {Math.round(q.buffer * 100)}%
                  volatility buffer · sellable for {fmtUsd(q.sellableForUsd)}
                </Text>
                <Row label="Live price" value={fmtUsd(q.priceUsd, q.priceUsd < 0.01 ? 8 : 4)} />
                <Row label={`Escrow deposit (${slotsNum} × slot)`} value={`${fmtTokens(q.totalTokens)} ${health.data.token.symbol ?? ''}`} />
                <Row label="Max safe payout (≈2% price impact)" value={fmtUsd(q.maxPayoutUsd)} />
                {!q.withinCap ? <P>This pay is more than the pool can absorb. Lower it or split it across more workers.</P> : null}
                {quote.data?.concentration.warn ? (
                  <View>
                    <Text className="font-bold text-amber-800 dark:text-amber-300">⚠ {quote.data.concentration.message}</Text>
                    {quote.data.concentration.reasons.map((r) => (
                      <Text key={r} className="text-sm text-amber-800 dark:text-amber-300">
                        • {r}
                      </Text>
                    ))}
                  </View>
                ) : null}
                <P muted>Workers are paid tokens worth the dollar price at payout; anything left returns to you.</P>
                <Attribution />
              </>
            ) : null}
          </Card>

          <Button label="Sign deposit and post" busy={post.isPending} disabled={!canPost} onPress={() => post.mutate()} />
          <ErrorText error={post.error} />
        </>
      ) : null}
    </Screen>
  )
}

function Field(props: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  numeric?: boolean
  multiline?: boolean
}) {
  return (
    <View className="gap-1">
      <Text className="text-sm text-stone-500">{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor="#a8a29e"
        keyboardType={props.numeric ? 'decimal-pad' : 'default'}
        multiline={props.multiline}
        className="border border-stone-300 dark:border-stone-700 rounded-xl px-3 py-3 text-stone-900 dark:text-white"
      />
    </View>
  )
}
