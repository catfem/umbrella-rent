# CKasa station: hardware interface spec

This is the single source of truth shared by the CAD, the firmware and the station
agent. If a number here changes, all three change with it. Units are mm. Z is up and
the front of the station (where a student stands) faces -Y.

## 1. How it works

* Every umbrella wears a printed **tag collar** clamped on the bare shaft just below the
  handle. The collar carries the NFC tags and is also the thing the station grips.
* The station is a row of identical **smart slots**. A slot is a self-contained module:
  its own microcontroller, NFC reader, latch, sensors and lights. Four wires daisy-chain
  the slots, so a broken one is swapped in minutes and the row can be any length.
* **Borrow:** tap a student card on the kiosk, one slot lights up and unlocks, pull the
  umbrella toward you by its handle.
* **Return:** push the umbrella into any empty slot until it clicks. No card, no screen.
  The click is mechanical, so a return works even with the power off.

## 2. Umbrella and collar

| Item | Value |
|---|---|
| Umbrella type | Full-length stick umbrella, 23-25 in ribs, 800-900 long, up to 600 g wet |
| Bare shaft needed below the handle | 45 or more |
| Shaft diameter | parameter `shaft_d`: 8, 10 (default), 12 or 14 |
| Collar body | 36 x 36 square, corner radius 5, 26 tall. Square so it seats in any of 4 rotations |
| Collar necks | round, 20 diameter, 9 above the body and 5 below |
| Tags | four 25 mm round NTAG213 stickers, one per flat face, centred on the body, each under a 1.0 wall |
| Fixing | two halves split on a plane through the shaft axis, M3 x 20 security Torx + captive M3 nuts, plus a rubber strip on the shaft |

All four tag UIDs map to one umbrella in the database, so any rotation reads.

### Umbrella models

All models use the same collar, so any umbrella fits any slot. The collar colour tells them apart.

| Model | Collar colour | Extra hardware |
|---|---|---|
| Basic 基本款 (free, always the default) | khaki `#C2A878` | none |
| Storm 抗風款 (bigger, double canopy) | brick red `#A63D2F` | none |
| Finder 定位款 | deep teal `#1F6F78` | **tracker pod** |

**Tracker pod:** a two-half clamshell on the shaft directly below the collar (it hangs under the
slot floor, so it never enters the throat). Holds one coin Bluetooth beacon up to 33 diameter x 9
thick (CR2032 class, also fits an AirTag-size 32 x 8 finder tag). Under 46 across so it clears the
neighbour, 14 tall or less, closed with M2.5/M3 security screws because a coin cell must not be reachable by hand.
Plastic only around the beacon.

## 3. Smart slot module

* Pitch between slots: **100** (module width 98 max). Depth 110 max, height 60 max.
* **Throat:** a T-slot open to the front. Cavity 37.5 wide x 27.5 tall for the collar body;
  the floor and the roof each have a 24 wide U-notch for the necks. The collar can only
  move in and out along Y, so an umbrella can't be lifted or dropped out. The mouth flares
  to at least 50 wide so a badly aimed or rotated collar self-centres.
* **Reader:** RC522 board stands behind the throat's back wall (60 along X, 40 along Z),
  antenna centred on the seated collar body. Wall between tag and antenna: 2.0 or less.
  No metal within 15 of the antenna face.
* **Latch:** a hook on a vertical M5 pivot beside the throat. A ramp on its nose lets the
  collar push it aside on the way in; a torsion or extension spring snaps it shut behind
  the collar. The servo only ever pushes the hook's tail **open**; at rest the horn is clear
  of the hook, so a return never fights the servo.
* **Fails locked, returns still work:** no power means hooks stay shut by spring.
* **Manual release:** with the lid off, every hook opens by finger. The lid is held by
  security screws from above/behind, not reachable from the front.
* **Strength:** a 200 N pull on the handle straight out (-Y) with a safety factor of 2 or more
  in PETG for the hook, pivot supports and collar.
