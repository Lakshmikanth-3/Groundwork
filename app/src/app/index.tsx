import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { openURL } from 'expo-linking'
import { Text, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { GROUNDWORK_PROGRAM_ADDRESS } from '@project/anchor'
import { AppAddressLink } from '../components/app-address-link'
import { Button, Card, ErrorText, H1, H2, P, Screen } from '../components/ui'
import { useBalanceQuery } from '../features/account/data-access/use-balance-query'
import { useNetwork } from '../features/network/use-network'
import { api } from '../lib/api'

export default function Home() {
  const { account, connect, disconnect } = useMobileWallet()
  const { getFaucetUrl } = useNetwork()
  const balance = useBalanceQuery()
  const wallet = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn() })
  const faucet = useMutation({
    mutationFn: () => api.faucet(account!.address),
    onSuccess: () => balance.refetch(),
  })

  return (
    <Screen>
      <View className="gap-2 pt-2">
        <H1>Paid real-world work, in your community&apos;s token</H1>
        <P muted>
          Communities post dollar-priced jobs on a map. You do them, prove it with an in-app photo, and get paid from a
          Solana escrow — only for tokens that CoinGecko data shows are safe and sellable.
        </P>
      </View>

      {!account ? (
        <Card>
          <H2>Connect your wallet</H2>
          <P muted>Signing happens in your wallet app through Mobile Wallet Adapter. Groundwork runs on devnet.</P>
          <Button label="Connect wallet" busy={wallet.isPending} onPress={() => wallet.mutate(connect)} />
          <ErrorText error={wallet.error} />
        </Card>
      ) : (
        <>
          <View className="gap-3">
            <Button label="Find work nearby" onPress={() => router.push('/work')} />
            <Button label="Post a job" kind="secondary" onPress={() => router.push('/post')} />
            <Button label="My posted jobs" kind="secondary" onPress={() => router.push('/poster')} />
            <Button label="Check any token" kind="secondary" onPress={() => router.push('/check')} />
          </View>

          <Card>
            <AppAddressLink address={account.address} label="Wallet" />
            <Text className="text-stone-600 dark:text-stone-400">
              {balance.data === undefined || balance.data === null
                ? 'Balance …'
                : `${(Number(balance.data) / 1e9).toFixed(3)} devnet SOL`}
            </Text>
            <P muted>New here? Get devnet SOL for fees and demo community tokens to post jobs with.</P>
            <Button label="Get demo funds" kind="secondary" busy={faucet.isPending} onPress={() => faucet.mutate()} />
            {faucet.data ? <Text className="text-emerald-700 text-sm">Demo funds sent.</Text> : null}
            {faucet.error ? (
              <Text className="text-sm text-amber-700" onPress={() => void openURL(getFaucetUrl(account.address))}>
                {String((faucet.error as Error).message)} — or use faucet.solana.com (tap)
              </Text>
            ) : null}
            <Button label="Disconnect" kind="secondary" onPress={() => wallet.mutate(disconnect)} />
          </Card>
        </>
      )}
      <View className="items-center">
        <AppAddressLink address={GROUNDWORK_PROGRAM_ADDRESS} label="Program (devnet)" />
      </View>
    </Screen>
  )
}
