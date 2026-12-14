import '../global.css'

import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque'
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif'
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono'
import { SpaceGrotesk_400Regular, SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk'
import { useFonts } from 'expo-font'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DarkTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Uniwind } from 'uniwind'
import { AppIdentity, createSolanaDevnet, createSolanaMainnet, MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { NetworkProvider } from '../features/network/network-provider'
import { IS_MAINNET, RPC_URL } from '../lib/config'
import { colors } from '../lib/theme'

Uniwind.setTheme('dark')

// One network per build, chosen in app.json `extra.cluster`.
const networks = [
  IS_MAINNET
    ? createSolanaMainnet(RPC_URL ?? 'https://api.mainnet-beta.solana.com')
    : createSolanaDevnet(RPC_URL ? { url: RPC_URL } : undefined),
]
export const identity: AppIdentity = { name: 'Groundwork' }
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } })

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, text: colors.text, border: colors.border, primary: colors.green },
}

export default function Layout() {
  const [loaded, error] = useFonts({
    BricolageGrotesque_700Bold,
    InstrumentSerif_400Regular,
    JetBrainsMono_700Bold,
    SpaceGrotesk_400Regular,
    SpaceGrotesk_600SemiBold,
  })
  if (!loaded && !error) return null

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={theme}>
        <NetworkProvider
          networks={networks}
          render={({ selectedNetwork }) => (
            <MobileWalletProvider cluster={selectedNetwork} identity={identity}>
              <Stack
                screenOptions={{
                  headerShadowVisible: false,
                  headerStyle: { backgroundColor: colors.bg },
                  headerTintColor: colors.text,
                  headerTitleStyle: { fontFamily: 'BricolageGrotesque_700Bold' },
                  contentStyle: { backgroundColor: colors.bg },
                }}
              >
                <Stack.Screen name="index" options={{ headerShown: false }} />
                <Stack.Screen name="check" options={{ title: 'Token health' }} />
                <Stack.Screen name="post" options={{ title: 'Post a job' }} />
                <Stack.Screen name="work" options={{ title: 'Jobs near you' }} />
                <Stack.Screen name="poster" options={{ title: 'My jobs' }} />
                <Stack.Screen name="job/[job]" options={{ title: 'Job' }} />
                <Stack.Screen name="capture" options={{ title: 'Proof photo', headerShown: false }} />
              </Stack>
              <StatusBar style="light" />
            </MobileWalletProvider>
          )}
        />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
