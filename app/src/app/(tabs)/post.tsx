import { useMutation, useQuery } from '@tanstack/react-query'
import * as Location from 'expo-location'
import { router } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { address } from '@solana/kit'
import { findAssociatedTokenPda } from '@solana-program/token'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ProofType, findJobPda, getCreateJobInstructionAsync } from '@project/anchor'
import { HealthCard } from '../../components/health-card'
import { JobMap } from '../../components/job-map'
import { Attribution, Button, Card, Divider, ErrorText, Field, Icon, P, Row, Screen } from '../../components/ui'
import { api } from '../../lib/api'
import { FEE_PERCENT, feeOf, fmtTokens, fmtUsd, geoCommit, getMintInfo, toBaseUnits, workerGets } from '../../lib/chain'
import { TEST_MINT } from '../../lib/config'
import { currentPosition } from '../../lib/location'
import { colors } from '../../lib/theme'
import { useSendInstructions } from '../../lib/use-send-instructions'

const DEADLINES = [
  { label: '1 hour', secs: 3600 },
  { label: '1 day', secs: 86_400 },
  { label: '3 days', secs: 3 * 86_400 },
  { label: '1 week', secs: 7 * 86_400 },
]

const STEPS = ['Token', 'Job', 'Place', 'Review'] as const

