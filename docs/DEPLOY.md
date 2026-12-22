# Setting it up

One server for the school, and one Raspberry Pi in each station. Nobody needs to open a port into the school
network: stations call the server, never the other way round.

## 1. The server

Any small machine with Debian 12 or later, Ubuntu 24.04 or later, or 64-bit Raspberry Pi OS. One core and 1 GB of
memory is plenty for a whole school. It needs a public https address, for two reasons: Google sign-in insists on
one, and students' phones open it from mobile data.

```bash
git clone https://github.com/catfem/umbrella-rent && cd umbrella-rent
```

```bash
sudo ./install.sh server
```

It asks for the address and a few more things, builds everything, and keeps it running. Two ways to get https:

| Answer | When | What to do |
|---|---|---|
| `caddy` | The machine has its own public address | Point the domain at it, open ports 80 and 443. The certificate takes care of itself. |
| `proxy` | The school's proxy or a tunnel (Cloudflare Tunnel, for example) already does https | Send it to port 8080 of this machine, and let nothing but the proxy reach that port |

Good to know:

* `sudo ./install.sh update` after a `git pull`. It copies the database first, and goes back to the old version by
  itself if the new one doesn't start.
* `/var/lib/ckasa` holds everything: the database, 14 nightly copies, and `card.key`. **Keep a copy of `card.key`
  somewhere else.** Card numbers are stored scrambled with it, so without it every student has to link their card again.
* `ckasa log` shows what it is doing. `ckasa backup file.db` makes a copy while it runs.

## 2. Signing in with the school account

**Google** (`ck…@gl.ck.tp.edu.tw`). In [Google Cloud Console](https://console.cloud.google.com), with an account of
the school's Workspace: new project → OAuth consent screen, user type *Internal* → Credentials → OAuth client ID,
type *Web application*, with the redirect address `https://<your address>/auth/google/callback`. Run
`sudo ./install.sh server` again and paste the ID and the secret. Accounts from outside the school's domain are
refused, whatever Google says.

**臺北市校園單一身分驗證** (ldap.tp.edu.tw), optional. It knows the 學號, class and seat, so students type nothing.
The 教育局 issues the client. Put these in `/etc/ckasa/server.env` and restart:

```
TPSSO_CLIENT_ID='…'
TPSSO_CLIENT_SECRET='…'
TPSSO_SCHOOL_CODE='ckhs'
```

> The addresses and field names follow a public example from 2019 that is no longer maintained, and `ckhs` is our
> guess at the school's code. Compare both with the manual the 教育局 sends. All of them can be changed in the same
> file: `TPSSO_BASE_URL`, `TPSSO_USER_PATH`, `TPSSO_PROFILE_PATH`, `TPSSO_SCOPE`.

**No account at all?** The office can hand a student a one-time code (Students → their name → Activation code).

## 3. The student list

Export a CSV from the school system, Big5 or UTF-8. It needs `學號` and `姓名`; `班級`, `座號` and `卡號` are welcome.
Import it in the office console (Students → Import list), which shows what would change before anything does, or:

```bash
ckasa roster students.csv
```

With a `卡號` column, cards work from day one. Without it, a student taps once at a station, scans the code that
appears, and the card is theirs. Either way only the chip's serial number is read. The EasyCard purse is never touched.

## 4. A station

First build it: [ASSEMBLY.md](../hardware/ASSEMBLY.md) and [WIRING.md](WIRING.md). Then:

1. **Firmware**, once for each board, with the lid off and a USB-C cable. Install
   [PlatformIO](https://platformio.org/install/cli), then:

   ```bash
   pio run -d firmware/slot-node -e slot -t upload
   ```

   and for the one board behind the card reader:

   ```bash
   pio run -d firmware/slot-node -e kiosk -t upload
   ```

2. **The Raspberry Pi**: 64-bit Raspberry Pi OS **Lite**, network set up in Raspberry Pi Imager.
3. **A key**: office console → Stations → Add a station. It is shown once.
4. On the Pi:

   ```bash
   sudo ./install.sh station
   ```

5. **Number the slots.** Every slot blinks. Press the switch at the back of each throat, from left to right:

   ```bash
   ckasa-station setup
   ```

   `ckasa-station check` then asks every slot whether it is there.

**A slot breaks?** Switch the station off, open four levers and undo four screws. Fit the new one, then `ckasa-station setup --only 3` and press its switch.
Meanwhile switch it off in the console, and the rest of the station carries on.

## 5. Umbrellas

Put four NTAG213 stickers in each collar, one on each face, and clamp it on. Then either hold a phone to each face in
the app (My page → Staff tools), or push the umbrella into any slot and choose *Register it* in the console. A
finder umbrella also needs the address printed on its beacon.

## 6. The phone sticker (optional)

A round NTAG 424 DNA sticker behind the phone zone lets phones borrow with a tap instead of a scan. It signs every
tap, so a copied link is worthless. Make two random keys:

```bash
openssl rand -hex 16
```

Put them in `/etc/ckasa/server.env` as `NTAG424_META_KEY` and `NTAG424_FILE_KEY`. Write the sticker with NXP's
*TagWriter* app: link `https://<your address>/s/CK1?e=<PICC data>&c=<CMAC>`, encrypted PICC data with UID and
counter, `SDMMetaReadKey` = the first key, `SDMFileReadKey` = the second. Lock the settings, then type its UID in
Stations → Edit.

## Every setting

In `/etc/ckasa/server.env`. After a change: `sudo systemctl restart ckasa`.

| Name | Default | |
|---|---|---|
| `PUBLIC_URL` | | The address people use |
| `SCHOOL_NAME`, `SCHOOL_EMAIL_DOMAIN` | 建國中學, `gl.ck.tp.edu.tw` | |
| `ADMIN_EMAILS` | | Become admins the moment they sign in |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | | Google sign-in |
| `TPSSO_…` | | See above |
| `NTAG424_META_KEY`, `NTAG424_FILE_KEY` | | See above |
| `ALERT_WEBHOOK` | | Google Chat, Slack or Discord address for "an umbrella was pulled out by force" and the like |
| `WEATHER` | `open-meteo` | `off` stops asking [Open-Meteo](https://open-meteo.com) for the weather |
| `WEATHER_LAT`, `WEATHER_LON` | the school | |
| `EXPO_PUSH` | `on` | `off` stops push messages to the app |
| `IOS_APP_ID`, `ANDROID_CERT_SHA256` | | Lets links open the app: see [APP.md](APP.md) |
| `PORT`, `HOST`, `TRUST_PROXY`, `DATA_DIR` | | Set by the installer |

Prices, late fees, the due hour, school holidays and umbrella models are not here: change them in the office console,
under Settings.

On a station, `/etc/ckasa/station.env` has `SERVER_URL`, `STATION_KEY`, `SLOTS`, and `SERIAL_PORT` for a Pi with
more than one USB serial device.

## Other systems

`install.sh` does nothing magic. With Node 22.13 or later: `npm ci && npm run build`, run `dist/server/main.js` with
the settings above in the environment, and on a station `npm install` inside `dist/station`, then `main.js` there.
