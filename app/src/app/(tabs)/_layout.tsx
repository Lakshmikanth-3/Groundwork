import { Tabs } from 'expo-router/js-tabs'
import { Icon, type IconName } from '../../components/ui'
import { colors } from '../../lib/theme'

const TABS: { name: string; title: string; icon: IconName; header: boolean }[] = [
  { name: 'index', title: 'Home', icon: 'home', header: false },
  { name: 'work', title: 'Work', icon: 'map', header: true },
  { name: 'post', title: 'Post', icon: 'add-circle', header: true },
  { name: 'poster', title: 'My jobs', icon: 'briefcase', header: true },
  { name: 'check', title: 'Check', icon: 'shield-checkmark', header: true },
]

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: 'BricolageGrotesque_700Bold' },
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontFamily: 'SpaceGrotesk_600SemiBold' },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, headerShown: t.header, tabBarIcon: ({ color, size }) => <Icon name={t.icon} color={String(color)} size={size} /> }}
        />
      ))}
    </Tabs>
  )
}
