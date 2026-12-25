# CKasa umbrella base: hardware interface spec

The single source of truth shared by the CAD, the circuit board, the firmware and the server. If a number here changes, all of
them change with it. Units are mm. Z is up and the front of the base, where a student stands, faces -Y.

## 1. How it works

* **Nothing is fixed to an umbrella.** Any plain stick umbrella hangs by its handle in a slot, and a hook closes around its bare metal shaft.
* The base has two layers of eight identical **slots** and one **head** between them. A slot has its own microcontroller, latch, two switches and
  lights. It can tell *that* an umbrella hangs there, not *which* one. Ready-made four-wire leads join the slots.
* The head has the screen, the only card reader and the Wi-Fi. The program that runs the station lives in the server and talks to the
  head over one WebSocket.
* **Borrow:** tap a student card on the head, one slot lights up green and unlocks, pull the umbrella towards you by its handle.
* **Return:** hang the umbrella in any free slot until it clicks, then tap the card. The click is mechanical, so it works with the power off.
* The server records which student took an umbrella from which slot, and when they brought one back. It never knows where an umbrella is.

## 2. Umbrellas that fit

| Item | Value |
|---|---|
| Type | Full-length stick umbrella with a round metal shaft, up to 600 g wet |
| Shaft | 8 to 14 in diameter. One slot takes them all |
| Bare shaft below the handle | 42 or more |
| Lower end of the handle | 22 or more across, so that it rests on the lid and can't drop through |
| Folded ribs and runner | 20 or more across, so that they can't be lifted through. Up to 46 within 30 below the slot |
| Upper layer | up to 690 from the lower end of the handle to the tip, about 810 in all. Basic umbrellas, 23 in. A longer tip ends in the drip tray |
| Lower layer | up to 800 from the lower end of the handle to the tip, about 920 in all. Storm umbrellas, 27 in, go only here |

A folding umbrella doesn't fit. Check one umbrella of every kind in a printed slot before you buy the rest.

## 3. Slot

* Pitch between slots **80** (module width 79). Depth 100, height 38 with the lid. The shaft hangs 62 in front of the board.
* **Throat:** 17 wide, open to the front, through floor and lid. The mouth flares to 49. The shaft can only move in and out along Y.
* **Hook** on a vertical pivot right of the throat, a 5 x 35 steel dowel pin held by the floor and the lid. The shaft pushes it aside on the way in; a
  torsion spring (0.8 wire, 8 outside, 4 coils) snaps it shut in front of the shaft. The face that holds the shaft is an arc about the pin,
  so a pull presses the hook shut and never open. Closing force 10 N or less at the nose, which is rounded.
* **Seat lever** on a second pin and spring of the same kind, behind the throat. A shaft of any size behind the hook pushes it back.
* **Servo:** a pin on its arm stands in a fork on top of the hook. It turns to three places, and never beyond 80 degrees:

| | Angle | Pulse | What it does |
|---|---:|---:|---|
| `FREE` | 0° | 1000 us | Clear of the hook, so that the next umbrella can push it aside. Empty slot |
| `BOLT` | 14° | 1156 us | Beside the shut hook, so that it can't be levered open. Umbrella hangs there |
| `OPEN` | 73° | 1811 us | Pushes the hook open and holds it |

  Never below 0 either: 5 degrees further its pin touches the lever. A servo's horn only fits every 17 degrees or so, so each board stores its own correction, up to 11 degrees either way, set over USB
  while the slot is on the desk.

* **Switches**, both plain-lever KW11-3Z:

| Signal | Closed to GND means | Legs | The switch is pressed while |
|---|---|---|---|
| `SEATED` | an umbrella hangs behind the hook | `COM` + `NC` | the slot is empty |
| `LOCKED` | the hook is fully shut | `COM` + `NO` | the hook is shut |

* **Fails locked, returns still work:** no power means the hooks stay shut by spring, and a hook that isn't bolted still lets an umbrella in.
* **Manual release:** with the lid off, turn the servo's arm aside and open the hook by finger. Four security screws hold the lid.
* **Circuit board:** `ckasa-node`, 40.4 x 31.0 x 1.6, parts to the front, USB-C up, slides down into printed grooves behind the throat.
  Its reader header stays empty. The slot must take the **head version** of the board too, so that larger orders need only one version.
* **Light:** two upright WS2812B strips, one on each side of the mouth, 2 LEDs each at 60/m (10 wide, 33.3 long), behind windows printed 0.8
  thick in the body's own beige. Both hang on the same data pin. Both windows show the slot's number, 1 to 16, so that it can't be read as the neighbour's.
* **Leads:** the bus passes through openings in the side walls, 8 x 13.4, their middle 23.9 above the slot's underside and 22.4 in front of the board. A printed blank closes the one at the far end of each layer.
* **Fixing:** two M5 x 20 button heads from inside, 28.5 left and right of the slot's middle, through 6 of plastic into tee nuts in the
  back of the board (barrel 8 or longer).
* **Strength:** a 200 N pull on the umbrella straight out, a 200 N lift and 10 kg of leaning on the front, with a goal of a
  calculated safety factor of 2 in PETG. **Pulling reaches it. Leaning comes to 1.9 and lifting to 1.6**, both with the lid screwed on, which carries part of
  the load. Levering the handle sideways with 100 N comes to 0.9 and is the known weak point. Results are in PRINTING.md.
