import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { friendlyTime, HOUR, type Lang, type RentalView } from '@ckasa/core';
import { api, hasToken } from './server.ts';

const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
}

/**
 * Asked right after the first loan, when "remind me to bring it back" makes sense.
 * With push set up the server sends everything. Without it, the phone reminds by itself.
 */
export async function allowNotices(rental: RentalView, lang: Lang): Promise<void> {
  if (Platform.OS === 'web') return;
  await askForNotices(lang);
  // iPhones drop reminders set before permission was given, so set them now
  await remind(rental, lang);
}

async function askForNotices(lang: Lang): Promise<void> {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('loans', { name: lang === 'zh' ? '借還提醒' : 'Loan reminders', importance: Notifications.AndroidImportance.HIGH, lightColor: '#a63d2f' });
  let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
  if (!granted || !projectId || !Device.isDevice || !hasToken()) return;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.addPush(data);
    await AsyncStorage.setItem('push', data);
  } catch (e) {
    console.warn('push is not set up, reminding from the phone instead', e);
  }
}

export async function forgetPush(): Promise<void> {
  const token = await AsyncStorage.getItem('push');
  if (!token) return;
  await AsyncStorage.removeItem('push');
  await api.removePush(token).catch(() => {});
}

/** The phone's own reminders: two hours before it is due, and the morning after if it is still out. */
export async function remind(r: RentalView | null, lang: Lang): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  if (!r || (await AsyncStorage.getItem('push'))) return;
  const zh = lang === 'zh';
  const due = friendlyTime(r.dueAt, lang, r.dueAt);
  const at = (when: number, title: string, body: string) => when > Date.now() && Notifications.scheduleNotificationAsync({
    content: { title, body, data: { url: '/me' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'loans' },
  }).catch(() => {});
  await at(r.dueAt - 2 * HOUR, zh ? '記得還傘' : 'Umbrella due soon', zh ? `你借的傘 ${due} 前還，任何一站都可以。` : `Return your umbrella by ${due}. Any station will take it.`);
  await at(r.dueAt + 15 * HOUR, zh ? '雨傘逾期了' : 'Umbrella overdue', zh ? '你借的傘還沒還。掛進任何一站的空格，再嗶學生證就好。' : 'Your umbrella is still out. Hang it in any free slot, then tap your card.');
}
