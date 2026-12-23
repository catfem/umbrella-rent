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
| Bare shaft needed below the handle | 45 or more, 60 with a tracker pod |
| Shaft diameter | parameter `shaft_d`: 8, 10 (default), 12 or 14 |
| Collar body | 36 x 36 square, corner radius 5, 26 tall. Square so it seats in any of 4 rotations |
| Collar necks | round, 20 diameter, 9 above the body and 5 below |
| Tags | four 25 mm round NTAG213 stickers, one per flat face, centred on the body, each under a 1.0 wall |
| Fixing | two halves split on a plane through the shaft axis, 4 x M3 x 25 security Torx + 4 captive M3 nuts, plus one turn of 1 mm rubber strip, 38 wide, on the shaft |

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
neighbour (built: 45 wide x 51.5 long), 13 tall plus a 6.5 neck, closed with two M2.5 x 14 security screws because a coin
cell must not be reachable by hand.
Plastic only around the beacon.

## 3. Smart slot module

* Pitch between slots: **100** (module width 98 max). Depth 110 max, height 60 max. Built: 98 x 108 x 44.5 with the lid.
* **Throat:** a T-slot open to the front. Cavity 37.5 wide x 27.5 tall for the collar body;
  the floor and the roof each have a 24 wide U-notch for the necks. The collar can only
  move in and out along Y, so an umbrella can't be lifted or dropped out. The mouth flares
  to at least 50 wide so a badly aimed or rotated collar self-centres.
* **Reader:** RC522 board stands behind the throat's back wall (60 along X, 40 along Z),
  antenna centred on the seated collar body. Wall between tag and antenna: 2.0 or less.
  No metal within 15 of the antenna face.
* **Latch:** a hook on a vertical pivot beside the throat, a 5 x 40 steel dowel pin held by the floor and the lid. A ramp on its nose lets the
  collar push it aside on the way in; a torsion spring (0.8 wire, 8 outside, 3 coils, 90 deg, 15 mm legs) snaps it shut behind
  the collar. The servo only ever pushes the hook's tail **open**; at rest the horn is clear
  of the hook, so a return never fights the servo.
* **Servo positions:** `FREE` 0 deg (rest), `OPEN` **90 deg** (about 26 deg of hook travel). The collar needs 23 deg or more to
  pass, and 81 deg of servo gives only about 22, so OPEN must really be 90. For a servo with 180 deg over 500-2500 us that is
  1000 us for FREE and 2000 us for OPEN. Check it on the bench: at OPEN the hook must clear the collar.
  Optional third position `DEADLOCK` 31 deg (about 1345 us): the arm then stands behind the hook's tail, so the hook
  can't be picked open. Go there **only once both SEATED and LOCKED are closed**, since it jams a hook that is still
  closing. The firmware doesn't use it. Without it the hook still holds a straight pull by itself.
* **Fails locked, returns still work:** no power means hooks stay shut by spring.
* **Manual release:** with the lid off, every hook opens by finger. The lid is held by
  security screws from above/behind, not reachable from the front.
* **Strength:** a 200 N pull on the handle straight out (-Y) with a safety factor of 2 or more
  in PETG for the hook, pivot supports and collar. Estimated: body 2.15, lid 2.94, collar 4.54, hook 7.31.
* **Leaning:** at most 10 kg on the front of one slot (estimated safety factor 2.36; 20 kg did not reach 2).
* **Drainage:** no pocket in the throat may hold water; electronics bays sit beside and
  behind the throat, above a drip edge, never under it.
* **No finger traps:** the hook's closing gap must not be able to shear a finger. Spring
  closing force at the nose 10 N or less, rounded nose.
* **Light:** two upright WS2812B strips, one on each side of the mouth, each 5 pixels at 144/m (10 wide, 34.7 long), behind
  translucent diffusers. Both are on the same data pin, so the firmware still drives 5 pixels. The slot is 44.5 tall, so 5 pixels
  at 60/m (83 long) don't fit. A raised umbrella sign sits on the left window, the slot number on the right one.
