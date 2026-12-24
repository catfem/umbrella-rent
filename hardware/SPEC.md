# CKasa station: hardware interface spec

The single source of truth shared by the CAD, the circuit board, the firmware and the server. If a number here changes, all of
them change with it. Units are mm. Z is up and the front of the station, where a student stands, faces -Y.

## 1. How it works

* Every umbrella wears a printed **tag collar** clamped on the bare shaft just below the handle. The collar carries the NFC tags and
  is also the thing the station grips.
* The station is a row of identical **smart slots** on a wooden board, with a small **head** in the middle. A slot has its own
  microcontroller, reader, latch, sensors and lights. Ready-made four-wire leads join them.
* The head has the screen, the card reader and the Wi-Fi. The program that runs the station lives in the server and talks to the
  head over one WebSocket.
* **Borrow:** tap a student card on the head, one slot lights up and unlocks, pull the umbrella toward you by its handle.
* **Return:** push the umbrella into any empty slot until it clicks. The click is mechanical, so a return works with the power off.

## 2. Umbrella and collar

| Item | Value |
|---|---|
| Umbrella type | Full-length stick umbrella, 23-27 in ribs, 800-900 long, up to 600 g wet |
| Bare shaft needed below the handle | 45 or more, 60 with a tracker pod |
| Shaft diameter | parameter `shaft_d`: 8, 10 (default), 12 or 14 |
| Collar body | 36 x 36 square, corner radius 5, 26 tall. Square so it seats in any of 4 rotations |
| Collar necks | round, 20 diameter, 9 above the body and 5 below |
| Tags | four 25 round NTAG213 stickers, one per flat face, centred on the body, each under a 1.0 wall. The pocket is 25.2: trim wider stickers |
| Fixing | two halves split on a plane through the shaft axis, 4 x M3 x 25 security Torx + 4 captive M3 nuts, plus one turn of 1 mm silicone or rubber, 38 wide, on the shaft |

All four tag UIDs map to one umbrella in the database, so any rotation reads.

| Model | Collar | Extra hardware |
|---|---|---|
| Basic 基本款 (free, always the default) | light beige `#DDD6C6` | none |
| Storm 抗風款 (27 in, 16 ribs) | brick red `#A63D2F` | none |
| Finder 定位款 | brick red with a beige pod | **tracker pod** |

**Tracker pod:** a two-half clamshell on the shaft directly below the collar (it hangs under the slot floor, so it never enters the
throat). Holds one coin Bluetooth beacon up to 33 diameter x 9 thick (CR2032 class). 45 wide x 51.5 long, 13 tall plus a 6.5 neck, closed
with two M2.5 x 14 security screws because a coin cell must not be reachable by hand. Plastic only around the beacon.

## 3. Smart slot

* Pitch between slots **99** (module width 98). Depth 108, height 44.5 with the lid.
* **Throat:** a T-slot open to the front. Cavity 37.5 wide x 27.5 tall for the collar body; the floor and the roof each have a 24 wide
  U-notch for the necks. The collar can only move in and out along Y, so an umbrella can't be lifted or dropped out. The mouth flares to
  at least 50 wide so a badly aimed or rotated collar self-centres.
* **Reader:** RC522 stands behind the throat's back wall, antenna centred on the seated collar body. Wall between tag and antenna: 2.0 or
  less (built 1.6). No metal within 15 of the antenna face.
* **Latch:** a hook on a vertical pivot beside the throat, a 5 x 40 steel dowel pin held by the floor and the lid. A ramp on its nose lets
  the collar push it aside on the way in; a torsion spring (0.8 wire, 8 outside, 3 coils, 90 deg, 15 legs) snaps it shut behind the collar.
  The servo only ever pushes the hook's tail **open**; at rest its horn is clear of the hook, so a return never fights the servo.
* **Servo positions:** `FREE` 0 deg (rest, about 1000 us), `OPEN` **90 deg** (about 2000 us, 26 deg of hook travel). The collar needs 23 deg
  or more to pass, and 81 deg of servo gives only about 22, so OPEN must really be 90. Check it on the bench.
* **Fails locked, returns still work:** no power means hooks stay shut by spring.
* **Manual release:** with the lid off, every hook opens by finger. The lid is held by six security screws from above.
* **Circuit board:** `ckasa-node`, 40.4 x 31.0 x 1.6, parallel to the back wall, parts to the front, USB-C up. It slides down into printed
  grooves and the lid keeps it there. The slot must take the **head version** of the board too (USB-C socket at its lower edge, x 30.6-39.7,
  up to 1 below the edge; four pins 11.5 high at its lower left), so that larger orders need only one version.
