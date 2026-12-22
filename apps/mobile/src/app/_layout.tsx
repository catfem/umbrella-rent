import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '../lib/session.tsx';
import { useColors } from '../ui/theme.ts';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Screens() {
  const c = useColors();
  const { ready, server } = useSession();
  const [fonts, fontError] = useFonts({
    Head: require('../../assets/fonts/NotoSerifTC-Head.ttf'),
    Num: require('../../assets/fonts/BarlowSemiCondensed_600SemiBold.ttf'),
  });
  const go = ready && (fonts || fontError);
  useEffect(() => { if (go) void SplashScreen.hideAsync().catch(() => {}); }, [go]);
  useEffect(() => { if (go && !server) router.replace('/server'); }, [go, server]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener(() => router.navigate('/me'));
    return () => sub.remove();
  }, []);
  if (!go) return null;
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="s/[station]" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="link/[code]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="u/[label]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="login" options={{ presentation: 'modal' }} />
        <Stack.Screen name="staff" options={{ presentation: 'modal' }} />
        <Stack.Screen name="server" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function Root() {
  return <SafeAreaProvider><SessionProvider><Screens /></SessionProvider></SafeAreaProvider>;
}
