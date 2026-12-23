import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';

const hex32 = z.string().regex(/^[0-9a-fA-F]{32}$/);
const flag = z.enum(['0', '1', 'true', 'false']).default('0').transform((v) => v === '1' || v === 'true');

const Env = z.object({
  PORT: z.coerce.number().int().default(8080),
  HOST: z.string().default('0.0.0.0'),
  DATA_DIR: z.string().default('./data'),
  PUBLIC_URL: z.url().default('http://localhost:8080'),
  SCHOOL_NAME: z.string().default('建國中學'),
  SCHOOL_EMAIL_DOMAIN: z.string().default('gl.ck.tp.edu.tw'),
  /** Comma-separated emails that become admin the moment they sign in */
  ADMIN_EMAILS: z.string().default(''),
  /** Demo sign-in and simulated data. Never on a real deployment. */
  DEMO: flag,
  TRUST_PROXY: flag,

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  /** Taipei campus single sign-on. The bureau issues these with the integration manual. */
  TPSSO_CLIENT_ID: z.string().optional(),
  TPSSO_CLIENT_SECRET: z.string().optional(),
  TPSSO_BASE_URL: z.url().default('https://ldap.tp.edu.tw'),
  TPSSO_USER_PATH: z.string().default('/api/v2/user'),
  TPSSO_PROFILE_PATH: z.string().default('/api/v2/profile'),
  TPSSO_SCOPE: z.string().default('user profile'),
  /** The school's own code in the SSO. Accounts from other schools are refused. */
  TPSSO_SCHOOL_CODE: z.string().default('ckhs'),

  NTAG424_META_KEY: hex32.optional(),
  NTAG424_FILE_KEY: hex32.optional(),

  WEATHER_LAT: z.coerce.number().default(25.0308),
  WEATHER_LON: z.coerce.number().default(121.5134),
  WEATHER: z.enum(['open-meteo', 'off']).default('open-meteo'),
  /** Google Chat, Slack or Discord incoming webhook for staff alerts */
  ALERT_WEBHOOK: z.url().optional(),
  EXPO_PUSH: z.enum(['on', 'off']).default('on'),
  APP_SCHEME: z.string().default('ckasa'),
  /** For links that open the app: TEAMID.tw.edu.ck.kasa, and the Android signing certificate's SHA-256 */
  IOS_APP_ID: z.string().optional(),
  ANDROID_CERT_SHA256: z.string().optional(),
  ANDROID_PACKAGE: z.string().default('tw.edu.ck.kasa'),
});

export type Config = z.infer<typeof Env> & { dataDir: string; cardKey: string; adminEmails: Set<string>; secure: boolean };

/** Generated once and kept next to the database: changing it would unlink every student card. */
function persistentKey(dir: string, name: string): string {
  const file = join(dir, name);
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  const key = randomBytes(32).toString('hex');
  writeFileSync(file, key, { mode: 0o600 });
  return key;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // An empty line in .env means "not set"
  const parsed = Env.safeParse(Object.fromEntries(Object.entries(env).filter(([, v]) => v !== '')));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Configuration problem:\n${lines.join('\n')}`);
  }
  const c = parsed.data;
  const dataDir = resolve(c.DATA_DIR);
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  return {
    ...c,
    dataDir,
    cardKey: persistentKey(dataDir, 'card.key'),
    adminEmails: new Set(c.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
    secure: c.PUBLIC_URL.startsWith('https://'),
  };
}