export default function Post() {
  const { account, client } = useMobileWallet()
  const send = useSendInstructions()
  const [step, setStep] = useState(0)
  const [mint, setMint] = useState('')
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
      const here = await currentPosition()
      setPin((p) => p ?? { lat: here.coords.latitude, lng: here.coords.longitude })
    })().catch(() => {}) // no fix: the poster long-presses the map instead
  }, [])

  const validMint = mint.trim().length >= 32
  const health = useQuery({
    enabled: validMint,
    queryKey: ['health', mint.trim()],
    queryFn: () => api.health(mint.trim()),
  })
  const usdNum = Number(usd)
  const slotsNum = Math.max(1, Math.min(100, Number(slots) | 0))
  const quote = useQuery({
    enabled: validMint && !!health.data?.pass && usdNum > 0,
    queryKey: ['quote', mint.trim(), usdNum, slotsNum, account?.address],
    queryFn: () => api.quote(mint.trim(), usdNum, slotsNum, account?.address),
  })
  const q = quote.data?.quote

  // What each step needs before moving on.
  const ready = [!!health.data?.pass, title.trim().length >= 4 && usdNum > 0, !!pin, !!account && !!q?.withinCap]
  const canPost = ready.every(Boolean)

  const post = useMutation({
    mutationFn: async () => {
      if (!account || !q || !pin) throw new Error('Missing details')
      const mintAddr = address(mint.trim())
      const { decimals, tokenProgram } = await getMintInfo(client.rpc, mintAddr)
      const tokensPerSlot = toBaseUnits(q.tokensPerSlot, decimals)
      const [posterTokenAccount] = await findAssociatedTokenPda({
        mint: mintAddr,
        owner: account.address,
        tokenProgram,
      })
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
    onSuccess: ({ job }) => {
      // The tab stays mounted, so clear the form for the next job.
      setStep(0)
      setTitle('')
      setDescription('')
      router.push({ pathname: '/job/[job]', params: { job } })
    },
  })

  const markers = useMemo(() => (pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng, label: `$${usd}` }] : []), [pin, usd])

  return (
    <Screen>
      <View className="flex-row gap-2">
        {STEPS.map((name, i) => (
          <Pressable
            key={name}
            className="flex-1 gap-1.5"
            disabled={i > step && !ready.slice(0, i).every(Boolean)}
            onPress={() => setStep(i)}
          >
            <View className={`h-1 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-800'}`} />
            <Text className={`font-semi text-xs ${i === step ? 'text-white' : 'text-slate-500'}`}>{name}</Text>
          </Pressable>
        ))}
      </View>

      {step === 0 ? (
        <>
          <Card>
            <Field
              label="Token mint address"
              value={mint}
              onChange={setMint}
              placeholder="Paste your token’s mint address…"
              mono
            />
            {TEST_MINT && mint !== TEST_MINT ? (
              <Pressable
                onPress={() => setMint(TEST_MINT ?? '')}
                className="self-start flex-row items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1.5"
              >
                <Icon name="flask" size={13} color={colors.amber} />
                <Text className="text-amber-300 text-xs font-title">Use the devnet test token</Text>
              </Pressable>
            ) : null}
            {health.isFetching ? (
              <View className="flex-row items-center gap-2">
                <Icon name="sync" size={14} color={colors.sky} />
                <P muted>Checking token…</P>
              </View>
            ) : null}
            <ErrorText error={health.error} />
          </Card>
          {health.data ? <HealthCard health={health.data} /> : null}
        </>
      ) : null}
      {step === 1 ? (
        <Card>
          <Field label="Title" value={title} onChange={setTitle} placeholder="Put up 10 posters near the café…" />
          <Field
            label="What to do"
            value={description}
            onChange={setDescription}
            placeholder="Details, and what the photo should show…"
            multiline
          />
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Field label="Pay per worker (USD)" value={usd} onChange={setUsd} numeric />
            </View>
            <View className="flex-1">
              <Field label="Workers" value={slots} onChange={setSlots} numeric />
            </View>
          </View>
          <Text className="text-xs font-semi uppercase tracking-wider text-slate-400">Deadline</Text>
          <View className="flex-row flex-wrap gap-2">
            {DEADLINES.map((d) => (
              <Pressable
                key={d.label}
                onPress={() => setDeadline(d)}
                className={`px-4 py-2 rounded-full border ${d === deadline ? 'bg-emerald-500 border-emerald-400' : 'bg-slate-950 border-slate-700'}`}
              >
                <Text className={d === deadline ? 'text-black font-title' : 'text-slate-300 font-semi'}>{d.label}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
      {step === 2 ? (
        <Card>
          <P muted>Zoom in, then long-press the map to set the pin.</P>
          <View className="h-64 rounded-2xl overflow-hidden border border-slate-800">
            <JobMap markers={markers} center={pin} onLongPress={(lat, lng) => setPin({ lat, lng })} onLocated={(lat, lng) => setPin({ lat, lng })} />
          </View>
          <Field label="Radius (metres)" value={radius} onChange={setRadius} numeric />
        </Card>
      ) : null}
      {step === 3 && health.data ? (
        <Card tone={q && !q.withinCap ? 'bad' : quote.data?.concentration.warn ? 'warn' : 'plain'}>
          {quote.isFetching ? <P muted>Getting live price…</P> : null}
          <ErrorText error={quote.error} />
          {q ? (
            <>
              <View className="rounded-2xl bg-slate-950 border border-slate-800 p-4 gap-1">
                <Text className="text-slate-400 text-xs font-semi uppercase tracking-wider">Pay per worker</Text>
                <Text className="text-white text-3xl font-title">{fmtUsd(q.usd)}</Text>
                <Text className="text-emerald-400 font-semi">
                  = {fmtTokens(q.tokensPerSlot)} {health.data.token.symbol} · sellable for {fmtUsd(q.sellableForUsd)}
                </Text>
              </View>
              <Row label="Worker receives" value={fmtUsd(workerGets(q.usd))} />
              <Row label={`Platform fee (${FEE_PERCENT}%)`} value={fmtUsd(feeOf(q.usd))} />
              <Row label="Live price" value={fmtUsd(q.priceUsd, q.priceUsd < 0.01 ? 8 : 4)} />
              <Row label="Volatility buffer" value={`${Math.round(q.buffer * 100)}%`} />
              <Row
                label={`Escrow deposit (${slotsNum} × slot)`}
                value={`${fmtTokens(q.totalTokens)} ${health.data.token.symbol ?? ''}`}
              />
              <Row label="Max safe payout (≈2% price impact)" value={fmtUsd(q.maxPayoutUsd)} />
              {!q.withinCap ? (
                <ErrorText error="This pay is more than the pool can absorb. Lower it or split it across more workers." />
              ) : null}
              {quote.data?.concentration.warn ? (
                <View className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Icon name="warning" size={16} color={colors.amber} />
                    <Text className="font-title text-amber-300 flex-1">{quote.data.concentration.message}</Text>
                  </View>
                  {quote.data.concentration.reasons.map((r) => (
                    <Text key={r} className="font-body text-sm text-amber-200/80">
                      • {r}
                    </Text>
                  ))}
                </View>
              ) : null}
              <Divider />
              <P muted>Unused tokens return to you at payout.</P>
              <Attribution />
            </>
          ) : null}
        </Card>
      ) : null}

      <View className="flex-row gap-3">
        {step > 0 ? (
          <View className="flex-1">
            <Button label="Back" kind="secondary" onPress={() => setStep(step - 1)} />
          </View>
        ) : null}
        <View className="flex-[2]">
          {step < 3 ? (
            <Button label="Next" disabled={!ready[step]} onPress={() => setStep(step + 1)} />
          ) : (
            <Button
              label="Sign and post"
              icon="lock-closed"
              busy={post.isPending}
              disabled={!canPost}
              onPress={() => post.mutate()}
            />
          )}
        </View>
      </View>
      {step === 3 && !account ? <P muted>Connect a wallet on Home to post.</P> : null}
      <ErrorText error={post.error} />
    </Screen>
  )
}
