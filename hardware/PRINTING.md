# Printing the station

Everything here is for one station with **8 slots and 24 umbrellas**. The model, with every part in place
and an animated build plan, is in the [3D Builds artifact](https://claude.ai/artifact/K3ZH4ym2FBMVKiUj1fA6mu)
(private until its owner shares it). The build steps are in [ASSEMBLY.md](ASSEMBLY.md).

![The station](renders/station.png)

**Print one slot and one collar first**, and check that the collar slides in, clicks and holds. That is
about 18 hours of printing. Only then print the rest.

## Settings

| Setting | Value |
|---|---|
| Material | PETG (ASA outdoors). Dry it first: damp PETG prints weak |
| Bed | 220 x 220 mm or larger, 250 mm tall |
| Nozzle and layer | 0.4 mm nozzle, 0.2 mm layers |
| Temperatures | nozzle 240 C, bed 80 C (follow the spool's label if it differs) |
| Supports | **none, for any part** |
| Top and bottom | 5 top layers, 4 bottom layers |
| Infill pattern | gyroid |
| Walls and infill | per part, in the tables. **The strength depends on them, so do not lower them** |

The STL files in `stl/` already lie the way they print. Do not turn them: the layer direction is part of the
strength. The `print/*.3mf` files are the same parts laid out on 220 mm beds, with walls and infill set.
`step/` has the same parts for CAD.

## Parts

### Smart slots: 1,569 g, 118 h

| STL | Qty | Colour | Walls | Infill | On the bed | g each | h each | g total | h total |
|---|---:|---|---:|---:|---|---:|---:|---:|---:|
| `slot_body` | 8 | beige `#DDD6C6` | 5 | 25% | floor down | 137.8 | 10.60 | 1,102 | 84.8 |
| `slot_lid` | 8 | red `#A63D2F` | 4 | 40% | top face down | 37.5 | 2.74 | 300 | 21.9 |
| `pawl` | 8 | amber `#E0A33A` | 6 | 100% | top face down | 16.2 | 1.04 | 130 | 8.3 |
| `servo_arm` | 8 | dark `#2F3A44` | 4 | 100% | flat side down | 0.9 | 0.11 | 7.2 | 0.9 |
| `diffuser_icon` | 8 | natural (clear) PETG | 2 | 100% | front face up | 1.8 | 0.12 | 14 | 1.0 |
| `diffuser_1` to `diffuser_8`, one of each | 8 | natural (clear) PETG | 2 | 100% | front face up | 1.8 | 0.12 | 14 | 1.0 |
| `cable_inlet` | 1 | beige `#DDD6C6` | 3 | 40% | flange down | 0.6 | 0.08 | 0.6 | 0.1 |
| `cable_plug` | 1 | beige `#DDD6C6` | 3 | 40% | flange down | 0.7 | 0.06 | 0.7 | 0.1 |

### Collars and tracker pods: 859 g, 77 h

| STL | Qty | Colour | Walls | Infill | On the bed | g each | h each | g total | h total |
|---|---:|---|---:|---:|---|---:|---:|---:|---:|
| `collar_half_shaft10` | 24 | khaki `#C2A878`: 12 Basic | 6 | 60% | split face down | 15.5 | 1.38 | 372 | 33.1 |
| `collar_half_shaft10` | 12 | red `#A63D2F`: 6 Storm | 6 | 60% | split face down | 15.5 | 1.38 | 186 | 16.6 |
| `collar_half_shaft10` | 12 | teal `#1F6F78`: 6 Finder | 6 | 60% | split face down | 15.5 | 1.38 | 186 | 16.6 |
| `pod_tray` | 6 | teal `#1F6F78` | 4 | 50% | back down | 13.5 | 1.30 | 81 | 7.8 |
| `pod_cap` | 6 | teal `#1F6F78` | 4 | 50% | front down | 5.6 | 0.46 | 34 | 2.8 |

### Kiosk head: 711 g, 45 h

| STL | Qty | Colour | Walls | Infill | On the bed | g each | h each | g total | h total |
|---|---:|---|---:|---:|---|---:|---:|---:|---:|
| `kiosk_upper` | 1 | beige `#DDD6C6` | 4 | 20% | screen face down | 200.4 | 13.39 | 200 | 13.4 |
| `kiosk_lower` | 1 | beige `#DDD6C6` | 4 | 20% | face down | 145.0 | 9.99 | 145 | 10.0 |
| `kiosk_cover_upper` | 1 | teal `#1F6F78` | 4 | 40% | outside down | 101.8 | 6.74 | 102 | 6.7 |
| `kiosk_cover_lower` | 1 | teal `#1F6F78` | 4 | 40% | outside down | 41.7 | 2.85 | 42 | 2.9 |
| `kiosk_bracket` | 2 | dark `#2F3A44` | 8 | 100% | sloped plate down | 107.6 | 5.92 | 215 | 11.8 |
| `screen_clip` | 4 | dark `#2F3A44` | 4 | 100% | flat side down | 1.8 | 0.12 | 7.2 | 0.5 |

### Drip trough: 1,140 g, 76 h

| STL | Qty | Colour | Walls | Infill | On the bed | g each | h each | g total | h total |
|---|---:|---|---:|---:|---|---:|---:|---:|---:|
| `trough` | 4 | teal `#1F6F78` | 4 | 25% | underside down | 218.3 | 14.45 | 873 | 57.8 |
| `grille` | 4 | dark `#2F3A44` | 3 | 40% | flat side down | 66.6 | 4.65 | 266 | 18.6 |

Umbrellas with an 8, 12 or 14 mm shaft: print `collar_half_shaft8`, `collar_half_shaft12` or `collar_half_shaft14`
instead of `collar_half_shaft10`. They weigh 14 to 16 g each. The two halves of a collar are the same part. The tracker pod is
exported for a 10 mm shaft only. For another size, change *Umbrella shaft* in the model and export it again.

The 12 / 6 / 6 split between Basic, Storm and Finder is a suggestion. Print the colours you need.

## Totals

| Group | g | h |
|---|---:|---:|
| Smart slots | 1,569 | 118 |
| Collars and tracker pods | 859 | 77 |
| Kiosk head | 711 | 45 |
| Drip trough | 1,140 | 76 |
| **Total** | **4,279** | **316** |

| Colour | g | kg to buy, with 10% spare |
|---|---:|---:|
| beige `#DDD6C6` | 1,449 | 1.59 |
| teal `#1F6F78` | 1,317 | 1.45 |
| dark `#2F3A44` | 496 | 0.55 |
| red `#A63D2F` | 486 | 0.53 |
| khaki `#C2A878` | 372 | 0.41 |
| amber `#E0A33A` | 130 | 0.14 |
| natural (clear) PETG | 29 | 0.03 |

Weights and times come from slicing every STL with PrusaSlicer 2.7 at 40 to 80 mm/s with the settings above.
A fast printer needs roughly half the time. No part has been printed yet, so expect small differences.

## Print files

| File in `print/` | What to print | Times |
|---|---|---:|
| `slot_module-plate-1`, `-2` | one full slot with number 1, and the two halves of a khaki collar | 1 |
| `slot_number_2` to `slot_number_8` | the number windows for the other slots | 1 each |
| `cable_inlet`, `cable_plug` | the two ends of the row | 1 each |
| `collar_half_khaki`, `_red`, `_teal` | one collar half | 24, 12, 12 in total |
| `tracker_pod` | tray and cap | 6 |
| `kiosk_head-plate-1` to `-4` | the whole kiosk head | 1 each |
| `trough_segment`, `trough_grille` | one segment, one grille | 4 each |

For slots 2 to 8, print the slot's parts from `stl/` and leave out the number 1 window and the collar.
Each 3MF is in one colour, so load the filament that the table names for each part.

## Strength: what was calculated

These are computer estimates for the printed parts as sliced above, with weak layer bonds taken into account.
**They are estimates, not a test of a real part.** The goal was a safety factor of 2 or more.

| Load | Part | Safety factor | Result |
|---|---|---:|---|
| 200 N pull on a locked umbrella | slot body | 2.15 | estimated pass |
| 200 N pull | hook (pawl) | 7.31 | estimated pass |
| 200 N pull | collar | 4.54 | estimated pass |
| 200 N pull | lid, which holds the top of the pivot pin | 2.94 | estimated pass |
| 200 N lift on an umbrella | lid | 2.04 | estimated pass |
| 10 kg leaning on the front of one slot | slot body | 2.36 | estimated pass |
| 150 N push on the screen | kiosk bracket | 2.32 | estimated pass |
| 150 N pull on the screen | kiosk bracket | 2.92 | estimated pass |

* 20 kg on the front of one slot did **not** reach the goal, so treat 10 kg as the limit.
* A badly printed part (damp filament, cold nozzle, poor layer bonds) could break at 0.69 to 0.95 times these loads.
  So **pull every finished slot once with 200 N (a 20 kg luggage scale)** before students use it, and throw away any that crack.
* Long-term creep, fatigue, sunlight and heat above about 60 C were not calculated.
* Ask someone qualified to check the design and the wall fixing before the school puts it into use.
