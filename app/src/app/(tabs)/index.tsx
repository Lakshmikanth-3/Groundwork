import { useMutation } from '@tanstack/react-query'
import { openURL } from 'expo-linking'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { GROUNDWORK_PROGRAM_ADDRESS } from '@project/anchor'
import { AppAddressLink } from '../../components/app-address-link'
import { Attribution, Button, ErrorText, Icon, type IconName, Pill, Screen } from '../../components/ui'
import { useBalanceQuery } from '../../features/account/data-access/use-balance-query'
import { useNetwork } from '../../features/network/use-network'
import { api } from '../../lib/api'
import { IS_MAINNET, NETWORK_LABEL } from '../../lib/config'
import { colors, gradients } from '../../lib/theme'

const ACTIONS: { title: string; sub: string; icon: IconName; to: '/work' | '/post' | '/poster' | '/check'; colors: readonly [string, string, ...string[]] }[] = [
  { title: 'Find work', sub: 'Paid jobs on the map near you', icon: 'map', to: '/work', colors: gradients.brand },
  { title: 'Post a job', sub: 'Fund a task in your token', icon: 'add-circle', to: '/post', colors: gradients.violet },
  { title: 'My jobs', sub: 'Review proofs and pay', icon: 'briefcase', to: '/poster', colors: gradients.amber },
  { title: 'Check a token', sub: 'CoinGecko safety check', icon: 'shield-checkmark', to: '/check', colors: gradients.sky },
]

export default function Home() {
  const { account, connect, disconnect } = useMobileWallet()
  const balance = useBalanceQuery()
  const insets = useSafeAreaInsets()
  const wallet = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn() })
  const { getFaucetUrl } = useNetwork()
  const faucet = useMutation({ mutationFn: () => api.faucet(account!.address), onSuccess: () => balance.refetch() })
  const sol = balance.data === undefined || balance.data === null ? null : Number(balance.data) / 1e9

  return (
    <Screen>
      <View style={{ paddingTop: insets.top }} />
      <LinearGradient colors={gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 22, gap: 14 }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="w-9 h-9 rounded-xl bg-white/15 items-center justify-center">
              <Icon name="hammer" size={20} />
            </View>
            <Text className="text-white text-xl font-title tracking-tight">Groundwork</Text>
          </View>
          <Pill label={NETWORK_LABEL.toUpperCase()} tone={IS_MAINNET ? 'good' : 'warn'} icon="radio-button-on" />
        </View>
        <Text className="text-white text-[28px] leading-9 font-title tracking-tight">
          Real work.{'\n'}Paid in your community&apos;s token.
        </Text>
        <Text className="font-body text-emerald-100/80 text-sm leading-5">
          Dollar-priced jobs on a map. Prove it with an in-app photo, get paid from a Solana escrow — only in tokens CoinGecko data shows are
          safe and sellable.
        </Text>
      </LinearGradient>

      {!account ? (
        <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 gap-3">
          <View className="flex-row items-center gap-3">
            <View className="w-11 h-11 rounded-2xl bg-emerald-500/15 items-center justify-center">
              <Icon name="wallet" size={22} color={colors.green} />
            </View>
            <View className="flex-1">
              <Text className="text-white font-title text-lg">Connect your wallet</Text>
              <Text className="font-body text-slate-400 text-sm">Sign in your wallet app via Mobile Wallet Adapter</Text>
            </View>
          </View>
          <Button label="Connect wallet" icon="flash" busy={wallet.isPending} onPress={() => wallet.mutate(connect)} />
          <ErrorText error={wallet.error} />
        </View>
      ) : (
        <>
          <View className="rounded-3xl border border-slate-800 bg-slate-900 p-5 gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-slate-400 text-xs font-semi uppercase tracking-wider">Your wallet</Text>
              <Pressable onPress={() => wallet.mutate(disconnect)} hitSlop={8} className="flex-row items-center gap-1">
                <Icon name="log-out-outline" size={14} color={colors.faint} />
                <Text className="text-slate-500 text-xs font-semi">Disconnect</Text>
              </Pressable>
            </View>
            <View className="flex-row items-end gap-2">
              <Text className="text-white text-4xl font-title">{sol === null ? '—' : sol.toFixed(sol < 10 ? 3 : 2)}</Text>
              <Text className="text-emerald-400 text-lg font-title mb-1">SOL</Text>
            </View>
            <AppAddressLink address={account.address} label="Address" />
          </View>

          {!IS_MAINNET ? (
            <View className="rounded-3xl border border-amber-500/30 bg-amber-950/40 p-5 gap-3">
              <View className="flex-row items-center gap-3">
                <View className="w-11 h-11 rounded-2xl bg-amber-500/15 items-center justify-center">
                  <Icon name="flask" size={22} color={colors.amber} />
                </View>
                <View className="flex-1">
                  <Text className="text-white font-title text-base">New on devnet?</Text>
                  <Text className="font-body text-slate-400 text-xs leading-4">Get devnet SOL for fees and a test community token (priced from BONK) to post a job.</Text>
                </View>
              </View>
              {faucet.data ? (
                <View className="flex-row items-center gap-2">
                  <Icon name="checkmark-circle" size={18} color={colors.green} />
                  <Text className="text-emerald-300 text-sm font-semi">Test tokens sent to your wallet</Text>
                </View>
              ) : (
                <Button label="Get test tokens" kind="secondary" icon="water" busy={faucet.isPending} onPress={() => faucet.mutate()} />
              )}
              {faucet.error ? (
                <Text className="font-body text-amber-300 text-xs" onPress={() => void openURL(getFaucetUrl(account.address))}>
                  {String((faucet.error as Error).message)} · tap for faucet.solana.com
                </Text>
              ) : null}
            </View>
          ) : null}
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {ACTIONS.map((a) => (
              <Pressable key={a.to} onPress={() => router.push(a.to)} className="w-[48.5%] active:opacity-80">
                <View className="rounded-3xl border border-slate-800 bg-slate-900 p-4 gap-3 h-36">
                  <LinearGradient colors={a.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={a.icon} size={22} />
                  </LinearGradient>
                  <View className="gap-0.5">
                    <Text className="text-white font-title text-base">{a.title}</Text>
                    <Text className="font-body text-slate-400 text-xs leading-4">{a.sub}</Text>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <View className="rounded-3xl border border-slate-800 p-4 gap-3">
        <Text className="text-slate-400 text-xs font-semi uppercase tracking-wider">How it works</Text>
        {(
          [
            ['shield-checkmark', colors.sky, 'Token passes CoinGecko safety checks'],
            ['lock-closed', colors.violet, 'Poster locks the pay in an on-chain escrow'],
            ['camera', colors.amber, 'Worker proves it with a live in-app photo'],
            ['cash', colors.green, 'Paid in tokens worth the dollar price'],
          ] as const
        ).map(([icon, color, text]) => (
          <View key={text} className="flex-row items-center gap-3">
            <Icon name={icon} size={18} color={color} />
            <Text className="font-body text-slate-300 text-sm flex-1">{text}</Text>
          </View>
        ))}
      </View>

      <View className="items-center gap-2">
        <AppAddressLink address={GROUNDWORK_PROGRAM_ADDRESS} label="Escrow program" />
        <Attribution />
      </View>
    </Screen>
  )
}