* **Drainage:** no pocket in the throat may hold water; electronics bays sit beside and
  behind the throat, above a drip edge, never under it.
* **No finger traps:** the hook's closing gap must not be able to shear a finger. Spring
  closing force at the nose 10 N or less, rounded nose.
* **Light:** 5-pixel WS2812B strip (60/m, 10 wide, 83 long) behind a translucent diffuser on
  the front face, wrapping the mouth. A raised slot number sits on the front.
* Mounts on 2020 aluminium extrusion behind it with M5 T-nuts.

### Slot electronics (dimensions to fit)

| Part | Size (L x W x H) | Notes |
|---|---|---|
| ESP32-C3 SuperMini | 22.5 x 18 x 5 | USB-C on one short edge, reachable with lid off |
| RC522 reader | 60 x 39.5 x 6 | 4 holes ~3; antenna occupies one 40 x 40 end |
| TTL-RS485 auto-direction module | 44 x 15 x 8 | |
| MG90S metal-gear servo | 22.8 x 12.2 x 28.5, tabs 32.3 wide | horn arm 15 |
| Microswitch KW11-3Z x 2 | 19.8 x 6.4 x 10.2 | `SEATED` at the throat back, `LOCKED` on the hook tail |
| 1000 uF 10 V capacitor | 8 dia x 16 | servo inrush |

### Slot pin map (ESP32-C3 SuperMini)

| GPIO | Function |
|---|---|
| 0 | `SEATED` switch to GND (input pull-up) |
| 1 | `LOCKED` switch to GND (input pull-up) |
| 3 | WS2812B data |
| 4 / 5 / 6 / 7 | SPI SCK / MISO / MOSI / SS to RC522 |
| 10 | servo signal (slot) or buzzer (kiosk node) |
| 20 / 21 | RS-485 RX / TX |

GPIO 2, 8 and 9 are boot-strapping pins and stay unconnected. RC522 RST is tied to 3V3.

## 4. Bus

5 V, GND, A, B. RS-485, 115200 8N1, half duplex, the Pi is the only master and polls.
Slots are addresses 1-30, the kiosk reader is 31, 0 is "not numbered yet", 255 is
broadcast. The frame format lives in `firmware/slot-node/include/bus_protocol.h`.

## 5. Kiosk head

* Raspberry Pi Touch Display 2, 7 in, 720 x 1280, used **portrait**: outline 120.24 x 189.32,
  about 15 deep, Raspberry Pi (85 x 56 x 20) mounted on its back.
* Face tilted back about 20 degrees, screen centre about 1250 above the floor so it works
  standing and from a wheelchair.
* **Card zone** below the screen: RC522 (landscape) behind a wall of 2.0 or less, 60 x 60
  marked target, 12-pixel WS2812 ring (52 outer, 37 inner) around it.
* **Phone zone:** a 25 mm NTAG 424 DNA sticker behind a 1.0 wall, at least 80 from the card
  reader's centre so the two never interfere.
* Vents out of the rain's reach, room for one ESP32-C3 node, a USB-RS485 dongle and a 12 V
  to 5 V converter (60 x 50 x 20).

## 6. Station frame

* Default station: 8 slots in one row (800 wide), kiosk head above the middle.
* 2020/2040 aluminium extrusion frame; collars seat at about 880 above the floor.
* Drip trough under the umbrella tips, in printed segments with a lift-out grille, sloping
  to a removable cup or drain.
* Must be anchored to a wall or the floor: students will lean on it.
* Only 12 V DC enters the station. The mains adapter stays outside the wet area.

## 7. Printing

* Must fit a 220 x 220 x 250 bed. PETG (ASA outdoors). 0.4 nozzle, 0.2 layers.
* Avoid supports where the design can. M3 heat-set inserts (4.2 hole x 6) or captive nuts.

## 8. Files this produces

`hardware/stl/*.stl`, `hardware/step/*.step`, `hardware/print/*.3mf`,
`hardware/renders/*.png` and `hardware/PRINTING.md` (quantity, material, settings,
orientation, grams per part).
