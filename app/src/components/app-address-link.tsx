import * as Clipboard from 'expo-clipboard'
import { openURL } from 'expo-linking'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useNetwork } from '../features/network/use-network'
import { colors } from '../lib/theme'
import { ellipsify } from '../utils/ellipsify'
import { Icon } from './ui'

// A labeled address with an explorer link and a copy button. Tapping the address also copies it.
export function AppAddressLink({ address, label }: { address: string; label: string }) {
  const { getExplorerUrl } = useNetwork()
  const [copied, setCopied] = useState(false)

  async function copy() {
    await Clipboard.setStringAsync(address)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <View className="flex-row items-center gap-2">
      <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${label} address`} onPress={() => void copy()} className="flex-row items-center gap-1.5 rounded-full bg-slate-800/80 px-3 py-1.5">
        <Text className="font-body text-slate-400 text-xs">{label}</Text>
        <Text className="text-white text-xs font-num font-semi">{ellipsify(address)}</Text>
        <Icon name={copied ? 'checkmark' : 'copy-outline'} size={13} color={copied ? colors.green : colors.muted} />
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${label} on Solana Explorer`} onPress={() => void openURL(getExplorerUrl(`address/${address}`))} hitSlop={8} className="rounded-full bg-slate-800/80 p-1.5">
        <Icon name="open-outline" size={14} color={colors.sky} />
      </Pressable>
    </View>
  )
}
