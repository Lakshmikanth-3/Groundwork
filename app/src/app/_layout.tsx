import '../global.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { AppIdentity, createSolanaDevnet, MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { NetworkProvider } from '../features/network/network-provider'

// The Groundwork program is deployed on devnet.
const networks = [createSolanaDevnet()]
export const identity: AppIdentity = { name: 'Groundwork' }
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })

export default function Layout() {
  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider
        networks={networks}
        render={({ selectedNetwork }) => (
          <MobileWalletProvider cluster={selectedNetwork} identity={identity}>
            <Stack screenOptions={{ headerShadowVisible: false }}>
              <Stack.Screen name="index" options={{ title: 'Groundwork' }} />
              <Stack.Screen name="check" options={{ title: 'Token health' }} />
              <Stack.Screen name="post" options={{ title: 'Post a job' }} />
              <Stack.Screen name="work" options={{ title: 'Jobs near you' }} />
              <Stack.Screen name="poster" options={{ title: 'My jobs' }} />
              <Stack.Screen name="job/[job]" options={{ title: 'Job' }} />
              <Stack.Screen name="capture" options={{ title: 'Proof photo', headerShown: false }} />
            </Stack>
            <StatusBar style="auto" />
          </MobileWalletProvider>
        )}
      />
    </QueryClientProvider>
  )
}