* **Light:** two upright WS2812B strips, one on each side of the mouth, 2 LEDs each at 60/m (10 wide, 33.3 long), behind windows printed 0.8
  thick in the body's own beige. Both hang on the same data pin. An umbrella sign sits on the left window, the slot number on the right one.
* **Leads:** the bus passes through two 11 x 13.4 openings in the side walls, so nothing shows outside.
* **Fixing:** four M5 x 20 button heads from inside, through the back wall and the 18 board, into tee nuts in its back.
* **Strength:** a 200 N pull on the handle straight out (-Y) and 10 kg of leaning on the front, each with a calculated safety factor of 2 or more
  in PETG. Results are in PRINTING.md.
* **Drainage:** no pocket in the throat may hold water; electronics bays sit beside and behind the throat, above a drip edge, never under it.
* **No finger traps:** spring closing force at the nose 10 N or less, rounded nose, no gap that can shear a finger.

## 4. Head

* 107 wide in a 108 bay, 152 tall. The face leans back 26 degrees, screen centre about 1.13 m above the floor, usable standing and from a wheelchair.
* **Screen:** ESP32-2432S028R, 86 x 50 board with a 69.4 x 50 display, 320 x 240, resistive touch, landscape. Held at its edges by a clamp frame.
  The bezel may touch the glass outside the 57.6 x 43.2 picture, never inside it.
* **Card zone** below the screen: RC522 behind a 2.0 wall, a raised card outline with the contactless sign.
* **Light bar** between them: 5 LEDs at 60/m, 83.3 long.
* Behind: one `ckasa-node` with its USB-C socket pointing down, and a passive buzzer over sound holes in the floor.
* The power cable comes up from below, with a post for a cable tie. Seams overlap downwards, and nothing opens upwards.
* Fixed with four M5 x 20 into tee nuts. The face comes off with four M3 security screws, one at each side and two underneath.

## 5. Board, wall and floor

* Plywood or pine, 900 x 140 x 18, its lower edge about 994 above the floor. Slots 1-4, head, slots 5-8, their bottoms 12 above the board's lower edge.
* Four 5 x 60 countersunk screws in 8 mm plugs, into concrete or solid brick only.
* Holes, in mm from the board's middle and its lower edge. Drill 6.5 for the tee nuts, 5.5 for the wall screws:

| | x | z |
|---|---|---|
| Slot n, four each | slot centre ± 30 | 25 and 45 |
| Slot centres | ±103.5, ±202.5, ±301.5, ±400.5 | |
| Head | ± 40 | 26 and 126 |
| Wall screws | ±70, ±425 | 68 |

* A paper sign fills the strip above the slots: two pieces of 385.5 x 70.
* Two bought trays of about 450 x 220 on the floor catch the drips. The umbrella tips hang about 350-400 above it.

## 6. Electronics

Pins (ESP32-C3 SuperMini). The board has no jumpers: a node is a head when the head's program is loaded.

| GPIO | Slot | Head |
|---|---|---|
| 0 | `LOCKED` switch to GND (input pull-up) | |
| 1 | `SEATED` switch to GND (input pull-up) | |
| 3 | WS2812B data | WS2812B data |
| 4 | servo signal | buzzer |
| 5 / 6 / 7 / 10 | RC522 SS / SCK / MOSI / MISO | same |
| 20 / 21 | RS-485 RX / TX | same |

GPIO 2, 8 and 9 decide how the chip boots and stay unconnected. RC522 RST is tied to 3V3.

**Bus:** 5 V, GND, A, B. RS-485, 115200 8N1, half duplex. The head is the only master and polls. One line daisy-chained through the boards, short enough to need no
end resistors. Slots are addresses 1-30, the head's own reader is 31, 0 is "not numbered yet", 255 is broadcast. The frame format lives in
`firmware/slot-node/include/bus_protocol.h`, the head's in `packages/core/src/head-protocol.ts`.

**Power:** 5 V 3 A from a certified USB-C phone charger into the head's board. Every board has a 1.1 A fuse that resets itself. Servos move one at a time.

## 7. Printing

* Must fit a 220 x 220 x 250 bed. PETG (ASA outdoors), 0.4 nozzle, 0.2 layers, **no supports**.
* Two colours only: light beige `#DDD6C6` (two 1 kg spools) and brick red `#A63D2F` (one).
* M3 heat-set inserts: 4.2 hole, 5.7 long.

## 8. Files this produces

`hardware/stl/*.stl`, `hardware/step/*.step`, `hardware/print/*.3mf`, `hardware/PRINTING.md` (settings, orientation, grams, strength) and
`hardware/ASSEMBLY.md` (build steps). The pictures in `hardware/renders/` are rendered from the same CAD.
