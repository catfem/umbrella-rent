import type { ExpoConfig } from 'expo/config';

/**
 * Build-time settings, all optional:
 *   CKASA_URL        https address of the school's server. Links and NFC stickers open the app only when it is set.
 *                    Without it the app asks for the address on first start, which is handy for trying things out.
 *   EAS_PROJECT_ID   turns on push notifications. Without it, reminders are scheduled on the phone itself.
 *   GOOGLE_SERVICES  path to google-services.json, needed for push on Android
 *   IOS_PUSH         "development" when running on an iPhone straight from Xcode; anything signed for others needs the default
 *   APP_VERSION, BUILD_NUMBER
 */
const url = process.env.CKASA_URL?.replace(/\/$/, '') ?? '';
if (url && !/^https:\/\/[^/]+$/.test(url)) throw new Error(`CKASA_URL must look like https://umbrella.example.edu.tw, not "${url}"`);
const host = url ? new URL(url).host : null;
const id = 'tw.edu.ck.kasa';
const camera = '掃描站點螢幕上的 QR code，就能借傘。';
const nfc = '感應站點的貼紙或雨傘上的標籤。';

const config: ExpoConfig = {
  name: '建傘',
  slug: 'ckasa',
  scheme: 'ckasa',
  version: process.env.APP_VERSION ?? '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  backgroundColor: '#e3eaea',
  ios: {
    bundleIdentifier: id,
    buildNumber: process.env.BUILD_NUMBER ?? '1',
    supportsTablet: true,
    ...(host ? { associatedDomains: [`applinks:${host}`] } : {}),
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      CFBundleDevelopmentRegion: 'zh_TW',
      CFBundleLocalizations: ['zh_TW', 'en'],
      // A test server on the school network has no certificate
      ...(url ? {} : { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } }),
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [{ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] }],
    },
  },
  android: {
    package: id,
    versionCode: Number(process.env.BUILD_NUMBER ?? 1),
    adaptiveIcon: { foregroundImage: './assets/adaptive.png', monochromeImage: './assets/mono.png', backgroundColor: '#17363d' },
    ...(process.env.GOOGLE_SERVICES ? { googleServicesFile: process.env.GOOGLE_SERVICES } : {}),
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.SYSTEM_ALERT_WINDOW'],
    ...(host ? { intentFilters: [{ action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'], data: ['/s/', '/link/', '/u/'].map((pathPrefix) => ({ scheme: 'https', host, pathPrefix })) }] } : {}),
  },
  web: { bundler: 'metro', output: 'single' },
  locales: {
    en: { ios: { CFBundleDisplayName: 'CKasa', NSCameraUsageDescription: 'Scan the QR code on a station to borrow an umbrella.', NFCReaderUsageDescription: 'Tap the sticker on a station or the tag on an umbrella.' } },
    'zh-Hant': { ios: { CFBundleDisplayName: '建傘', NSCameraUsageDescription: camera, NFCReaderUsageDescription: nfc } },
  },
  plugins: [
    'expo-router',
    'expo-localization',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-web-browser',
    ['expo-font', {}],
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 180, backgroundColor: '#17363d' }],
    'expo-status-bar',
    ['expo-camera', { cameraPermission: camera, recordAudioAndroid: false, microphonePermission: false }],
    ['expo-notifications', { icon: './assets/mono.png', color: '#a63d2f', mode: process.env.IOS_PUSH === 'development' ? 'development' : 'production' }],
    ['react-native-nfc-manager', { nfcPermission: nfc, includeNdefEntitlement: false, selectIdentifiers: ['D2760000850101'] }],
    ['expo-build-properties', { android: { usesCleartextTraffic: !url, enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true } }],
  ],
  extra: { url, eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined },
  experiments: { typedRoutes: true, reactCompiler: false },
};
export default config;
