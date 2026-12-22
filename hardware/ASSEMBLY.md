# Assembling the station

For one station with **8 slots and 24 umbrellas**. Print the parts first: [PRINTING.md](PRINTING.md).
The same steps, animated with every part in place, are under *Build it* in the
[3D Builds artifact](https://claude.ai/artifact/K3ZH4ym2FBMVKiUj1fA6mu) (private until its owner shares it).

## Before you start

* **The station must be fixed to a wall.** A 200 N pull on a handle gives about 176 Nm of tipping, and the station's own
  weight holds back only about 33 Nm. Four wall anchors are part of the design, and it must never stand free.
* Each slot is meant to take about **10 kg** of leaning, no more.
* Only 12 V DC enters the station. The mains adapter stays outside the wet area and is a safety-approved one.
* The tracker pods hold a **coin cell**, which is dangerous if swallowed. The pod is meant to stay shut with two
  security screws. Never leave one out, and check them each term.
* The figures here are calculated, not measured on a real station. Ask someone qualified to check the design and the
  wall fixing before students use it.
* Measure one umbrella: the steel shaft just under the handle (8, 10, 12 or 14 mm), and the bare length there.
  A collar needs 45 mm, a collar with a tracker pod 60 mm.

**Tools:** soldering iron with an insert tip, security Torx bits T8, T10 and T20, hex keys 1.5, 2.5, 3 and 4 mm, wire
stripper, calipers, drill with an 8 mm bit for your wall, level, tape measure, saw and file for the extrusion, safety glasses.

## Bought hardware

### Screws, nuts and small metal parts

| Item | Per slot | Per collar | Per pod | Kiosk head | Frame | **Total** |
|---|---:|---:|---:|---:|---:|---:|
| M3 x 10 countersunk security Torx (lid) | 6 | | | | | **48** |
| M3 x 10 button head security Torx (back covers) | | | | 8 | | **8** |
| M3 x 10 pan head (screen clips) | | | | 4 | | **4** |
| M3 x 12 pan head (joins the two head halves) | | | | 4 | | **4** |
| M3 x 25 button head security Torx | | 4 | | | | **96** |
| M3 nut | | 4 | | 4 | | **100** |
| M3 x 12 set screw, hex socket (servo arm) | 1 | | | | | **8** |
| M3 heat-set insert, 5.7 long, 4.6 outside (hole 4.2) | 6 | | | 12 | | **60** |
| M2 x 8 self-tapping (servo 2, switches 4) | 6 | | | | | **48** |
| M2.5 x 14 button head security Torx | | | 2 | | | **12** |
| M4 x 20 button head security Torx, with washer | | | | 8 | | **8** |
| M4 heat-set insert, 8 long, 6 outside (hole 5.6) | | | | 8 | | **8** |
| M5 x 8 button head (corner brackets) | | | | | 32 | **32** |
| M5 x 10 button head (wall angles to ties) | | | | | 4 | **4** |
| M5 x 12 button head (slot to rail) | 4 | | | | | **32** |
| M5 x 16 button head (kiosk brackets to masts) | | | | 4 | | **4** |
| M5 washer, 10 outside | 4 | | | | | **32** |
| M5 T-nut for slot 6 | 4 | | | 4 | 36 | **72** |
| Steel dowel pin 5 x 40, ISO 2338 (hook pivot) | 1 | | | | | **8** |
| Torsion spring, 0.8 wire, 8 outside, 3 coils, 90 deg, 15 mm legs | 1 | | | | | **8** + spares |
| Wall screw M6 x 50 and 8 mm plug, to suit the wall | | | | | 4 | **4** |

There are 24 collars and 6 pods (one per Finder umbrella). The dowel pin is the pivot, so there is no pivot bolt.

### Frame

| Extrusion, slot 6 | Cuts |
|---|---|
| **2040**, 2882 mm in all | rail 800 (1), posts 841 (2), feet 200 (2) |
| **2020**, 2340 mm in all | cross bars 800 (2), masts 280 (2), wall ties 45 (4) |

Also: 16 cast corner brackets for 2020 with M5 holes, 4 steel wall angles 40 x 40 x 40 x 3, and 12 end caps (6 for 2040, 6 for 2020).

### Electronics and wiring

| Item | Per slot | Kiosk head | **Total** |
|---|---:|---:|---:|
| ESP32-C3 SuperMini | 1 | 1 | **9** |
| RC522 reader, 60 x 39.5 | 1 | 1 | **9** |
| TTL to RS-485 board, automatic direction, works at 3.3 V | 1 | 1 | **9** |
| MG90S metal-gear servo with horn | 1 | | **8** |
| KW11-3Z micro switch, roller (SEATED) | 1 | | **8** |
| KW11-3Z micro switch, plain lever (LOCKED) | 1 | | **8** |
| WS2812B strip, **144 LEDs/m**, pieces of 5 LEDs | 2 | | **16 pieces, 80 LEDs** |
| Capacitor 1000 uF 10 V, 8 x 16 | 1 | | **8** |
| Lever connector, 3-way, WAGO 221-413 (18.8 x 8.4 x 18.6) | 4 | 4 | **36** |
| WS2812 ring, 12 LEDs, 52 outside, 37 inside | | 1 | **1** |
| Raspberry Pi with Touch Display 2, 7 in | | 1 | **1** |
| Converter 1: 12 V to 5 V, 5 A, up to 60 x 50 x 20 (Pi, screen, USB adapter, kiosk controller) | | 1 | **1** |
| Converter 2: XL4015, 12 V to 5 V, 5 A, 51 x 26 x 14 (slots only) | | 1 | **1** |
| USB to RS-485 adapter, buzzer, NTAG 424 DNA sticker 25 mm | | 1 each | **1 each** |
| Resistor 120 ohm (one at each end of the bus) | | | **2** |
| 4-core cable, 0.75 mm2 power pair and twisted data pair | | | **2.5 m** |
| 12 V 5 A adapter, inline fuse holder with 5 A fuse | | | **1 each** |

Per umbrella: 4 NTAG213 stickers of 25 mm (96 in all), and one turn of 1 mm rubber strip, 38 mm wide and about 33 mm long
(0.8 m in all). Per Finder umbrella: one CR2032 Bluetooth beacon up to 33 x 9 mm.

Also: 0.14 mm2 hook-up wire, heat-shrink, cable ties, clear silicone, silicone grease, foam tape 1 and 1.5 mm, foam strip 3 mm,
and 16 mm hose with clips or plugs for four trough drains.

## 1. Build a slot (8 times)

![Slot, exploded](renders/slot_exploded.png)

1. **Lid inserts.** Melt six M3 inserts into the top of `slot_body`, flush, at about 240 C. Work in fresh air.
2. **Pivot.** Push the 5 x 40 pin to the bottom of its socket. It must stand upright: the lid holds its top end.
3. **Reader.** Solder its wires first (table below), then slide it down behind the throat, with the plain side tight
   against the thin wall.
4. **Switches.** The roller switch goes at the back of the throat (SEATED), the plain one under the hook (LOCKED). Solder their
   wires on first (common and normally open, 60 mm for SEATED, 260 mm for LOCKED). Two M2 x 8 screws each, just snug.
5. **Light windows.** `diffuser_icon` goes on the left, the slot's number on the right, each in a thin bead of clear silicone.
6. **LEDs.** Cut two pieces of 5 LEDs. Solder three wires to each (60 mm left, 290 mm right), and stick them behind the windows.
7. **Boards.** Slide in the ESP32-C3, USB-C facing up, and the RS-485 board.
8. **Spring and hook.** A drop of silicone grease on the pin, then the spring with its short leg against the body and its long leg
   behind the hook, then `pawl`. The hook must snap shut by itself from any position.
9. **Servo.** Turn it to its rest position (FREE) first. Two M2 x 8 screws.
10. **Arm.** Cut the horn to 10 mm, press it into `servo_arm`, and turn the M3 x 12 set screw in until 1 mm stands above. At FREE the arm
    points left and 15 degrees toward the front, clear of the hook. At OPEN, **90 degrees** further, the hook must be fully open.
11. **Lever connectors.** Stand the four in the pocket behind the reader, openings up, on foam tape beside the two drain holes.
    Mark them 5V, GND, A and B.
12. **Wire it** as below, then test it on the bench: a tag reads, both switches click, the hook opens and shuts 20 times by itself.

![Slot without its lid](renders/slot_open.png)

### Slot wiring

| ESP32-C3 pin | Goes to |
|---|---|
| 0 | SEATED switch, other side to GND |
| 1 | LOCKED switch, other side to GND |
| 3 | through a 330 ohm resistor to data in of **both** LED strips, side by side |
| 4 / 5 / 6 / 7 | reader SCK / MISO / MOSI / SDA |
| 10 | servo signal (orange) |
| 20 / 21 | RS-485 board receive output / transmit input |
| 3V3 | reader 3.3V **and RST**, RS-485 board VCC |
| 5V, GND | the 5V and GND lever connectors, with the servo and LED power |

* The reader and the RS-485 board run from **3.3 V, never 5 V**: the ESP32-C3's pins only take 3.3 V.
* One 1N4007 diode goes into the 5V wire of the LED strips, stripe towards the strips. It lowers them to about 4.3 V, so that they
  understand the 3.3 V signal reliably. The kiosk's LED ring gets the same diode and resistor.
* The 1000 uF capacitor goes across the servo's red and brown wires. Mind its polarity.
* Pins 2, 8 and 9 stay empty. The reader's IRQ stays empty.
* Wires from the right side run through the tunnel along the outer wall and behind the reader. Tape them flat, so that the hook
  can't catch them. Keep the reader's wires under 100 mm.

![The latch holding a collar, cut open](renders/slot_section_latch.png)

## 2. Put a collar on each umbrella (24 times)

![Collar, exploded](renders/collar_exploded.png)

1. Clean the bare shaft just under the handle with alcohol, and wrap one turn of rubber around it.
2. Slide one NTAG213 sticker into the pocket behind each of the four faces, from the split. **Read all four with a phone
   before you close the collar.**
3. Drop two M3 nuts into each half, then close it with four **M3 x 25** security screws, two from each side. Tighten them in turn until the
   collar can't turn on the shaft by hand. A small gap between the halves is right.
4. **Finder umbrellas only:** put the beacon in `pod_tray`, close `pod_cap` directly under the collar, and fit both M2.5 x 14 security screws.

![Collar with tracker pod](renders/collar_with_pod.png)

## 3. Build the kiosk head

![Kiosk head from behind, without its covers](renders/kiosk_inside.png)

1. Melt in 12 M3 and 8 M4 inserts, from behind.
2. Fix the LED ring with foam tape, LEDs to the face. Slide the card reader in behind it from the right, plain side to the face, with a strip
   of 1.5 mm foam tape on the ring to hold its far end. Glue the NTAG 424 sticker in its pocket on the right.
3. Lay the screen face down in `kiosk_upper`, with the Pi on its back. Put 3 mm foam under the four `screen_clip`s and turn their
   M3 x 10 screws only until the foam squeezes.
4. Join the halves with four M3 x 12 screws and nuts, from inside.
5. Set **both converters to 5.1 V** before you connect anything to them. Then fix them, the RS-485 board and the ESP32-C3 to the lower cover with
   foam tape, clear of the air slots. The four lever connectors stand on the bottom wall, two on each side of the cable hole.
6. Wire it:
   * 12 V comes in through the 5 A fuse, then splits in two lever connectors (12 V and GND) to both converters. That joins their grounds.
   * **Converter 1** feeds the Pi with its screen, the USB adapter (through the Pi) and the kiosk's controller.
   * **Converter 2** feeds **only the slots' 5V**, so that a stalled servo can't pull down the Pi's supply.
   * The controller is wired like a slot's: reader on 4 to 7, RS-485 board on 20 and 21. The LED ring is on 3, the buzzer on 10.
   * The other two lever connectors are A and B. Each joins the USB adapter, the RS-485 board and the bus cable.
   * Put one 120 ohm resistor across A and B at the USB adapter's terminals, unless the adapter has its own.
7. Close the back with eight M3 x 10 security screws. Screw on the two `kiosk_bracket`s with four M4 x 20 screws and washers each.

![Kiosk head](renders/kiosk_head.png)

## 4. Build the frame and fix it to the wall

Get a second pair of hands: nothing holds the frame up until it is on the wall.

1. Cut the extrusion and file the ends. Every corner bracket takes two M5 x 8 screws and two T-nuts.
2. Join the two feet with the two 800 mm cross bars (4 brackets).
3. Stand a post on each foot (2 brackets) and check it with a level.
4. Slide 16 T-nuts into each of the rail's two front slots, then fix the rail on the posts (2 brackets).
5. Fit the two masts on the rail (4 brackets), and the four 45 mm wall ties: two behind the rail, two behind the masts (4 brackets).
6. Fix a steel angle to each tie with an M5 x 10 screw and T-nut. The wall is 45 mm behind the back of the rail.
7. **Anchor all four angles to the wall** with M6 x 50 screws and plugs that suit it. Ask the facilities staff which, and check for cables and pipes
   before you drill. Do this before anything heavy goes on. Push the end caps on.

## 5. Put it together

1. **Slots.** Number 1 at the left, 2 mm between slots. Four M5 x 12 screws with washers each, from inside, with the lid off.
2. **Bus cable.** One line from the kiosk head, down the left mast, along the back of the rail, in through `cable_inlet` on slot 1, then from slot to slot
   with 180 mm pieces to slot 8. In every slot, each of the four cores goes in and out through its own lever connector, and the slot's own wire
   takes the third place.
3. In **slot 8**, put the second 120 ohm resistor in the free places of A and B. There are two resistors on the whole bus, one at each end.
4. Tie the cable inside the inlet so that it can't be pulled out. Close slot 8's outer window with `cable_plug`.
5. **Kiosk head.** Two people: two M5 x 16 screws and T-nuts in each bracket. The middle of the screen is then 1270 mm above the floor.
   Bring the 12 V cable and the bus cable up through the hole at the bottom.
6. **Number the slots.** With the lids still off, switch on and run this on the Raspberry Pi:

   ```bash
   ckasa-station setup
   ```

   Every slot blinks. Press the SEATED switch at the back of each throat, **from left to right**.
7. **Lids.** Six M3 x 10 security screws each, by hand. The lid also holds the top of the pivot pin, so a slot is only strong with
   every screw in.
8. **Troughs.** Start at the right, since each lip covers the next segment's edge, with a bead of silicone under each lip. Put a hose on the drains you use and
   plugs on the others. The grilles lift out for cleaning.

## 6. Test before students use it

- [ ] Push an umbrella into every slot until it clicks. It must hold with the power off, too.
- [ ] **Pull every locked umbrella straight out with 200 N** (a 20 kg luggage scale). Replace anything that cracks or shifts.
- [ ] Borrow and return in every slot, twice. The hook must open fully, and the umbrella must come out without catching.
- [ ] Push a collar in at each of its four rotations. Every one must read.
- [ ] Lean on the screen with one hand. Nothing may move.
- [ ] Pour a cup of water over the lids and into the trough. The electronics bays must stay dry, and the trough must drain.
- [ ] All lid, collar, pod and cover screws are in.

## Swapping a slot

Switch off the station. Open the lid, open the lever connectors, pull out the cable ends, and undo the four M5 screws. Fit the new slot, put the
cable ends back, switch on, and run this with the slot's number, then press its SEATED switch:

```bash
ckasa-station setup --only 3
```

No wire is cut. The slots after it are off until the new one is in, since the cable runs through each slot.
