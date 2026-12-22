import { Platform } from 'react-native';
import type * as NfcModule from 'react-native-nfc-manager';

// Not in the browser, and not in a build made without the native part
const lib = (() => {
  if (Platform.OS === 'web') return null;
  try {
    return require('react-native-nfc-manager') as typeof NfcModule;
  } catch {
    return null;
  }
})();
let started: Promise<boolean> | null = null;

/** Whether this phone can read tags right now. */
export function nfcReady(): Promise<boolean> {
  started ??= (async () => {
    if (!lib || !(await lib.default.isSupported())) return false;
    await lib.default.start();
    return true;
  })().catch(() => false);
  return started.then(async (ok) => ok && (Platform.OS === 'ios' || (await lib!.default.isEnabled())));
}

/** Reads one tag: its number, and the link written on it if there is one. Null if the person cancelled. */
export async function readTag(message: string): Promise<{ uid: string; url: string | null } | null> {
  if (!lib || !(await nfcReady())) return null;
  const { default: nfc, Ndef, NfcTech } = lib;
  try {
    await nfc.requestTechnology([NfcTech.Ndef, NfcTech.NfcA], { alertMessage: message });
    const tag = await nfc.getTag();
    if (!tag) return null;
    const rec = tag.ndefMessage?.find((r) => Ndef.isType(r, Ndef.TNF_WELL_KNOWN, Ndef.RTD_URI));
    return { uid: String(tag.id ?? '').replace(/[^0-9a-f]/gi, '').toUpperCase(), url: rec ? Ndef.uri.decodePayload(Uint8Array.from(rec.payload as number[])) : null };
  } catch {
    return null;
  } finally {
    // Not awaited: Android holds on for a second so the system doesn't open the same tag again
    stopReading();
  }
}
export const stopReading = () => { void lib?.default.cancelTechnologyRequest().catch(() => {}); };