* Mounts on 2040 aluminium extrusion behind it (two slots, 20 apart) with four M5 x 12 screws, washers and T-nuts.
* **Bus connectors:** four 3-way lever connectors per slot (WAGO 221-413, 18.8 x 8.4 x 18.6), one each for 5 V, GND, A and B, in a pocket of
  41 x 18.5 behind the reader. The pocket doesn't take a 2-in-4-out block of about 42 x 26.

### Slot electronics (dimensions to fit)

| Part | Size (L x W x H) | Notes |
|---|---|---|
| ESP32-C3 SuperMini | 22.5 x 18 x 5 | USB-C on one short edge, reachable with lid off |
| RC522 reader | 60 x 39.5 x 6 | 4 holes ~3; antenna occupies one 40 x 40 end |
| TTL-RS485 auto-direction module | 44 x 15 x 8 | powered from 3V3, not 5 V |
| MG90S metal-gear servo | 22.8 x 12.2 x 28.5, tabs 32.3 wide | horn arm 15 |
| Microswitch KW11-3Z x 2 | 19.8 x 6.4 x 10.2 | `SEATED` (roller) at the throat back, `LOCKED` (plain lever) on the hook tail |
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
The kiosk node uses the same map, with the 12-pixel ring on GPIO 3 and the buzzer on GPIO 10.

## 4. Bus

5 V, GND, A, B. RS-485, 115200 8N1, half duplex, the Pi is the only master and polls. One line, daisy-chained through the
lever connectors in each slot, with 120 ohm across A and B at its two ends only (kiosk head and last slot).
Slots are addresses 1-30, the kiosk reader is 31, 0 is "not numbered yet", 255 is
broadcast. The kiosk reader also listens for the locator beacons: the Pi sends it the addresses it is looking for
(`Watch`), and it reports only those. The frame format lives in `firmware/slot-node/include/bus_protocol.h`.

## 5. Kiosk head

* Raspberry Pi Touch Display 2, 7 in, 720 x 1280, used **portrait**: outline 120.24 x 189.32,
  about 15 deep, Raspberry Pi (85 x 56 x 20) mounted on its back.
* Face tilted back about 20 degrees, screen centre about 1270 above the floor so it works
  standing and from a wheelchair.
* **Card zone** below the screen: RC522 (landscape) behind a wall of 2.0 or less, 60 x 60
  marked target, 12-pixel WS2812 ring (52 outer, 37 inner) around it.
* **Phone zone:** a 25 mm NTAG 424 DNA sticker behind a 1.0 wall, at least 80 from the card
  reader's centre so the two never interfere.
* Vents out of the rain's reach, room for one ESP32-C3 node, an RS-485 board, a USB-RS485 dongle and **two** 12 V to 5 V
  converters with joined grounds: number 1 (60 x 50 x 20) for the Pi, screen, dongle and kiosk node, number 2 (XL4015,
  51 x 26 x 14) for the slots' 5 V only, so that a stalled servo can't reset the Pi.

## 6. Station frame

* Default station: 8 slots in one row (800 wide), kiosk head above the middle.
* 2020/2040 aluminium extrusion frame; collars seat at about 880 above the floor.
* Drip trough under the umbrella tips, in printed segments with a lift-out grille, sloping
  to a removable cup or drain.
* Must be anchored to a **wall**, with four anchors (two behind the rail, two behind the masts). Floor fixing alone isn't enough: a
  200 N pull at the handle gives about 176 Nm of tipping against about 33 Nm of self-weight.
* Only 12 V DC enters the station. The mains adapter stays outside the wet area.

## 7. Printing

* Must fit a 220 x 220 x 250 bed. PETG (ASA outdoors). 0.4 nozzle, 0.2 layers.
* Avoid supports where the design can. M3 heat-set inserts (4.2 hole, 5.7 long), M4 inserts (5.6 hole, 8 long) or captive nuts.

## 8. Files this produces

`hardware/stl/*.stl`, `hardware/step/*.step`, `hardware/print/*.3mf`,
`hardware/renders/*.png`, `hardware/PRINTING.md` (quantity, material, settings,
orientation, grams per part) and `hardware/ASSEMBLY.md` (hardware counts, build steps, wiring).
