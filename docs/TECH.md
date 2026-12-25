# Why it is built this way

The umbrella is an ordinary umbrella. Nothing is glued, clamped or hidden on it. Everything that locks, lights, counts or thinks is on
the base on the wall, and the only thing the system wants to know is **which student has one**.

## Nothing on the umbrella

| | |
|---|---|
| **How it is held** | A hook closes around the bare metal shaft just under the handle. The handle is too thick to drop through and the ribs are too thick to be lifted out. |
| **What the base notices** | Two small switches in every slot: *something is in here*, and *the hook is shut*. That is all. |
| **Who has it** | The card that was tapped just before an umbrella left, until the same card is tapped after one is hung up. |
| **What fits** | Straight umbrellas with a shaft of 8 to 14 mm. Folding ones do not. |

What this buys: a new umbrella is ready the moment it is hung up. Lost property works too. There are no batteries and no stickers to fall
off, and nothing to register. What it costs:

* **Returning needs a tap**, before or after hanging it up. Without one the base knows that an umbrella came back, but not whose. The slot
  and the screen ask for it, and the card still counts ten minutes later. After that the student says so on the phone, or the office picks the name from a list.
* **Umbrellas are alike to it.** Someone could hang up another umbrella than the one they took, or tap for one that a friend just hung up. The
  office sees who hung up what is in each slot, and when. For a school umbrella that is enough.
* **It never knows where an umbrella is**, only that a student has it. That was the wish, and it is also the least to explain to parents.

## Knowing who

| | |
|---|---|
| **Student card** (數位學生證) | Already in every pocket. Fastest: tap, pull. We read only the serial number, and keep only a scrambled form of it. |
| **Student number + PIN** | For the day the card is at home. Five wrong tries lock it for a while. |
| **Phone, QR code** | The code on the screen changes every 30 seconds, so a photo sent to a friend doesn't open anything. |
| **Phone, tap** | Optional: an NTAG 424 DNA sticker on the base signs every tap with a counter. A copied link has already been used. |
| **School account** | Google Workspace, and the city's single sign-on. No new password to forget. |

A card's serial number is not a secret, and someone determined could copy one. For a free umbrella with a name on every
loan that is a fair trade. It would not be for a wallet, which is why money never moves at the station.

## Holding the umbrella

* **A spring shuts the hook, a servo only opens it.** Whatever breaks (power, network, program), umbrellas stay locked
  and can still be hung up. Nobody is left standing with an umbrella they can't return.
* **Two layers of eight.** Twice the umbrellas on the same piece of wall, with one screen, one card reader and one charger for all of them.
  Short umbrellas hang above, long ones below. A drip gutter in between keeps the lower ones dry.
* **Nobody has to reach up.** The lower layer takes every umbrella. The screen offers a lower one, and a student can choose
  that for good on their page.
* **Each slot is its own small computer** on four wires. One broken slot is one broken slot, swapped in minutes.
* **No solenoid:** it would be hot, hungry and loud, and fail in the wrong position.

## Keeping it cheap

* **One card reader for the whole station** instead of one in every slot, and nothing at all to buy for each umbrella but the umbrella.
* **The station thinks inside the server.** A Raspberry Pi with a 7 inch screen, card and cooling costs NT$6,400–8,000 a
  station. The same program runs on the server, once per station, and sends finished pictures to a NT$630–790 board with a
  2.8 inch touch screen. Only changes are sent, a few kilobytes at a time.
* **One circuit board**, 40 × 31 mm, runs a slot or the head. Boards ordered by the hundred arrive with their parts already
  soldered on, for NT$31–70 each.
* **Bought parts where they beat printed ones:** a pine plank, planter trays, a phone charger. Printing is kept for what no shop sells.
* **Not cut:** steel pivot pins, metal servo gears, security screws, a fuse on every board, a certified charger, and the
  wall fixing. Those are what keep it standing and safe.

## Keeping it going

* **RS-485** between slots, because it shrugs off the noise that servos make and long wires pick up. WiFi in every slot
  would mean sixteen passwords to renew and a crowded hallway at 5 pm.
* **Stations call the server.** No opening in the school's firewall, and a station behind any network works.
* **Network gone?** Umbrellas can be hung up as always, since the hook is a spring. Cards seen here recently still get a free umbrella
  and can still return one. The head remembers what happened and reports it when the line is back.
* **SQLite on one machine.** A school lends a few hundred umbrellas a day. A backup is one file.

## Later, if the school wants it

Neither of these is built. Both are here so that nobody has to look them up again.

**No tap at all, like Decathlon.** Its checkout knows what lies in the box because
[every product carries an RFID tag](https://www.nfcw.com/?p=62056). For us that means a sticker on every umbrella again and a reader in every slot
or a stronger one for the whole rack. It would save the tap when returning, and tell umbrellas apart. The circuit board still has the
plug for a reader, so it could be added slot by slot. It is the first thing to try if too many students forget to tap.

**Face recognition.** It would save taking the card out. It would also mean a camera in the hallway, a computer strong enough to use it, and a store of
students' faces. The Ministry of Education's
[guide for schools](https://www.itc.ntnu.edu.tw/wp-content/uploads/2023/12/校園使用生物特徵辨識技術個人資料保護指引.pdf) asks for the student's consent and, for anyone under age, a
parent's too, and for another way in for those who say no. So the card reader would have to stay anyway. We would not start with it.