* **Drainage:** no pocket in the throat may hold water. Electronics sit behind and beside it, above a drip edge, never under it.
* **No finger traps:** no gap that can shear a finger.

## 4. Head

* 107 wide, 152 tall. The face leans back 26 degrees, screen centre about 1.2 m above the floor, usable standing and from a wheelchair.
* **Screen:** ESP32-2432S028R, 86 x 50 board with a 69.4 x 50 display, 320 x 240, resistive touch, landscape. Held at its edges by a clamp frame.
  The bezel may touch the glass outside the 57.6 x 43.2 picture, never inside it.
* **Card zone** below the screen: RC522 behind a 2.0 wall, a raised card outline with the contactless sign. No metal within 15 of the antenna.
* **Light bar** between them: 5 LEDs at 60/m, 83.3 long.
* Behind: one `ckasa-node` with its USB-C socket pointing down, and a passive buzzer over sound holes in the floor.
* Both bus leads leave through the opening on its left into a cable duct, one up and one down.
* The power cable comes up from below, with a post for a cable tie. Seams overlap downwards, and nothing opens upwards.
* Fixed with four M5 x 20 into tee nuts. The face comes off with four M3 security screws, one at each side and two underneath.

## 5. Boards, wall and floor

Exterior plywood or pine, 18 thick, 140 wide. All four pieces come out of one 2440 plank:

| Board | Length | Place, lower edge above the floor |
|---|---:|---|
| Upper layer | 640 | 1740 |
| Lower layer | 640 | 850 |
| Column, lower piece, with the head | 365 | 850, standing right of the lower layer |
| Column, upper piece | 650 | 1230, 15 above the lower piece |

Slots 1 to 8 are on the upper layer and 9 to 16 on the lower one, left to right, their bottoms 12 above the board's lower edge.

Holes, in mm from the board's **left end** and its **lower edge**, seen from the front. Drill 6.5 for tee nuts, with a 20 wide seat 1.5 deep in the back, and 5.5
countersunk for wall screws:

| | x | z |
|---|---|---|
| Slot, two each | slot centre ± 28.5 | 30 |
| Slot centres | 40, 120, 200, 280, 360, 440, 520, 600 | |
| Wall screws, each layer | 40, 240, 400, 600 | 80 |
| Head, on the lower column piece | 37, 117 | 240, 340 |
| Wall screws, lower column piece | 77 | 40, 195, 345 |
| Wall screws, upper column piece | 77 | 40, 610 |

* Wall screws are 5 x 60 countersunk in 8 mm plugs, 13 for the whole base, into concrete or solid brick only.
* The layers don't hang from the column, so a base may start with **one layer** (lower layer and lower column piece) and get the second later with the same
  parts. A single layer has slots 1 to 8. With the second one above it, it becomes 9 to 16 and needs new number windows.
* Paper signs 42 high above the slots of each layer, two pieces of 320, hide most wall screws.
* A bought tray, 640 long and at most 110 wide and 40 deep, catches the drips of the upper layer. Two printed brackets carry it on the top edge of the lower board,
  each with two 4 x 16 wood screws, its bottom at 1055. It lifts out to be emptied.
* Two bought trays of about 450 x 220 on the floor catch the drips of the lower layer.
* The handles of the upper layer are 1.8 to 1.9 m above the floor. Someone who can't reach that high gets an umbrella from the lower layer: see "low" in
  [OFFICE](../docs/OFFICE.zh-TW.md).

## 6. Electronics

Pins (ESP32-C3 SuperMini). The board has no jumpers: a node is a head when the head's program is loaded.

| GPIO | Slot | Head |
|---|---|---|
| 0 | `LOCKED` switch to GND (input pull-up) | |
| 1 | `SEATED` switch to GND (input pull-up) | |
| 3 | WS2812B data | WS2812B data |
| 4 | servo signal | buzzer |
| 5 / 6 / 7 / 10 | not used | RC522 SS / SCK / MOSI / MISO |
| 20 / 21 | RS-485 RX / TX | same |

GPIO 2, 8 and 9 decide how the chip boots and stay unconnected. RC522 RST is tied to 3V3.

**Bus:** 5 V, GND, A, B. RS-485, 115200 8N1, half duplex. The head is the only master and polls. One line daisy-chained through the boards, short enough to need no
end resistors. Slots are addresses 1-30, the head's own reader is 31, 0 is "not numbered yet", 255 is broadcast. The frame format lives in
`firmware/slot-node/include/bus_protocol.h`, the head's in `packages/core/src/head-protocol.ts`.

**Power:** 5 V 3 A from a certified USB-C phone charger into the head's board. Every board has a 1.1 A fuse that resets itself. Servos move one at a time.

## 7. Printing

* Must fit a 220 x 220 x 250 bed. PETG (ASA outdoors), 0.4 nozzle, 0.2 layers, **no supports**.
* Two colours only: light beige `#DDD6C6` and brick red `#A63D2F`.
* M3 heat-set inserts: 4.2 hole, 5.7 long.

## 8. Files this produces

`hardware/stl/*.stl`, `hardware/step/*.step`, `hardware/print/*.3mf`, `hardware/PRINTING.md` (settings, orientation, grams, strength) and
`hardware/ASSEMBLY.md` (build steps). The pictures in `hardware/renders/` are rendered from the same CAD.
