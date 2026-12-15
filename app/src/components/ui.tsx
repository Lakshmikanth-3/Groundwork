import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { openURL } from 'expo-linking'
import type { ComponentProps, ReactNode } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ATTRIBUTION, ATTRIBUTION_URL } from '../lib/config'
import { colors, gradients } from '../lib/theme'
import { formatError } from '../utils/format-error'

export type IconName = ComponentProps<typeof Ionicons>['name']
export function Icon({ name, size = 18, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />
}

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets()
  // A soft light behind the screen is what makes the translucent panels read as glass.
  const backdrop = <LinearGradient colors={gradients.screen} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
  if (!scroll)
    return (
      <View className="flex-1 bg-[#050606]">
        {backdrop}
        {children}
      </View>
    )
  return (
    <View className="flex-1 bg-[#050606]">
      {backdrop}
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 gap-4"
        contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  )
}

type Tone = 'plain' | 'good' | 'bad' | 'warn' | 'info'
const toneCard: Record<Tone, string> = {
  plain: 'border-slate-800 bg-slate-900',
  good: 'border-emerald-500/40 bg-emerald-950/60',
  bad: 'border-rose-500/40 bg-rose-950/50',
  warn: 'border-amber-500/40 bg-amber-950/50',
  info: 'border-sky-500/40 bg-sky-950/50',
}

export function Card({ children, tone = 'plain' }: { children: ReactNode; tone?: Tone }) {
  return <View className={`rounded-3xl border p-5 gap-3 ${toneCard[tone]}`}>{children}</View>
}

export function H1({ children }: { children: ReactNode }) {
  return <Text className="text-3xl font-title text-white tracking-tight leading-9">{children}</Text>
}
export function H2({ children }: { children: ReactNode }) {
  return <Text className="text-lg font-title text-white">{children}</Text>
}
export function P({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text className={muted ? 'font-body text-sm text-slate-400 leading-5' : 'font-body text-base text-slate-200 leading-6'}>{children}</Text>
}

type Kind = 'primary' | 'secondary' | 'danger' | 'ghost'
export function Button({
  label,
  onPress,
  busy,
  disabled,
  kind = 'primary',
  icon,
}: {
  label: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
  kind?: Kind
  icon?: IconName
}) {
  const off = busy || disabled
  // The primary button is white, so its contents are dark.
  const ink = kind === 'primary' ? colors.bg : colors.text
  const inner = (
    <View className="px-5 py-4 items-center flex-row justify-center gap-2">
      {busy ? <ActivityIndicator color={ink} /> : icon ? <Icon name={icon} size={18} color={ink} /> : null}
      <Text className="font-num text-xs uppercase tracking-widest" style={{ color: ink }}>
        {label}
      </Text>
    </View>
  )
  if (kind === 'primary' || kind === 'danger') {
    return (
      <Pressable accessibilityRole="button" disabled={off} onPress={onPress} className={`rounded-full overflow-hidden active:opacity-80 ${off ? 'opacity-40' : ''}`}>
        <LinearGradient colors={kind === 'primary' ? gradients.brand : gradients.danger} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          {inner}
        </LinearGradient>
      </Pressable>
    )
  }
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      className={`rounded-full ${kind === 'secondary' ? 'bg-slate-800 border border-slate-700' : 'border border-slate-700'} active:bg-slate-700 ${off ? 'opacity-40' : ''}`}
    >
      {inner}
    </Pressable>
  )
}

/** Small rounded label, e.g. a status or the network name. */
export function Pill({ label, tone = 'plain', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const cls: Record<Tone, [string, string]> = {
    plain: ['bg-slate-800', colors.muted],
    good: ['bg-emerald-500/15', colors.green],
    bad: ['bg-rose-500/15', colors.rose],
    warn: ['bg-amber-500/15', colors.amber],
    info: ['bg-sky-500/15', colors.sky],
  }
  const [bg, fg] = cls[tone]
  return (
    <View className={`flex-row items-center gap-1 self-start px-3 py-1 rounded-full ${bg}`}>
      {icon ? <Icon name={icon} size={12} color={fg} /> : null}
      <Text style={{ color: fg }} className="text-xs font-title tracking-wide">
        {label}
      </Text>
    </View>
  )
}

/** A big number with a caption, for dashboards. */
export function Stat({ label, value, color = colors.text }: { label: string; value: ReactNode; color?: string }) {
  return (
    <View className="flex-1 rounded-2xl bg-slate-800/60 border border-slate-800 p-3 gap-1">
      <Text style={{ color }} className="text-xl font-num">
        {value}
      </Text>
      <Text className="font-body text-xs text-slate-400">{label}</Text>
    </View>
  )
}

export function Field(props: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  numeric?: boolean
  multiline?: boolean
  mono?: boolean
}) {
  return (
    <View className="gap-1.5">
      <Text className="text-xs font-semi uppercase tracking-wider text-slate-400">{props.label}</Text>
      <TextInput
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor={colors.faint}
        keyboardType={props.numeric ? 'decimal-pad' : 'default'}
        autoCapitalize={props.mono ? 'none' : 'sentences'}
        autoCorrect={!props.mono}
        multiline={props.multiline}
        className={`font-body rounded-2xl bg-slate-950 border border-slate-700 px-4 py-3.5 text-white text-base ${props.multiline ? 'min-h-24' : ''}`}
        style={props.multiline ? { textAlignVertical: 'top' } : undefined}
      />
    </View>
  )
}

export function Attribution() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={ATTRIBUTION}
      onPress={() => void openURL(ATTRIBUTION_URL)}
      hitSlop={12}
      className="flex-row items-center justify-center gap-1 self-center"
    >
      <Icon name="pulse" size={12} color={colors.faint} />
      <Text className="font-body text-xs text-slate-400 text-center underline">{ATTRIBUTION}</Text>
    </Pressable>
  )
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <View className="flex-row gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3">
      <Icon name="alert-circle" size={18} color={colors.rose} />
      <Text className="font-body text-rose-300 text-sm flex-1">{formatError(error)}</Text>
    </View>
  )
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View className="flex-row justify-between gap-3 py-0.5">
      <Text className="font-body text-slate-400 text-sm">{label}</Text>
      <Text className="text-white text-sm font-semi text-right flex-shrink">{value}</Text>
    </View>
  )
}

export function Divider() {
  return <View className="h-px bg-slate-800 my-1" />
}
