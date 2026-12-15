import { useMutation, useQuery } from '@tanstack/react-query'
import { openURL } from 'expo-linking'
import { router } from 'expo-router'
import { Image, Platform, Pressable, Text, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ClaimStatus, GROUNDWORK_PROGRAM_ADDRESS } from '@project/anchor'
import { AppAddressLink } from '../../components/app-address-link'
import { Attribution, Button, Card, ErrorText, Pill, Screen } from '../../components/ui'
import { useBalanceQuery } from '../../features/account/data-access/use-balance-query'
import { useNetwork } from '../../features/network/use-network'
import { api } from '../../lib/api'
import { fmtUsd, fromBaseUnits } from '../../lib/chain'
import { IS_MAINNET, NETWORK_LABEL } from '../../lib/config'
import { useMyClaims } from '../../lib/use-jobs'

const STEPS = [
  ['Check', 'The token must pass a safety check.'],
  ['Post', 'Set pay in dollars and drop a pin.'],
  ['Do', 'Go there and take a photo in the app.'],
  ['Pay', 'Approval sends tokens at the live price.'],
]

const STATUS: Record<ClaimStatus, { label: string; tone: 'good' | 'warn' | 'bad' | 'info' }> = {
  [ClaimStatus.Accepted]: { label: 'To do', tone: 'info' },
  [ClaimStatus.Submitted]: { label: 'In review', tone: 'warn' },
  [ClaimStatus.Approved]: { label: 'Approved', tone: 'warn' },
  [ClaimStatus.Disputed]: { label: 'Disputed', tone: 'bad' },
  [ClaimStatus.Paid]: { label: 'Paid', tone: 'good' },
  [ClaimStatus.UnderReview]: { label: 'Dispute review', tone: 'warn' },
  [ClaimStatus.Rejected]: { label: 'Rejected', tone: 'bad' },
}

