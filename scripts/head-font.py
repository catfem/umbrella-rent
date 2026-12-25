#!/usr/bin/env python3
"""Cuts Noto Sans TC down to what the small screen can show: Big5 level 1 (5,401 common characters),
kana-free punctuation and ASCII. Names with a rarer character show a circle instead.

    python3 scripts/head-font.py path/to/@expo-google-fonts/noto-sans-tc     (needs fonttools)
"""
import json, sys
from fontTools import subset
from fontTools.ttLib import TTFont

chars = {chr(c) for c in range(0x20, 0x7F)} | set('·…—–‧、。，！？：；「」『』（）％～→←↑↓×○●°＋－／')
for hi in range(0xA4, 0xC7):
    for lo in [*range(0x40, 0x7F), *range(0xA1, 0xFF)]:
        try: chars.add(bytes([hi, lo]).decode('big5'))
        except UnicodeDecodeError: pass
chars |= set('峯堃喆珮琍淼犇鑫昇祐偉瑋靜鎮麪裏着綫啓峰群台')
out = {}
for weight, name in ((500, '500Medium/NotoSansTC_500Medium.ttf'), (700, '700Bold/NotoSansTC_700Bold.ttf')):
    f = TTFont(f'{sys.argv[1]}/{name}')
    o = subset.Options(layout_features=[], hinting=False, name_IDs=[0, 1, 2, 6, 13, 14], notdef_outline=True)
    s = subset.Subsetter(o)
    s.populate(text=''.join(chars)); s.subset(f)
    # (name 6 has to stay: without it the renderer ignores the font)
    # Both weights under one family name, so font-weight picks between them
    for r in f['name'].names:
        if r.nameID in (1, 2): r.string = 'Noto Sans TC' if r.nameID == 1 else ('Bold' if weight == 700 else 'Regular')
    f['OS/2'].usWeightClass = weight
    f.save(f'apps/server/assets/NotoSansTC-{weight}.ttf')
    cmap, hmtx, upm = f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm
    out[weight] = [round(hmtx[cmap[c]][0] / upm, 3) for c in range(0x20, 0x7F)]
    out['chars'] = ''.join(sorted(chr(c) for c in cmap if c > 0x7E))
json.dump(out, open('apps/server/assets/font-metrics.json', 'w'), ensure_ascii=False, separators=(',', ':'))
