# Setting it up

One server for the whole school. A station needs no computer of its own: its small screen joins the school Wi-Fi and the
server does the thinking. Nobody has to open a port into the school network: stations call the server, never the other
way round.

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

First build it: [ASSEMBLY.md](../hardware/ASSEMBLY.md) and [WIRING.md](WIRING.md). You need [PlatformIO](https://platformio.org/install/cli)
on a computer, and a USB cable that carries data.

1. **Load the programs**, before the boards go in. The slot boards, sixteen for two layers:

   ```bash
   pio run -d firmware/slot-node -e slot -t upload
   ```

   Each slot also needs its arm set once, which is done on the desk with the same cable: see step 8 in [ASSEMBLY.md](../hardware/ASSEMBLY.md).

   The one board behind the card reader:

   ```bash
   pio run -d firmware/slot-node -e kiosk -t upload
   ```

   The screen:

   ```bash
   pio run -d firmware/head -t upload
   ```

2. **Get a pairing line**: office console → Stations → Add a station. Say how many slots there are and how many of them are in the
   upper layer: 16 and 8, or 8 and 0 with one layer. The line is shown once. Copy all of it.
3. **Switch the station on.** The screen asks you to touch the tips of four arrows, then shows its own Wi-Fi and a password. Join it with
   a phone. A page opens by itself: pick the school's Wi-Fi and paste the line.
4. **Number the slots**: office console → Stations → the station → Number the slots. Every slot blinks. Push in the lever at the back of each
   throat, first the upper layer, then the lower one, both from left to right. The screen counts along.

Good to know:

* **Wi-Fi**: 2.4 GHz, either with one password or with a user name and password (802.1X, PEAP). Wi-Fi that opens a login
  page in the browser will not work: ask the network office for a name that skips it.
* **Moving it to another Wi-Fi or server**: hold the `BOOT` button on the screen board for three seconds.
* **When the line or the server is down**, umbrellas can still be hung up, and cards that were used here shortly before can borrow a free
  umbrella and return one. The station tells the server as soon as it is back.
* **A second layer later?** Add the boards, change the number of slots under Stations, and number them all again. The new layer goes above and
  takes 1 to 8, so the old one becomes 9 to 16: print it new number windows.
* **Coming from the version with tags on the umbrellas?** The server updates its data by itself. The screen board and all slot boards need the new
  programs: an old one is refused, and the server's log says so.
* **A slot breaks?** Pull the plug, swap the slot as described in [ASSEMBLY.md](../hardware/ASSEMBLY.md), and press *New board* on that slot in the
  console. Meanwhile switch the slot off there, and the rest carries on.
* **New programs** go in by USB cable, not over the air.

### The big-screen version

The first design had a 7-inch screen and a Raspberry Pi in each station. It costs about four times as much, and its program is still here:
64-bit Raspberry Pi OS Lite, a USB-RS485 adapter to the bus, then `sudo ./install.sh station`. Paste the pairing line when it asks for the key.
`ckasa-station setup` numbers the slots and `ckasa-station check` asks each one whether it is there.

## 5. Umbrellas

Any straight umbrella with a metal shaft of 8 to 14 mm. Hang it in a free slot until it clicks. That is all: nothing goes on it and
nothing has to be registered. The office console then shows it as *hung up without a card*. Press *Not from a student*, and correct the model
if it guessed wrong. Umbrellas longer than about 80 cm go in the lower layer, or their tips stand in the drip tray.

## 6. The phone sticker (optional)

A round NTAG 424 DNA sticker under the paper sign, at least 80 mm from the card reader, lets phones borrow with a tap instead of a scan. It signs every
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

On a big-screen station, `/etc/ckasa/station.env` has `SERVER_URL`, `STATION_KEY`, `SLOTS`, and `SERIAL_PORT` for a Pi with
more than one USB serial device.

## Other systems

`install.sh` does nothing magic. With Node 22.13 or later: `npm ci && npm run build`, run `dist/server/main.js` with
the settings above in the environment, and on a station `npm install` inside `dist/station`, then `main.js` there.
