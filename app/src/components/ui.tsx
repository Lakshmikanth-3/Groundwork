import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ATTRIBUTION } from '../lib/config'
import { formatError } from '../utils/format-error'

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets()
  if (!scroll) return <View className="flex-1 bg-stone-50 dark:bg-stone-950">{children}</View>
  return (
    <ScrollView
      className="flex-1 bg-stone-50 dark:bg-stone-950"
      contentContainerClassName="px-5 gap-4"
      contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 32 }}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  )
}

export function Card({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'good' | 'bad' | 'warn' }) {
  const toneClass = {
    plain: 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900',
    good: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950',
    bad: 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950',
    warn: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950',
  }[tone]
  return <View className={`rounded-2xl border p-4 gap-2 ${toneClass}`}>{children}</View>
}

export function H1({ children }: { children: ReactNode }) {
  return <Text className="text-2xl font-extrabold text-stone-900 dark:text-white tracking-tight">{children}</Text>
}
export function H2({ children }: { children: ReactNode }) {
  return <Text className="text-lg font-bold text-stone-900 dark:text-white">{children}</Text>
}
export function P({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <Text className={muted ? 'text-sm text-stone-500 dark:text-stone-400' : 'text-base text-stone-800 dark:text-stone-200'}>
      {children}
    </Text>
  )
}

export function Button({
  label,
  onPress,
  busy,
  disabled,
  kind = 'primary',
}: {
  label: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
  kind?: 'primary' | 'secondary' | 'danger'
}) {
  const cls = {
    primary: 'bg-emerald-700 active:bg-emerald-800',
    secondary: 'bg-stone-200 dark:bg-stone-800 active:bg-stone-300',
    danger: 'bg-red-600 active:bg-red-700',
  }[kind]
  const text = kind === 'secondary' ? 'text-stone-900 dark:text-white' : 'text-white'
  const off = busy || disabled
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      className={`rounded-xl px-5 py-3.5 items-center flex-row justify-center gap-2 ${cls} ${off ? 'opacity-50' : ''}`}
    >
      {busy ? <ActivityIndicator color={kind === 'secondary' ? undefined : 'white'} /> : null}
      <Text className={`font-bold text-base ${text}`}>{label}</Text>
    </Pressable>
  )
}

export function Attribution() {
  return <Text className="text-xs text-stone-400 text-center">{ATTRIBUTION}</Text>
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return <Text className="text-red-600 dark:text-red-400 text-sm">{formatError(error)}</Text>
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text className="text-stone-500 dark:text-stone-400 text-sm">{label}</Text>
      <Text className="text-stone-900 dark:text-white text-sm font-semibold text-right flex-shrink">{value}</Text>
    </View>
  )
}
