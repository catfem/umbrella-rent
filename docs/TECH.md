# Why it is built this way

The brief said RFID or NFC, "or any better tech". We looked at the rest. NFC won, with two helpers.

## Knowing which umbrella

| | Good | Bad for umbrellas | |
|---|---|---|---|
| **NFC, 13.56 MHz** | Tags about NT$3–5 each, no battery, read at 1–4 cm: exactly one slot sees exactly one umbrella. Phones read them too | Water and metal right at the antenna hurt | **used** |
| UHF RFID, 920 MHz | Reads a whole rack at once from metres away | Can't say which *slot*, wet cloth and steel ribs swallow it, readers cost many times more, phones can't read it | no |
| 125 kHz RFID | Cheap, likes water | Phones can't read it, tags are easy to copy, and student cards are 13.56 MHz anyway | no |
| QR code on the handle | Free | Needs aiming, gets dirty, proves nothing about the slot | only for reports |
| Camera | No tags | Lighting, privacy, price | no |

Every collar has four tags, one on each face, so an umbrella reads whichever way round it goes in. They sit behind 1 mm of
plastic, never touch water or metal, and a student never has to aim.

## Knowing who

| | |
|---|---|
| **Student card** (數位學生證) | Already in every pocket. Fastest: tap, pull. We read only the serial number, and keep only a scrambled form of it. |
| **Student number + PIN** | For the day the card is at home. Five wrong tries lock it for a while. |
| **Phone, QR code** | The code on the screen changes every 30 seconds, so a photo sent to a friend doesn't open anything. |
| **Phone, tap** | Optional: an NTAG 424 DNA sticker signs every tap with a counter. A copied link has already been used. |
| **School account** | Google Workspace, and the city's single sign-on. No new password to forget. |

A card's serial number is not a secret, and someone determined could copy one. For a free umbrella with a name on every
loan that is a fair trade. It would not be for a wallet, which is why money never moves at the station.

## Knowing where a lost one is

| | |
|---|---|
| **Bluetooth beacon, heard by our own stations** | A year or more on a coin cell, NT$65–480, says "near the library". No subscription, and nobody else learns anything. **Used in the finder model.** |
| Apple Find My / Google Find Hub tag | Works all over the city. But it belongs to one person's account, so the office can't share it, and it would let the school follow a student around. The pod fits one if the school ever wants that. |
| GPS + mobile network | Dearer than the umbrella, a monthly fee, and someone has to charge it every few weeks. |

Stations only listen for beacons on their own list and throw everything else away unread. A place is written down only
once an umbrella is overdue, missing or lost.

## Holding the umbrella

* **A spring shuts the hook, a servo only opens it.** Whatever breaks (power, network, program), umbrellas stay locked
  and returns still click in. There is no state where someone stands in the rain and can't return an umbrella.
* **Each slot is its own small computer** on four wires, NT$41–96. One broken slot is one broken slot. It is swapped in minutes.
* **No solenoid:** it would be hot, hungry and loud, and fail in the wrong position.

## Keeping it cheap

The first design's station cost three to four times as much. What changed, and what we did not cut:

* **The station thinks inside the server.** A Raspberry Pi with a 7 inch screen, card and cooling costs NT$6,400–8,000 a
  station. The same program now runs on the server, once per station, and sends finished pictures to a NT$630–790 board with a
  2.8 inch touch screen. Only changes are sent, a few kilobytes at a time.
* **One circuit board instead of four modules.** The same board, 40 × 31 mm, runs a slot or the head. Boards ordered by the
  hundred arrive with their parts already soldered on, for NT$31–70 each.
* **Bought parts where they beat printed ones:** a wooden board instead of an aluminium frame, planter trays instead of a printed
  trough, a phone charger instead of a 12 V supply. Printing is kept for what no shop sells: the slots, the head, the collars.
* **Two colours of filament, three spools**, instead of seven colours.
* **Not cut:** steel pivot pins, metal servo gears, security screws, a fuse on every board, a certified charger, and the
  wall fixing. Those are what keep it standing and safe.

We also looked at a Raspberry Pi Zero 2 W with a small screen (dearer, and an SD card to look after), one board with the
antenna on it (hard to tune, and no saving in small numbers), and solenoids (hot, and locked or open in the wrong way).

## Keeping it going

* **RS-485** between slots, because it shrugs off the noise that servos make and long wires pick up. WiFi in every slot
  would mean eight passwords to renew and a crowded hallway at 5 pm.
* **Stations call the server.** No opening in the school's firewall, and a station behind any network works.
* **Network gone?** Returns work as always, since the hook is a spring. Cards seen here recently still get a free umbrella. The
  head remembers what happened and reports it when the line is back.
* **SQLite on one machine.** A school lends a few hundred umbrellas a day. A backup is one file.
