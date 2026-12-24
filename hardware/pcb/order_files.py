#!/usr/bin/env python3
"""Turns KiCad's exports into the files JLCPCB and similar factories ask for. Run through export.sh."""
import csv, os, zipfile
import pcbnew
from make_board import PARTS

# value or footprint -> (part number at LCSC, what it is)
LCSC = {
    '10k': ('C17414', 'Resistor 10 kOhm 0805'), '330': ('C17630', 'Resistor 330 Ohm 0805'), '5.1k': ('C27834', 'Resistor 5.1 kOhm 0805'),
    '100n': ('C49678', 'Capacitor 100 nF 0805'), '470u 10V': ('C350136', 'Capacitor 470 uF 10 V, 8 x 11.5 mm'),
    'M7': ('C95872', 'Diode M7 SMA'), '1.1A': ('C69691', 'Resettable fuse 1.1 A 1812'), 'SP3485': ('C8963', 'RS-485 transceiver SP3485 SOIC-8'),
    '2N7002': ('C8545', 'MOSFET 2N7002 SOT-23'), 'USB-C 5V 3A': ('C456012', 'USB-C socket, power only, 6 pins'),
    'BUS IN': ('C144395', 'JST XH 4-pin header B4B-XH-A'), 'BUS OUT': ('C144395', 'JST XH 4-pin header B4B-XH-A'),
}
# The factory's zero degrees is not KiCad's for these. Look at the preview before paying all the same.
TURN = {'SOIC-8': 270, 'SOT-23': 180, 'CP_Radial': 180}

by_hand = [r for r, p in PARTS.items() if p[2] not in LCSC]
pos = {r['Ref']: r for r in csv.DictReader(open('order/pos.csv'))}
# KiCad measures plugs from their first pin, factories from the middle
for fp in pcbnew.LoadBoard('ckasa-node.kicad_pcb').GetFootprints():
    r = fp.GetReference()
    if r in ('J1', 'J2', 'C1'):
        at = [p.GetPosition() for p in fp.Pads()]
        for key, v, sign in (('PosX', [a.x for a in at], 1), ('PosY', [a.y for a in at], -1)):
            pos[r][key] = str(sign * pcbnew.ToMM((min(v) + max(v)) // 2))
for board, who in (('slot', {'all'}), ('head', {'all', 'head'})):
    fitted = [r for r, p in PARTS.items() if p[-1] in who and p[2] in LCSC]
    groups = {}
    for r in fitted:
        groups.setdefault(LCSC[PARTS[r][2]], []).append(r)
    with open(f'order/bom-{board}.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['Comment', 'Designator', 'Footprint', 'LCSC Part #'])
        for (no, name), refs in groups.items():
            w.writerow([name, ','.join(refs), PARTS[refs[0]][1], no])
    with open(f'order/cpl-{board}.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation'])
        for r in fitted:
            p = pos.get(r)
            if not p:
                raise SystemExit(f'{r} is missing from the position file')
            turn = next((t for k, t in TURN.items() if PARTS[r][1].startswith(k)), 0)
            w.writerow([r, f"{float(p['PosX']):.3f}mm", f"{float(p['PosY']):.3f}mm", 'Top', int((float(p['Rot']) + turn) % 360)])
    print(f'{board}: {len(fitted)} parts in {len(groups)} kinds')
with zipfile.ZipFile('order/ckasa-node-gerbers.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for n in sorted(os.listdir('order/gerbers')):
        z.write(f'order/gerbers/{n}', n)
print('soldered by hand:', ' '.join(by_hand))
