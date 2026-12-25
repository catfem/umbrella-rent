#!/usr/bin/env bash
# Installs CKasa on Debian, Ubuntu or 64-bit Raspberry Pi OS.
#
#   sudo ./install.sh server     the school's server: status page, office console, API
#   sudo ./install.sh station    only for the big-screen station with a Raspberry Pi. The usual station needs no install
#   sudo ./install.sh update     rebuild from this copy of the code and restart what is installed here
#   sudo ./install.sh remove     take the programs away. Data and settings stay.
#
# It asks a few questions. To answer them in advance, set the variable named in [brackets]:
#   sudo PUBLIC_URL=https://kasa.example.edu.tw HTTPS=caddy ADMIN_EMAILS=me@gl.ck.tp.edu.tw ./install.sh server
# Running it again is safe: it keeps the answers, the database and the keys. See docs/DEPLOY.md.
set -Eeuo pipefail
umask 022

NODE_LINE=24
ETC=/etc/ckasa
SRC=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
WORK=

if [ -t 1 ]; then B=$'\e[1m' R=$'\e[31m' G=$'\e[32m' N=$'\e[0m'; else B='' R='' G='' N=''; fi
step() { printf '\n%s%s%s\n' "$B" "$*" "$N"; }
ok() { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
note() { printf '  %s\n' "$*"; }
die() { trap - ERR; printf '\n%sStopped:%s %s\n' "$R" "$N" "$*" >&2; exit 1; }
trap 'die "line $LINENO failed: $BASH_COMMAND"' ERR
trap '[ -z "$WORK" ] || rm -rf "${WORK:?}"' EXIT

# --- questions ---------------------------------------------------------------

# What an existing settings file says, so running this again keeps the answers
saved() { [ ! -f "$1" ] || sed -n "s/^$2='\(.*\)'\$/\1/p" "$1" | tail -n1; }

# ask FILE NAME "question" [default] [secret]
ask() {
  local file=$1 name=$2 question=$3 default=${4:-} secret=${5:-} answer before
  # Set in advance, even to nothing
  if [ -n "${!name+set}" ]; then answer=${!name}
  else
    before=$(saved "$file" "$name")
    [ -z "$before" ] || default=$before
    answer=''
    if [ -t 0 ]; then
      if [ -n "$secret" ]; then
        read -rsp "$question [$name]${before:+ (Enter keeps the present one)}: " answer; echo
      else
        read -rp "$question [$name]${default:+ ($default)}: " answer
      fi
    fi
    answer=${answer:-$default}
  fi
  case $answer in *"'"*|*$'\n'*) die "$name can't contain a quote or a line break" ;; esac
  printf -v "$name" '%s' "$answer"
}

put() { printf "%s='%s'\n" "$1" "${!1}"; }

# Settings added by hand, which this script doesn't ask about, are kept: extra FILE NAMES...
extra() {
  [ -f "$1" ] || return 0
  local file=$1 line; shift
  while IFS= read -r line; do
    case " $* " in
      *" ${line%%=*} "*) ;;
      *) if [[ $line =~ ^[A-Z][A-Z0-9_]*= ]]; then printf '%s\n' "$line"; fi ;;
    esac
  done < "$file"
}

# --- parts both kinds need ---------------------------------------------------

need_apt() {
  local missing=() p
  for p in "$@"; do dpkg-query -W -f='${Status}' "$p" 2>/dev/null | grep -q 'ok installed' || missing+=("$p"); done
  [ ${#missing[@]} -gt 0 ] || return 0
  step "Installing ${missing[*]}"
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends "${missing[@]}" >/dev/null
}

check_system() {
  [ "$(id -u)" = 0 ] || die "run it with sudo"
  command -v apt-get >/dev/null || die "this script is for Debian, Ubuntu and Raspberry Pi OS. On anything else, follow docs/DEPLOY.md by hand."
  [ -d /run/systemd/system ] || die "systemd isn't running here, and it is what keeps CKasa running"
  case $(dpkg --print-architecture) in
    amd64) ARCH=x64 ;;
    arm64) ARCH=arm64 ;;
    *) die "a 64-bit system is needed. On a Raspberry Pi, install the 64-bit Raspberry Pi OS." ;;
  esac
  [ -f "$SRC/scripts/build.mjs" ] || die "run it from a full copy of the repository"
}

