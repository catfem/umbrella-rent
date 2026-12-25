# The phone app

One app for iPhone and Android, made with Expo. It borrows and returns by QR code or by tapping the station, shows every station
live, reminds people before an umbrella is due, and lets staff match umbrellas that came back without a card.

## Building it

GitHub builds it: **Actions → Phone app → Run workflow**. (The button appears once the workflow is on the `main`
branch. Pushing a tag such as `app-v1.0.0` starts it from any branch,
and so does a change to the build file, `app.config.ts` or the app's packages.) The files are at the bottom of the finished run.

| File | What it is |
|---|---|
| `CKasa-unsigned.ipa`, `CKasa.entitlements` | The iPhone app, ready to be signed |
| `CKasa.ipa` | The signed one, when the iPhone secrets below exist |
| `CKasa.apk` | For installing straight on an Android phone |
| `CKasa.aab` | For Google Play |

Without any secrets it still builds. The app then asks for the server's address on first start, and the APK carries
the public test key.

**Repository → Settings → Secrets and variables → Actions:**

| Variable | |
|---|---|
| `CKASA_URL` | `https://…` of the server. Links and stickers open the app only when this is set. |
| `EAS_PROJECT_ID` | For push messages, from [expo.dev](https://expo.dev) (free). Without it the phone schedules its own reminders. |

| Secret | |
|---|---|
| `IOS_CERTIFICATE`, `IOS_CERTIFICATE_PASSWORD` | Distribution certificate as `.p12`, in base64, and its password |
| `IOS_PROFILE` | Provisioning profile in base64 |
| `ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Your upload key, keystore in base64 |
| `GOOGLE_SERVICES_JSON` | From Firebase, for push on Android |

`base64 -i file` prints what to paste. Never commit these files.

## Signing the iPhone app

You need a paid Apple Developer account. The app's ID is `tw.edu.ck.kasa`. Turn on these three for it in the
developer portal:

* **NFC Tag Reading**, to tap the station
* **Push Notifications**
* **Associated Domains**, so links open the app

Then make a distribution certificate and a profile, put them in the secrets above, and the workflow signs it. It
works out from the profile whether it is for the App Store, for listed devices or for an organisation.

Signing it yourself instead: use `CKasa-unsigned.ipa` with `CKasa.entitlements`. A profile without NFC or push works
too if you take those lines out of the entitlements. Scanning the QR code does everything a tap does.

Then tell the server about the app, in `/etc/ckasa/server.env`:

```
IOS_APP_ID='TEAMID1234.tw.edu.ck.kasa'
ANDROID_CERT_SHA256='AB:CD:…'
```

`keytool -list -v -keystore your.keystore` prints the second one. With Play App Signing, copy it from the Play Console.

## For the stores

* Privacy policy: `https://<your address>/privacy`. Read it with the school first: it says what this software does,
  and the school decides whether that is what the school promises.
* Both stores want a way to delete an account inside the app. It is on My page.
* What to declare: name, email, a school ID number, and purchase history (loans and fees), all linked to the person,
  none of it for tracking. Neither the phone's place nor the umbrella's is ever known.
* The reviewers can't sign in with a school account. Give them an activation code: add a made-up student to the list,
  then Students → that name → Activation code.
* App Store alternative for one school: an *unlisted* app, or TestFlight for a trial.

## On your own computer

```bash
cd apps/mobile && npm ci
```

```bash
npx expo run:android
```

`run:ios` needs a Mac with Xcode. NFC and push need a real phone. Start the demo server with
`PUBLIC_URL=http://<your computer's address>:8080 npm run dev`, so the phone can reach it.
