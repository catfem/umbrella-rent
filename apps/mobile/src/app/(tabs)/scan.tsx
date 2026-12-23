import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { readLink } from '@ckasa/core';
import { nfcReady, readTag } from '../../lib/nfc.ts';
import { serverUrl } from '../../lib/server.ts';
import { buzz, useLang } from '../../lib/session.tsx';
import { Btn, Problem, T } from '../../ui/kit.tsx';

/** Where a scanned code or a tapped sticker leads, or false if it isn't one of ours. */
export function follow(url: string): boolean {
  const link = readLink(url, serverUrl() ?? '');
  if (!link) return false;
  if (link.to === 'link') router.push({ pathname: '/link/[code]', params: { code: link.code } });
  else if (link.to === 'umbrella') router.push({ pathname: '/u/[label]', params: { label: link.label } });
  else {
    const params = Object.fromEntries(new URL(url).searchParams) as Record<string, string>;
    router.push({ pathname: '/s/[station]', params: { station: link.station ?? '', ...params } });
  }
  return true;
}

export default function Scan() {
  const { t } = useLang();
  const [permission, ask] = useCameraPermissions();
  const [on, setOn] = useState(false);
  const [torch, setTorch] = useState(false);
  const [nfc, setNfc] = useState(false);
  const [wrong, setWrong] = useState(false);
  const last = useRef({ url: '', at: 0 });

  // The camera only runs while you are looking at it
  useFocusEffect(useCallback(() => {
    setOn(true);
    setWrong(false);
    last.current = { url: '', at: 0 };
    return () => { setOn(false); setTorch(false); };
  }, []));
  useEffect(() => { void nfcReady().then(setNfc); }, []);

  const seen = (url: string) => {
    if (last.current.url === url && Date.now() - last.current.at < 4000) return;
    last.current = { url, at: Date.now() };
    const ok = follow(url);
    buzz(ok ? 'good' : 'bad');
    setWrong(!ok);
  };
  const tap = async () => {
    const tag = await readTag(t('把手機靠近站點上的感應貼紙', 'Hold your phone near the sticker on the station'));
    if (tag?.url) seen(tag.url);
    else if (tag) setWrong(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#0c2027' }}>
      {permission?.granted && on && <CameraView style={{ position: 'absolute', inset: 0 }} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(e) => seen(e.data)} />}
      <SafeAreaView edges={['top']} style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ padding: 22, paddingBottom: 26, backgroundColor: '#0c2027d9', gap: 6 }}>
          <T kind="title" color="#fff">{t('掃描站點螢幕', 'Scan the station screen')}</T>
          <T color="#fff">{t('對準 QR code 就會自動讀取。也可以直接在站點嗶學生證。', 'Point at the QR code and it reads by itself. Tapping your student card at the station works too.')}</T>
        </View>
        {permission?.granted && (
          <View style={{ alignSelf: 'center', width: 250, height: 250 }} pointerEvents="none">
            {([['top', 'left'], ['top', 'right'], ['bottom', 'left'], ['bottom', 'right']] as const).map(([v, h]) => (
              <View key={v + h} style={{ position: 'absolute', [v]: 0, [h]: 0, width: 54, height: 54, borderColor: '#5dffb4', [`border${v === 'top' ? 'Top' : 'Bottom'}Width`]: 5, [`border${h === 'left' ? 'Left' : 'Right'}Width`]: 5, [`border${v === 'top' ? 'Top' : 'Bottom'}${h === 'left' ? 'Left' : 'Right'}Radius`]: 20 }} />
            ))}
          </View>
        )}
        <View style={{ padding: 20, gap: 12, backgroundColor: '#0c2027d9' }}>
          {wrong && <Problem text={t('這不是傘站的 QR code。', "That isn't one of our codes.")} />}
          {permission && !permission.granted && (
            <>
              <T color="#fff">{t('需要相機才能掃描。畫面只用來讀 QR code，不會拍照或上傳。', 'Scanning needs the camera. It only reads the code, and nothing is recorded or sent.')}</T>
              <Btn icon="qr" label={permission.canAskAgain ? t('開啟相機', 'Turn on the camera') : t('到設定開啟相機', 'Open Settings')} onPress={() => { if (permission.canAskAgain) void ask(); else void Linking.openSettings(); }} />
            </>
          )}
          {nfc && <Btn icon="phone" kind={permission?.granted ? 'light' : 'onDeep'} label={t('改用感應貼紙', 'Tap the sticker instead')} onPress={() => void tap()} />}
          {permission?.granted && <Btn kind="onDeep" icon="sun" label={torch ? t('關閉手電筒', 'Turn off the light') : t('開手電筒', 'Turn on the light')} onPress={() => setTorch(!torch)} />}
        </View>
      </SafeAreaView>
    </View>
  );
}
