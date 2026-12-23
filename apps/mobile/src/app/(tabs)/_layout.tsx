import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLang, useSession } from '../../lib/session.tsx';
import { Icon } from '../../ui/art.tsx';
import { brand, useColors } from '../../ui/theme.ts';

export default function TabsLayout() {
  const c = useColors();
  const { t } = useLang();
  const { me } = useSession();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: c.brickText, tabBarInactiveTintColor: c.soft,
      tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 62 + bottom, paddingTop: 5 }, tabBarLabelStyle: { fontSize: 12, lineHeight: 17, fontWeight: '600' }, sceneStyle: { backgroundColor: c.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: t('傘站', 'Stations'), tabBarIcon: ({ color }) => <Icon name="rain" size={26} color={String(color)} /> }} />
      <Tabs.Screen name="scan" options={{ title: t('借傘', 'Borrow'), tabBarIcon: ({ color }) => <Icon name="qr" size={26} color={String(color)} /> }} />
      <Tabs.Screen name="me" options={{ title: t('我的', 'Mine'), tabBarIcon: ({ color }) => <Icon name="user" size={26} color={String(color)} />, ...(me?.active ? { tabBarBadge: '', tabBarBadgeStyle: { backgroundColor: me.active.overdue ? brand.brick : brand.go, minWidth: 10, height: 10, borderRadius: 5, marginTop: 4 } } : {}) }} />
    </Tabs>
  );
}