export default function Home() {
  const { account, connect, disconnect } = useMobileWallet()
  const insets = useSafeAreaInsets()
  const { getFaucetUrl } = useNetwork()
  const balance = useBalanceQuery()
  const wallet = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn() })
  const faucet = useMutation({ mutationFn: () => api.faucet(account!.address), onSuccess: () => balance.refetch() })
  const claims = useMyClaims(account?.address)
  const titles = useQuery({ enabled: !!claims.data?.length, queryKey: ['job-titles'], queryFn: async () => (await api.jobs({})).jobs })

  const list = claims.data ?? []
  const paid = list.filter((x) => x.claim.status === ClaimStatus.Paid)
  // Dollars actually received: after the platform fee, at each payout's own price.
  const earned = paid.reduce((sum, x) => sum + (fromBaseUnits(x.claim.paidTokens, x.job.decimals) * Number(x.claim.paidPriceE12)) / 1e12, 0)
  const seeker = useQuery({ enabled: !!account, queryKey: ['seeker', account?.address], queryFn: () => api.seeker(account!.address), staleTime: 600_000 })
  const sol = balance.data === undefined || balance.data === null ? null : Number(balance.data) / 1e9

  return (
    <Screen>
      <View style={{ paddingTop: insets.top }} className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Image source={require('../../../public/logo.png')} style={{ width: 30, height: 30 }} />
          <Text className="font-title text-white text-xl">Groundwork</Text>
        </View>
        <Pill label={NETWORK_LABEL} tone={IS_MAINNET ? 'good' : 'warn'} />
      </View>

      <Animated.View entering={FadeInDown.duration(350)}>
        <Text className="font-display text-white text-5xl leading-[52px] py-4">Real work.{'\n'}Paid in your token.</Text>
      </Animated.View>

      {!account ? (
        <Card>
          {STEPS.map(([title, text], i) => (
            <View key={title} className="flex-row items-center gap-3">
              <Text className="font-num text-emerald-400 text-sm w-6">0{i + 1}</Text>
              <View className="flex-1">
                <Text className="font-semi text-white">{title}</Text>
                <Text className="font-body text-slate-400 text-sm">{text}</Text>
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      {Platform.OS === 'web' ? (
        // Mobile Wallet Adapter needs a wallet app, which a desktop browser cannot open.
        <Animated.View entering={FadeInDown.delay(100).duration(350)} className="gap-3">
          <Card>
            <Text className="font-semi text-white">Browser preview</Text>
            <Text className="font-body text-slate-400 text-sm leading-5">
              Wallets work in the Android app. Here you can look around and run a live safety check on any token.
            </Text>
          </Card>
          <Button label="Check a token" icon="shield-checkmark" onPress={() => router.push('/check')} />
        </Animated.View>
      ) : !account ? (
        <Animated.View entering={FadeInDown.delay(100).duration(350)} className="gap-3">
          <Button label="Connect wallet" icon="wallet" busy={wallet.isPending} onPress={() => wallet.mutate(connect)} />
          <ErrorText error={wallet.error} />
        </Animated.View>
      ) : (
        <>
          <Animated.View entering={FadeInDown.delay(80).duration(350)}>
            <Card>
              <Text className="font-semi text-slate-400 text-sm">Earned</Text>
              <Text className="font-num text-emerald-400 text-4xl">{fmtUsd(earned)}</Text>
              <Text className="font-body text-slate-500 text-sm">
                {paid.length} paid · {list.length - paid.length} open
              </Text>
            </Card>
          </Animated.View>

          <ErrorText error={claims.error} />
          {list.map(({ claim, job }, i) => (
            <Animated.View key={`${claim.job}-${claim.identity}`} entering={FadeInDown.delay(120 + Math.min(i, 6) * 50).duration(300)}>
              <Pressable
                onPress={() => router.push({ pathname: '/job/[job]', params: { job: claim.job } })}
                className="flex-row items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 active:bg-slate-800"
              >
                <View className="flex-1 gap-1">
                  <Text className="font-semi text-white" numberOfLines={1}>
                    {titles.data?.find((t) => t.job === claim.job)?.title ?? 'Job'}
                  </Text>
                  <Pill label={STATUS[claim.status].label} tone={STATUS[claim.status].tone} />
                </View>
                <Text className="font-num text-white">{fmtUsd(Number(job.usdPriceMicro) / 1e6)}</Text>
              </Pressable>
            </Animated.View>
          ))}

          <Card>
            <View className="flex-row items-center justify-between">
              <Text className="font-num text-white text-xl">{sol === null ? '—' : sol.toFixed(3)} SOL</Text>
              <Pressable accessibilityRole="button" onPress={() => wallet.mutate(disconnect)} hitSlop={8}>
                <Text className="font-semi text-slate-500 text-sm">Disconnect</Text>
              </Pressable>
            </View>
            <AppAddressLink address={account.address} label="Wallet" />
            {seeker.data ? (
              <View className="flex-row items-center justify-between gap-2">
                <Text className="font-body text-slate-400 text-sm">Seeker ID</Text>
                <Pill
                  label={seeker.data.verified ? 'VERIFIED SEEKER' : seeker.data.verified === null ? 'COULD NOT CHECK' : 'NO SEEKER TOKEN'}
                  tone={seeker.data.verified ? 'good' : 'info'}
                />
              </View>
            ) : null}
            {!IS_MAINNET ? (
              faucet.data ? (
                <Text className="font-semi text-emerald-300 text-sm">Test tokens sent</Text>
              ) : (
                <Button label="Get test tokens" kind="secondary" icon="water" busy={faucet.isPending} onPress={() => faucet.mutate()} />
              )
            ) : null}
            {faucet.error ? (
              <Text className="font-body text-amber-300 text-xs" onPress={() => void openURL(getFaucetUrl(account.address))}>
                {String((faucet.error as Error).message)} · Open faucet.solana.com
              </Text>
            ) : null}
          </Card>
        </>
      )}

      <View className="items-center gap-2 pt-4">
        <AppAddressLink address={GROUNDWORK_PROGRAM_ADDRESS} label="Program" />
        <Attribution />
      </View>
    </Screen>
  )
}