# Our own Node, checked against the published sums, so the system's version never matters
get_node() {
  need_apt ca-certificates curl xz-utils
  local base=https://nodejs.org/dist/latest-v$NODE_LINE.x sums name version
  if ! sums=$(curl -fsSL --retry 3 "$base/SHASUMS256.txt"); then
    [ -x /opt/ckasa/node/bin/node ] || die "can't reach nodejs.org to download Node"
    note "nodejs.org can't be reached, so Node stays at $(/opt/ckasa/node/bin/node -v)"
    return
  fi
  name=$(grep -o "node-v[0-9.]*-linux-$ARCH\.tar\.xz" <<<"$sums" | head -n1)
  version=${name#node-}; version=${version%%-*}
  if [ "$(/opt/ckasa/node/bin/node -v 2>/dev/null || true)" != "$version" ]; then
    step "Downloading Node $version"
    curl -fsSL --retry 3 -o "$WORK/$name" "$base/$name"
    (cd "$WORK" && grep " $name\$" <<<"$sums" | sha256sum -c --quiet) || die "the Node download is damaged"
    mkdir -p /opt/ckasa
    rm -rf /opt/ckasa/node.new
    mkdir /opt/ckasa/node.new
    tar -xJf "$WORK/$name" -C /opt/ckasa/node.new --strip-components=1 --no-same-owner
    rm -rf /opt/ckasa/node
    mv /opt/ckasa/node.new /opt/ckasa/node
  fi
  ok "Node $version"
}

make_user() { id "$1" >/dev/null 2>&1 || useradd --system --user-group --home-dir "$2" --no-create-home --shell /usr/sbin/nologin "$1"; }

# Built in a scratch folder by a user with no rights, so nothing in the download can touch the system
build() {
  [ -z "${BUILT:-}" ] || return 0
  step "Building (a few minutes on a Raspberry Pi)"
  make_user ckasa-build /nonexistent
  mkdir "$WORK/src"
  tar -C "$SRC" --exclude=node_modules --exclude=./.git --exclude=dist --exclude=./data --exclude=./hardware -cf - . | tar -C "$WORK/src" -xf - --no-same-owner
  chmod 711 "$WORK"
  chown -R ckasa-build: "$WORK/src"
  if ! as_builder "cd '$WORK/src' && npm ci --no-audit --no-fund && npm run build && cd dist/station && npm install --omit=dev --no-audit --no-fund" >"$WORK/build.log" 2>&1; then
    tail -n 40 "$WORK/build.log" >&2
    die "the build failed. What it said last is above."
  fi
  BUILT=1
  ok "Built"
}
as_builder() {
  runuser -u ckasa-build -- env -i HOME="$WORK/src" PATH=/opt/ckasa/node/bin:/usr/bin:/bin \
    ${HTTPS_PROXY:+HTTPS_PROXY="$HTTPS_PROXY"} ${NODE_EXTRA_CA_CERTS:+NODE_EXTRA_CA_CERTS="$NODE_EXTRA_CA_CERTS"} bash -c "$1"
}

# place NAME: puts the new build in, and keeps the old one until the new one has proved itself
place() {
  local at=/opt/ckasa/${1:?}
  rm -rf "/opt/ckasa/${1:?}.new" "/opt/ckasa/${1:?}.old"
  cp -r "$WORK/src/dist/$1" "$at.new"
  chown -R root:root "$at.new"
  chmod -R u=rwX,go=rX "$at.new"
  [ ! -d "$at" ] || mv "$at" "$at.old"
  mv "$at.new" "$at"
}

# prove NAME UNIT URL: is it up? If not, go back to the version that worked
prove() {
  local at=/opt/ckasa/${1:?}
  systemctl restart "$2"
  for _ in $(seq 40); do
    if curl -fs -m 2 -o /dev/null "$3"; then
      rm -rf "/opt/ckasa/${1:?}.old"
      ok "$2 is running"
      return 0
    fi
    sleep 0.5
  done
  journalctl -u "$2" -n 15 --no-pager -o cat >&2 || true
  if [ -d "$at.old" ]; then
    rm -rf "/opt/ckasa/${1:?}"
    mv "$at.old" "$at"
    systemctl restart "$2"
    die "the new version didn't start, so the old one is back. Its last words are above."
  fi
  die "$2 didn't start. Its last words are above. Check the settings in $ETC and run this again."
}

HARDENING='NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictRealtime=yes
LockPersonality=yes
SystemCallArchitectures=native
CapabilityBoundingSet='

# --- server ------------------------------------------------------------------

install_server() {
  local env=$ETC/server.env fresh=
  [ -f $env ] || fresh=1
  step "The server"
  ask $env PUBLIC_URL "Web address people will use" "http://$(hostname -I | awk '{print $1}'):8080"
  PUBLIC_URL=${PUBLIC_URL%/}
  [[ $PUBLIC_URL =~ ^https?://[^/]+$ ]] || die "PUBLIC_URL should look like https://kasa.example.edu.tw"
  if [[ $PUBLIC_URL == https://* ]]; then
    note "HTTPS: 'caddy' gets a certificate for this machine by itself (ports 80 and 443 must be open to the internet)."
    note "       'proxy' if the school's proxy or a tunnel such as Cloudflare's already does HTTPS."
    ask $env HTTPS "caddy or proxy" caddy
    [[ $HTTPS =~ ^(caddy|proxy)$ ]] || die "HTTPS is either caddy or proxy"
  else HTTPS=none; fi
  ask $env SCHOOL_NAME "School name" "建國中學"
  ask $env SCHOOL_EMAIL_DOMAIN "School email domain" "gl.ck.tp.edu.tw"
  ask $env ADMIN_EMAILS "School emails of the people in charge, with commas between"
  note "Google sign-in needs a client from console.cloud.google.com with the redirect address"
  note "$PUBLIC_URL/auth/google/callback. Leave both empty to add it later."
  ask $env GOOGLE_CLIENT_ID "Google client ID"
  ask $env GOOGLE_CLIENT_SECRET "Google client secret" "" secret
  PORT=${PORT:-$(saved $env PORT)}; PORT=${PORT:-8080}
  HOST=0.0.0.0; [ $HTTPS != caddy ] || HOST=127.0.0.1
  TRUST_PROXY=1; [ $HTTPS != none ] || TRUST_PROXY=0
  DATA_DIR=/var/lib/ckasa

  get_node
  build
  make_user ckasa $DATA_DIR
  install -d -m 755 $ETC
  local names="PUBLIC_URL HTTPS SCHOOL_NAME SCHOOL_EMAIL_DOMAIN ADMIN_EMAILS GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET PORT HOST TRUST_PROXY DATA_DIR" n
  {
    echo "# CKasa server settings. After a change: sudo systemctl restart ckasa"
    echo "# Everything that can go here is listed in docs/DEPLOY.md."
    for n in $names; do put "$n"; done
    extra $env "$names"
  } > "$WORK/server.env"
  install -m 640 -g ckasa "$WORK/server.env" $env

  cat > /etc/systemd/system/ckasa.service <<UNIT
[Unit]
Description=CKasa umbrella server
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
User=ckasa
EnvironmentFile=$env
Environment=NODE_ENV=production
ExecStart=/opt/ckasa/node/bin/node --disable-warning=ExperimentalWarning /opt/ckasa/server/main.js
Restart=always
RestartSec=2
StateDirectory=ckasa
StateDirectoryMode=0700
UMask=0077
$HARDENING

[Install]
WantedBy=multi-user.target
UNIT
  cat > /usr/local/bin/ckasa <<'TOOL'
#!/usr/bin/env bash
# Office tasks from the command line. Runs as the server's own user, on the server's own data.
set -euo pipefail
[ "$(id -u)" = 0 ] || exec sudo "$0" "$@"
cd /
run() { runuser -u ckasa -- env NODE_ENV=production /opt/ckasa/node/bin/node --disable-warning=ExperimentalWarning --env-file=/etc/ckasa/server.env /opt/ckasa/server/cli.js "$@"; }
# The server's user can't read other people's folders, so files are opened out here
here=$OLDPWD
case ${1:-} in
  log) exec journalctl -u ckasa -f -n 50 ;;
  roster)
    file=$(cd "$here" && realpath -e -- "${2:?which file?}")
    run roster - < "$file" ;;
  backup)
    file=$(cd "$here" && realpath -- "${2:?save it where?}")
    dir=$(runuser -u ckasa -- mktemp -d /var/lib/ckasa/copy.XXXXXX)
    trap 'rm -rf "${dir:?}"' EXIT
    run backup "$dir/ckasa.db" >/dev/null
    install -m 600 "$dir/ckasa.db" "$file"
    echo "Saved $file" ;;
  *) run "$@" ;;
esac
TOOL
  chmod 755 /usr/local/bin/ckasa

  if [ -z "$fresh" ] && [ -f /opt/ckasa/server/cli.js ] && [ -f $DATA_DIR/ckasa.db ]; then
    local copy; copy=$DATA_DIR/backups/before-update-$(date +%Y%m%d-%H%M%S).db
    runuser -u ckasa -- mkdir -p $DATA_DIR/backups
    ckasa backup "$copy" >/dev/null
    chown ckasa: "$copy"
    ok "Copied the database to $copy"
    find $DATA_DIR/backups -name 'before-update-*.db' | sort | head -n -3 | xargs -r rm -f --
  fi
  place server
  systemctl daemon-reload
  systemctl enable -q ckasa
  prove server ckasa "http://127.0.0.1:$PORT/healthz"
  [ $HTTPS != caddy ] || use_caddy

  step "Ready: $PUBLIC_URL"
  if [ -n "$ADMIN_EMAILS" ]; then note "Office console: $PUBLIC_URL/admin, for $ADMIN_EMAILS"; else note "Let someone into the office console: ckasa admin:add name@$SCHOOL_EMAIL_DOMAIN"; fi
  [ -n "$GOOGLE_CLIENT_ID" ] || note "Nobody can sign in until Google sign-in is set up: run this again with the client ID and secret."
  note "Bring in the student list:  ckasa roster students.csv"
  note "Add a station:              ckasa station:add CK1 --zh 紅樓 --en 'Red House' --slots 16 --upper 8"
  note "It prints one pairing line. Paste it on the station's own Wi-Fi page (docs/DEPLOY.md)"
  note "Keep a copy of $DATA_DIR/card.key somewhere safe. Without it every student card has to be linked again."
}

use_caddy() {
  local site=${PUBLIC_URL#https://} file=/etc/caddy/Caddyfile
  need_apt caddy
  printf '# CKasa, written by install.sh\n%s {\n\tencode\n\treverse_proxy 127.0.0.1:%s\n}\n' "$site" "$PORT" > "$WORK/Caddyfile"
  if [ -s $file ] && ! grep -q '^# CKasa' $file && ! grep -q 'root \* /usr/share/caddy' $file; then
    note "Caddy already serves something here, so its settings were left alone. Add this to $file and run"
    note "'systemctl reload caddy':"
    sed 's/^/    /' "$WORK/Caddyfile"
    return
  fi
  install -m 644 "$WORK/Caddyfile" $file
  systemctl enable -q caddy
  systemctl reload-or-restart caddy
  ok "HTTPS for $site through Caddy"
}

# --- station -----------------------------------------------------------------

install_station() {
  local env=$ETC/station.env
  step "The station"
  ask $env SERVER_URL "The server's web address"
  SERVER_URL=${SERVER_URL%/}
  [[ $SERVER_URL =~ ^https?://[^/]+$ ]] || die "SERVER_URL should look like https://kasa.example.edu.tw"
  note "The key comes from 'Add a station' in the office console, or 'ckasa station:add' on the server."
  ask $env STATION_KEY "Station key, like CK1.x7f..." "" secret
  # The console shows one long line for the small screen. The part after the # is ours.
  STATION_KEY=${STATION_KEY##*#}
  [[ $STATION_KEY =~ ^[A-Z0-9]{2,8}\..{16,}$ ]] || die "that doesn't look like a station key"
  ask $env SLOTS "How many slots" 16
  [[ $SLOTS =~ ^([1-9]|[12][0-9]|30)$ ]] || die "SLOTS is a number from 1 to 30"
  ask $env SCREEN "Show the station screen on this machine's display? yes or no" yes
  STATE_DIR=/var/lib/ckasa-station

  get_node
  build
  need_apt udev
  make_user ckasa-station $STATE_DIR
  usermod -aG dialout ckasa-station
  install -d -m 755 $ETC
  local names="SERVER_URL STATION_KEY SLOTS SCREEN STATE_DIR" n
  {
    echo "# CKasa station settings. After a change: sudo systemctl restart ckasa-station"
    echo "# With more than one USB serial device, add SERIAL_PORT='/dev/serial/by-id/...'"
    for n in $names; do put "$n"; done
    extra $env "$names"
  } > "$WORK/station.env"
  install -m 640 -g ckasa-station "$WORK/station.env" $env

  cat > /etc/systemd/system/ckasa-station.service <<UNIT
[Unit]
Description=CKasa station
# Not waiting for the network: returns must work without it
After=local-fs.target
StartLimitIntervalSec=0

[Service]
User=ckasa-station
EnvironmentFile=$env
Environment=NODE_ENV=production
ExecStart=/opt/ckasa/node/bin/node /opt/ckasa/station/main.js
Restart=always
RestartSec=2
StateDirectory=ckasa-station
StateDirectoryMode=0700
UMask=0077
$HARDENING

[Install]
WantedBy=multi-user.target
UNIT
  cat > /usr/local/bin/ckasa-station <<'TOOL'
#!/usr/bin/env bash
# ckasa-station setup [--only 3]   number the slots after building the station, or after swapping one
# ckasa-station check              does every slot answer?
# ckasa-station log                what the station is doing
set -euo pipefail
[ "$(id -u)" = 0 ] || exec sudo "$0" "$@"
cd /
case ${1:-} in
  setup|check)
    # Only one program can use the wires at a time
    systemctl stop ckasa-station
    trap 'systemctl start ckasa-station' EXIT
    runuser -u ckasa-station -- /opt/ckasa/node/bin/node --env-file=/etc/ckasa/station.env /opt/ckasa/station/main.js "$@" ;;
  log) exec journalctl -u ckasa-station -f -n 50 ;;
  *) sed -n '2,4s/^# //p' "$0"; exit 1 ;;
esac
TOOL
  chmod 755 /usr/local/bin/ckasa-station
  # A Raspberry Pi restarts itself if the whole system ever hangs
  if [ -e /dev/watchdog ]; then
    install -d /etc/systemd/system.conf.d
    printf '[Manager]\nRuntimeWatchdogSec=14\n' > /etc/systemd/system.conf.d/ckasa-watchdog.conf
  fi

  place station
  systemctl daemon-reload
  systemctl enable -q ckasa-station
  prove station ckasa-station http://127.0.0.1:8090/
  if [ "$SCREEN" = yes ]; then use_screen; else systemctl disable -q --now ckasa-screen 2>/dev/null || true; fi

  step "Ready: station ${STATION_KEY%%.*}"
  note "Number the slots:     ckasa-station setup"
  note "Check every slot:     ckasa-station check"
  note "See what it's doing:  ckasa-station log"
}

# One full-screen browser on the display, without a desktop
use_screen() {
  if [ "$(. /etc/os-release && echo "$ID")" = ubuntu ]; then
    note "Ubuntu only has Chromium as a snap, which can't run this way, so the screen isn't set up."
    note "Use Raspberry Pi OS Lite or Debian for a station, or open http://localhost:8090 in a browser here."
    return
  fi
  need_apt cage chromium fonts-noto-cjk libpam-systemd dbus kbd
  make_user ckasa-screen /var/lib/ckasa-screen
  local g; for g in video render input; do ! getent group $g >/dev/null || usermod -aG $g ckasa-screen; done
  cat > /opt/ckasa/screen.sh <<'SCREEN'
#!/bin/sh
# The browser opens only once there is something to show
until curl -fs -m 2 -o /dev/null http://127.0.0.1:8090/; do sleep 0.5; done
exec chromium --kiosk --app=http://127.0.0.1:8090/ --ozone-platform=wayland --user-data-dir="$HOME/browser" \
  --no-first-run --noerrdialogs --disable-session-crashed-bubble --disable-pinch --overscroll-history-navigation=0 \
  --disable-component-update --disable-background-networking --password-store=basic --autoplay-policy=no-user-gesture-required
SCREEN
  chmod 755 /opt/ckasa/screen.sh
  # A kiosk has no use for the bubbles a browser puts over the page
  install -d /etc/chromium/policies/managed
  printf '{"TranslateEnabled":false,"PasswordManagerEnabled":false,"AutofillAddressEnabled":false,"BrowserSignin":0,"MetricsReportingEnabled":false,"DefaultNotificationsSetting":2}\n' > /etc/chromium/policies/managed/ckasa.json
  # After the Cage project's own instructions for starting it at boot
  cat > /etc/systemd/system/ckasa-screen.service <<UNIT
[Unit]
Description=CKasa station screen
After=systemd-user-sessions.service plymouth-quit-wait.service dbus.socket systemd-logind.service getty@tty1.service
Before=graphical.target
Wants=dbus.socket systemd-logind.service
Conflicts=getty@tty1.service
ConditionPathExists=/dev/tty0
StartLimitIntervalSec=0

[Service]
User=ckasa-screen
StateDirectory=ckasa-screen
ExecStart=/usr/bin/cage -d -- /opt/ckasa/screen.sh
ExecStartPost=+chvt 1
Restart=always
RestartSec=2
UtmpIdentifier=tty1
UtmpMode=user
TTYPath=/dev/tty1
TTYReset=yes
TTYVHangup=yes
TTYVTDisallocate=yes
StandardInput=tty-fail
PAMName=ckasa-screen

[Install]
WantedBy=graphical.target
UNIT
  printf 'auth     required pam_unix.so nullok\naccount  required pam_unix.so\nsession  required pam_unix.so\nsession  required pam_systemd.so\n' > /etc/pam.d/ckasa-screen
  if systemctl is-enabled -q display-manager 2>/dev/null; then
    note "This system starts a desktop, which would fight over the display, so the desktop is now off."
    note "To bring it back: systemctl enable display-manager"
    systemctl disable -q display-manager || true
  fi
  systemctl daemon-reload
  systemctl set-default -q graphical.target
  systemctl enable -q ckasa-screen
  if [ -e /dev/tty0 ]; then systemctl restart ckasa-screen; ok "The screen is on"; else note "No display here yet: the screen starts at the next boot."; fi
}

# --- the rest ----------------------------------------------------------------

update() {
  local any= kind
  # Every answer is already in the settings file
  exec </dev/null
  for kind in server station; do
    [ -f $ETC/$kind.env ] || continue
    any=1
    "install_$kind"
  done
  [ -n "$any" ] || die "nothing is installed here yet: use 'server' or 'station'"
}

remove() {
  local u
  for u in ckasa ckasa-station ckasa-screen; do
    systemctl disable -q --now $u 2>/dev/null || true
    rm -f "/etc/systemd/system/$u.service"
  done
  systemctl daemon-reload
  rm -rf /opt/ckasa
  rm -f /usr/local/bin/ckasa /usr/local/bin/ckasa-station /etc/pam.d/ckasa-screen /etc/chromium/policies/managed/ckasa.json /etc/systemd/system.conf.d/ckasa-watchdog.conf
  ok "Removed. Still here: $ETC (settings) and /var/lib/ckasa* (the database, backups and card.key)."
}

case ${1:-} in
  server|station|update|remove)
    check_system
    WORK=$(mktemp -d /var/tmp/ckasa.XXXXXX)
    case $1 in server) install_server ;; station) install_station ;; *) "$1" ;; esac ;;
  *) sed -n '2,11s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"; exit 1 ;;
esac
