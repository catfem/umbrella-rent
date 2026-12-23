# Wiring

Low voltage only: a sealed 12 V adapter plugs into the wall **outside the wet area**, and nothing in the station sees
more than 12 V. Unplug it before you touch a wire.

```
 12 V adapter ──► fuse 5 A ──► converter 1, 12→5 V, 5 A ──► Raspberry Pi, screen, card reader board
                         └──► converter 2, 12→5 V, 5 A ──► the slots' 5 V, nothing else

 Raspberry Pi USB ──► USB-RS485 adapter ──► A, B ──► card reader board ──► slot 1 ──► slot 2 ──► … ──► slot 8
```

The Pi has its own converter, so a servo that gets stuck can't make it restart. The grounds are joined. Set both
converters to **5.1 V** with a meter *before* you connect anything to them.

## The bus: four wires through every slot

| Wire | Colour we use | |
|---|---|---|
| 5 V | red | 0.75 mm² (18 AWG) |
| GND | black | 0.75 mm². Shared by everything, converters and USB adapter included |
| A | yellow | twist A and B around each other |
| B | blue | |

* One line, down the left mast, into slot 1 and on from slot to slot. Every slot has four 3-way lever connectors
  (WAGO 221-413 or alike), one for each wire: in, out, and the slot itself. Nothing is cut or soldered to swap a slot.
* 120 Ω between A and B at **both ends** of the line, and nowhere else: one at the USB adapter, one in slot 8. Many
  boards have one soldered on already. Take it off all of them, and leave out the first one if your USB adapter has its own.
* If no slot answers, swap A and B. Makers don't agree on which is which, and it does no harm.

## Inside a slot

| ESP32-C3 SuperMini | goes to | |
|---|---|---|
| 5V, G | the bus | |
| 3.3 | RC522 `3.3V` and `RST` | **Never 5 V: it kills the reader** |
| GPIO 4 | RC522 `SCK` | |
| GPIO 5 | RC522 `MISO` | |
| GPIO 6 | RC522 `MOSI` | |
| GPIO 7 | RC522 `SDA` (this is SS) | |
| GPIO 0 | `SEATED` switch, other leg to G | at the back of the throat |
| GPIO 1 | `LOCKED` switch, other leg to G | on the hook's tail |
| GPIO 3 | 330 Ω, then light strip `DIN` | |
| GPIO 10 | servo signal (orange) | servo red to 5 V, brown to G, with the 1000 µF capacitor across the two, stripe to G |
| GPIO 20 | RS-485 module: its receive data out | labelled `TXD` or `RO` |
| GPIO 21 | RS-485 module: its send data in | labelled `RXD` or `DI` |

Leave GPIO 2, 8 and 9 empty. They decide how the chip starts.

* **Light strips:** two pieces of 5 LEDs, one on each side of the mouth, both on the same wires. Put one 1N4007 diode in
  their 5 V wire (stripe towards the strips). It lowers them to about 4.3 V, so they understand the 3.3 V
  signal reliably.
* **RS-485 module:** the "auto direction" kind, with no DE or RE pin. Power it from 3.3 V.
* **Switches:** use `COM` and `NO`.
* The reader's wires stay under 10 cm.

## The card reader board (kiosk)

The same board with the `kiosk` firmware. Differences: 12-pixel ring instead of the strip (GPIO 3), a **passive** buzzer
between GPIO 10 and G instead of a servo, and no switches.

## The Raspberry Pi

| Pi 4 | goes to |
|---|---|
| USB-C | converter 1, through a USB-C lead with bare ends |
| DISPLAY socket (flat cable) | the screen's DSI socket, contacts as shown in the screen's leaflet |
| Pin 2 (5V) and pin 6 (GND) | the screen's power lead |
| any USB port | the USB-RS485 adapter |
| Ethernet, or WiFi | the school network |

The screen is upright by nature (720 × 1280), so nothing has to be turned in the settings.

## Before the lid goes on

1. Meter: no short between 5 V and G, 5.1 V at the first and the last slot with all of them plugged in.
2. `ckasa-station check` lists every slot as `ok`.
3. Push a collar in with the power **off**. It must click and hold.
4. Power on, unlock each slot from the console, and pull the collar out.
5. A dab of silicone on every screw terminal, and a drip loop in every cable that enters the station.
