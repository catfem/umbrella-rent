#!/usr/bin/env python3
"""The parts list. One table, two outputs: docs/BOM.md to read, hardware/BOM.xlsx to calculate with.

    python3 hardware/bom.py        (needs openpyxl)

Prices are what the linked page asked on CHECKED, in NT$. Where a shop had one price, "high" is 30 % more.
Each part has three prices: for one station (whole packs, bought in Taiwan), from 10 stations and from 100.
"""
from math import ceil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHECKED = '2026-12-24'
USD = 33.1            # NT$ for a US dollar on that day
LANDED = 1.25         # freight, 5 % tax and the forwarder on top of a Chinese factory's asking price
STUDENTS = 3300
# Umbrellas are per station: a few more than there are slots, because some are always out
DEFAULTS = {'slots': 16, 'basic': 16, 'storm': 4, 'spare': 0.1}
ONE_LAYER = {**DEFAULTS, 'slots': 8, 'basic': 8, 'storm': 2}
SCALES = (1, 10, 100)

ruten = lambda i: ('露天', f'https://www.ruten.com.tw/item/{i}/')
find = lambda q: ('露天', f'https://www.ruten.com.tw/find/?q={q}')
pchome = lambda i: ('PChome', f'https://24h.pchome.com.tw/prod/{i}')
ali = lambda q: ('Alibaba', f'https://www.alibaba.com/{q}')
mic = lambda q: ('Made-in-China', f'https://{q}')
usd = lambda a, b: (round(a * USD * LANDED, 1), round(b * USD * LANDED, 1))


def r(zh, en, price, src, per, pack=1, unit='個', ten=None, hundred=None, bulk=None, spare=False, optional=False, note=''):
    """`per` is what one station, slot, umbrella and so on needs, `upper` what a second layer adds on top of its slots. `price` is for one pack, `ten` and `hundred` for one piece.
    Where no quantity price was found: the lower shop price for ten stations, and a fifth less for a hundred."""
    low, high = price if isinstance(price, tuple) else (price, ceil(price * 1.3))
    each = (low / pack, high / pack)
    guess = ten is None and hundred is None
    ten = ten or (each[0], sum(each) / 2)
    hundred = hundred or (ten[0] * 0.8, ten[1] * 0.8 if not guess else ten[0])
    return dict(zh=zh, en=en, low=low, high=high, src=src, per=per, pack=pack, unit=unit, ten=ten, hundred=hundred, bulk=bulk, guess=guess, spare=spare, optional=optional, note=note)


# Grams from the slicer, see PRINTING.md
BEIGE = {'station': 124, 'upper': 54, 'slot': 86}
RED = {'station': 102, 'slot': 37}

GROUPS = [
    ('電子零件', 'Electronics', [
        r('CKasa 電路板，空板 10 片', 'CKasa circuit board, 10 bare ones', (430, 600), ('JLCPCB', 'https://jlcpcb.com/help/article/how-much-does-shipping-cost'), {'station': 1, 'slot': 1}, pack=10, unit='片',
          ten=(50, 70), hundred=(31, 45), bulk=('JLCPCB', 'https://jlcpcb.com/help/article/pcb-assembly-price'), note='含運費，一次訂 20 片會比兩包便宜。10 站以上改買工廠焊好零件的。Shipping included; 20 in one order cost less than two packs. From 10 stations: with the small parts already soldered on'),
        r('板上的小零件，10 片份', 'Small parts for 10 boards', (270, 530), ('LCSC', 'https://www.lcsc.com/'), {'station': 1, 'slot': 1}, pack=10, unit='片', ten=(0, 0), hundred=(0, 0),
          note='清單：hardware/pcb/order/bom-*.csv，可直接上傳。List to upload'),
        r('ESP32-C3 SuperMini 開發板', 'ESP32-C3 SuperMini board', (53, 96), ruten(22648275849951), {'station': 1, 'slot': 1}, ten=usd(1.32, 2.19), hundred=usd(1.0, 1.4),
          bulk=ali('product-detail/ESP32-C3-SuperMini-Development-Board-ESP32_1601207065528.html'), spare=True),
        r('MG90S 金屬齒輪伺服馬達', 'MG90S metal-gear servo', (49, 76), find('MG90S'), {'slot': 1}, ten=usd(1.0, 1.52), hundred=usd(0.67, 1.12), bulk=ali('showroom/servo-mg90s-price.html'), spare=True),
        r('KW11-3Z 微動開關，直柄，10 個', 'KW11-3Z micro switches, plain lever, 10', (40, 60), ruten(21728682991869), {'slot': 2}, pack=10, spare=True),
        r('ESP32-2432S028R 觸控螢幕板，2.8 吋', 'ESP32-2432S028R board with 2.8 in touch screen', (633, 791), find('ESP32-2432S028R'), {'station': 1}, ten=usd(7.45, 9.7), hundred=usd(7.45, 7.45),
          bulk=ali('wholesale/development-board-touch.html'), note='俗稱 CYD，整台站的螢幕和網路。The screen and the Wi-Fi of the whole station'),
        r('RC522 讀卡模組 60 × 39.5 mm', 'RC522 reader, 60 x 39.5 mm', (51, 65), ruten(22647217451089), {'station': 1}, ten=usd(0.5, 1.4), hundred=usd(0.38, 0.6),
          bulk=ali('showroom/rc522-rfid-reader-writer.html'), note='全站只有一片，讀學生證。One for the whole station, for the student cards'),
        r('WS2812B 燈條 60 燈/m，1 m', 'WS2812B strip, 60 LEDs/m, 1 m', (78, 91), find('WS2812B+60%E7%87%88'), {'station': 5, 'slot': 4}, pack=60, unit='燈'),
        r('XH 2.54 4P 雙頭線，20 cm', 'XH 2.54 4-pin lead, both ends, 20 cm', (2, 14), ruten(22012369470961), {'slot': 1}, unit='條', spare=True, note='格和格之間。Between the slots'),
        r('XH 2.54 4P 雙頭線，22AWG，1 m', 'XH 2.54 4-pin lead, both ends, 22 AWG, 1 m', (20, 33), ruten(22409875808890), {'station': 1, 'upper': 1}, unit='條', note='主機到上、下兩層。From the head to each layer'),
        r('JST 1.25 4P 轉杜邦線，螢幕用', 'JST 1.25 4-pin to Dupont lead, for the screen', (8, 18), ruten(22630226700943), {'station': 2}, unit='條'),
        r('杜邦線 母對母 10 cm，40 條', 'Dupont leads, both ends female, 10 cm, 40', (8, 20), find('DIY_LAB+2075'), {'station': 7}, pack=40, unit='條', note='讀卡用，兩頭直接插。For the reader: plugs on at both ends'),
        r('杜邦線 母對母 30 cm，40 條', 'Dupont leads, both ends female, 30 cm, 40', (18, 57), ruten(22322830170617), {'station': 3, 'slot': 7}, pack=40, unit='條', note='剪成兩半，焊在燈條和開關上。Cut in half and soldered to the light strips and switches'),
        r('無源蜂鳴器', 'Passive buzzer', 7, ('傑森創工', 'https://www.jmaker.com.tw/search?q=蜂鳴器'), {'station': 1}),
        r('USB-C 充電頭，標示 5 V 3 A，有 BSMI', 'USB-C charger marked 5 V 3 A, with BSMI mark', (99, 299), ruten(22114580060661), {'station': 1}),
        r('USB-C 雙頭線，2 m', 'USB-C to USB-C cable, 2 m', (43, 69), ruten(21823172177876), {'station': 1}, unit='條'),
    ]),
    ('五金', 'Hardware', [
        r('木板 244 × 14 × 1.8 cm', 'Pine plank, 244 x 14 x 1.8 cm', (430, 560), ruten(22131261027692), {'station': 101, 'upper': 129}, pack=244, unit='cm', ten=(1.77, 2.3), note='裁成 64、64、65、36.5 cm 四段。價格依賣家的尺寸表按面積估。Cut into 64, 64, 65 and 36.5 cm. Price worked out by area from the shop’s range of sizes'),
        r('牆面螺絲 5 × 60 和 8 mm 尼龍壁虎', 'Wall screws 5 x 60 with 8 mm nylon plugs', (36, 108), ruten(22321779188224), {'station': 7, 'upper': 6}, pack=10, unit='組', note='依牆面材質，請總務處確認。Ask the school’s maintenance office'),
        r('M5 四爪螺帽', 'M5 pronged tee nut', (22, 100), ruten(22622779946804), {'station': 4, 'slot': 2}, pack=20, spare=True, note='螺紋段要 8 mm 以上，一包幾顆下單前確認。The threaded barrel must be 8 mm or longer. Check how many are in a pack'),
        r('M5 × 20 圓頭內六角，不鏽鋼', 'M5 x 20 button head, stainless', (28, 61), ruten(21916032010500), {'station': 4, 'slot': 2}, pack=20, spare=True),
        r('不鏽鋼圓柱銷 5 × 35', 'Steel dowel pin 5 x 35', (4, 20), ruten(21948933149171), {'slot': 2}),
        r('不鏽鋼扭簧，線徑 0.8、外徑 8、4 圈', 'Torsion spring, 0.8 wire, 8 outside, 4 coils', (13, 30), find('%E6%89%AD%E5%8A%9B%E5%BD%88%E7%B0%A7+0.8'), {'slot': 2}, spare=True),
        r('M3 × 10 沉頭防盜梅花螺絲', 'M3 x 10 countersunk security Torx', (20, 24), ruten(22625923526903), {'station': 8, 'slot': 4}, pack=10, spare=True, note='上蓋和主機。Lids and head'),
        r('M3 熱熔銅螺母，長 5.7，100 顆', 'M3 heat-set inserts, 5.7 long, 100', 81, find('M3+%E7%86%B1%E7%86%94+%E9%8A%85%E8%9E%BA%E6%AF%8D'), {'station': 4, 'slot': 4}, pack=100),
        r('小螺絲：M2 × 8 自攻、M3 × 12 頂絲、4 × 16 木螺絲', 'Small screws: M2 x 8 self-tapping, M3 x 12 set screws, 4 x 16 wood screws', (60, 120), find('M2+%E8%87%AA%E6%94%BB+%E8%9E%BA%E7%B5%B2'), {'station': 1, 'upper': 4, 'slot': 5}, pack=100, unit='顆', note='開關、舵臂、水槽架。伺服馬達的螺絲隨馬達附。For switches, servo arms and the gutter. The servos bring their own'),
        r('線槽 15 × 10 mm，有背膠，1 m', 'Cable duct 15 x 10 mm, self-adhesive, 1 m', (14, 28), ruten(21405109356523), {'station': 1}, unit='條'),
        r('長水盤或 PVC 方形天溝，64 × 11 × 4 cm', 'Long tray or square PVC gutter, 64 x 11 x 4 cm', (87, 420), ruten(22628065831676), {'upper': 1}, note='兩層之間接水。寬度不能超過 11 cm。Between the layers. No wider than 11 cm'),
        r('塑膠長水盤，約 45–60 cm', 'Long plastic drip tray, about 45 to 60 cm', (45, 139), ruten(21803601175521), {'station': 2}, note='花槽底盤，放地上接水。A planter tray on the floor'),
        r('告示：A3 列印加護貝', 'Sign: one A3 print, laminated', (20, 60), ('影印店 Print shop', '../hardware/sign/sign.pdf'), {'station': 1}, unit='張'),
        r('雙面膠、0.5 mm 泡棉膠、束帶', 'Double-sided tape, 0.5 mm foam tape, cable ties', (30, 60), find('%E9%9B%99%E9%9D%A2%E8%86%A0+%E6%9D%9F%E5%B8%B6'), {'station': 1}, unit='組'),
    ]),
    ('列印線材', 'Filament', [
        r('PETG 1 kg，米白', 'PETG 1 kg, light beige', (274, 344), ruten(22614401978004), BEIGE, pack=1000, unit='g', ten=(0.274, 0.344), hundred=usd(0.00296, 0.00439), bulk=ali('showroom/wholesale-petg-filament.html'), spare=True, note='插槽和主機。Slots and head'),
        r('PETG 1 kg，磚紅', 'PETG 1 kg, brick red', (274, 344), ruten(22614401978004), RED, pack=1000, unit='g', ten=(0.274, 0.344), hundred=usd(0.00296, 0.00439), bulk=ali('showroom/wholesale-petg-filament.html'), spare=True, note='上蓋、鎖鉤、主機面板。Lids, hooks, the head’s face'),
    ]),
    ('雨傘', 'Umbrellas', [
        r('基本款：23 吋自動直傘', 'Basic: 23 in stick umbrella, auto open', (99, 150), pchome('DXAB71-A900FH6LO'), {'basic': 1}, unit='把', ten=usd(1.86, 2.7), hundred=usd(1.71, 2.4),
          bulk=ali('product-detail/CHUVABAND-23-Inch-8k-Wholesale-Promotion_1601637745947.html'), note='或用失物招領的舊傘，0 元。鐵桿 8–14 mm，握把下要有 45 mm 裸露。Or unclaimed lost umbrellas, for nothing. Shaft 8 to 14 mm, 45 mm of it bare under the handle'),
        r('抗風款：27 吋十六骨', 'Storm: 27 in, 16 ribs', (199, 265), find('27%E5%90%8B+16%E9%AA%A8+%E7%9B%B4%E5%82%98'), {'storm': 1}, unit='把', ten=usd(2.15, 3.6), hundred=usd(2.08, 3.08), bulk=ali('showroom/16-ribs-umbrella.html'), note='只掛下層。Lower layer only'),
    ]),
]


def need(row, n, d):
    p = row['per']
    each = p.get('station', 0) + p.get('upper', 0) * (d['slots'] > 8) + sum(p.get(m, 0) * d[k] for m, k in (('slot', 'slots'), ('basic', 'basic'), ('storm', 'storm')))
    return each * n


def amount(row, n, d):
    """What is bought: whole packs for a few stations, single pieces above that"""
    q = need(row, n, d) * (1 + (d['spare'] if row['spare'] else 0))
    return ceil(round(q / row['pack'], 6)) * row['pack'] if n < 10 else ceil(round(q, 6))


def cost(row, n, d):
    q = amount(row, n, d)
    if n < 10:
        return tuple(q / row['pack'] * row[k] for k in ('low', 'high'))
    return tuple(q * v for v in row['ten' if n < 100 else 'hundred'])


def total(rows, n, d):
    return tuple(sum(cost(x, n, d)[i] for x in rows if not x['optional']) for i in (0, 1))


def money(n):
    return f'{n:,.0f}' if n >= 10 else f'{n:.2g}'


def span(a, b):
    return money(a) if money(a) == money(b) else f'{money(a)}–{money(b)}'


near = lambda n, to=100: f'{round(n / to) * to:,.0f}'
about = lambda t, to=100: near(t[0], to) if near(t[0], to) == near(t[1], to) else f'{near(t[0], to)}–{near(t[1], to)}'


def markdown():
    d = DEFAULTS
    empty = {'basic': 0, 'storm': 0}
    umbrellas = d['basic'] + d['storm']
    each = lambda x: {n: tuple(v / n for v in (sum(total(rows, n, x)[i] for _, _, rows in GROUPS) for i in (0, 1))) for n in SCALES}
    station, whole, single = each({**d, **empty}), each(d), each({**ONE_LAYER, **empty})
    out = [
        '# 材料與價格 Parts and prices', '',
        f"新台幣，{CHECKED} 查到的價格。一站兩層共 {d['slots']} 格，配 {umbrellas} 把傘（基本款 {d['basic']}、抗風款 {d['storm']}）。傘上什麼都不裝。",
        f"NT$, prices seen on {CHECKED}. One station has two layers, {d['slots']} slots in all, and {umbrellas} umbrellas. Nothing goes on the umbrellas.", '',
        '| 每站平均 Per station | 做 1 站 Building 1 | 一次 10 站 10 at once | 一次 100 站 100 at once |', '|---|---:|---:|---:|',
        '| 站點本身 The station itself | ' + ' | '.join(about(station[n]) for n in SCALES) + ' |',
        f'| **加上 {umbrellas} 把傘 With {umbrellas} umbrellas** | ' + ' | '.join(f'**{about(whole[n])}**' for n in SCALES) + ' |',
        '| 只裝一層，8 格 One layer, 8 slots | ' + ' | '.join(about(single[n]) for n in SCALES) + ' |', '',
        f"* **每一格 NT${near(station[1][0] / d['slots'], 10)}–{near(station[1][1] / d['slots'], 10)}**，上一版（一層、傘上有傘扣）是 650–1,100。That is per slot. The last version, one layer with collars, came to 650–1,100.",
        f'* 三站一起做，全校 {STUDENTS:,} 人每人大約 NT${near(sum(whole[1]) / 2 * 3 / STUDENTS, 1)}，付一次。Three stations come to about NT${near(sum(whole[1]) / 2 * 3 / STUDENTS, 1)} for each of {STUDENTS:,} students, once.',
        '* 先裝一層也可以，之後再往上加。One layer is enough to start with. The second goes on later.',
        '* 100 站是很多學校一起訂的價錢。A hundred stations means many schools ordering together.', '',
        '## 錢花在哪裡 Where the money goes', '',
        '| 每站平均 Per station | 1 站 | 10 站 | 100 站 |', '|---|---:|---:|---:|',
    ]
    for zh, en, rows in GROUPS:
        out.append(f'| {zh} {en} | ' + ' | '.join(about(tuple(v / n for v in total(rows, n, d)), 10) for n in SCALES) + ' |')
    out += ['',
        '**便宜在哪裡 What made it cheaper**', '',
        '| 以前 Before | 現在 Now | |', '|---|---|---|',
        '| 每把傘一個傘扣、四張標籤、八顆螺絲 a collar, four tags and eight screws on every umbrella | 什麼都不裝 nothing | 每把省 70–110 saved on each |',
        '| 每格一片讀卡板 a card reader in every slot | 全站一片 one for the station | 每格省 50–65 saved on each |',
        '| 一個主機帶 8 格 one head for 8 slots | 帶 16 格 for 16 | 主機的錢分成兩倍的格子 its cost is shared by twice as many |',
        '| Raspberry Pi、7 吋螢幕、記憶卡 | 一片現成的 2.8 吋觸控板 one ready-made touch board | 6,400–8,000 → 630–790 |',
        '| 鋁擠型機架 aluminium frame | 一片木板裁四段 one plank in four pieces | 2,150–3,400 → 430–560 |',
        '| 12 V 變壓器和兩個降壓模組 12 V supply and two converters | 手機充電器 a phone charger | 1,750–2,400 → 140–370 |', '',
        '## 還能更省 Cheaper still', '',
        '* **傘用失物招領的。** 沒人領的長傘直接掛上去就能借。Unclaimed umbrellas from lost property work as they are: just hang them up.',
        '* **用學校的 3D 列印機**，生活科技教室通常有。木板用工場的邊料。Use the school workshop’s printer, and an offcut for the board.',
        '* **先裝一層。** 主機照樣是一台，之後再往上加。Start with one layer and add the other later: the head stays the same.',
        '* **跟別校一起訂電路板。** 100 片以上，工廠焊好的一片只要 NT$50–70。Order boards with other schools: from 100, a soldered board is NT$50–70.', '',
        '## 每年 Every year', '',
        '| 一站 One station | 大約 About |', '|---|---:|',
        '| 電費：平均約 6 W，一年 53 度 Electricity: about 6 W, 53 kWh | 200 |',
        '| 補傘：五把裡壞或丟一把 New umbrellas: one in five breaks or goes missing | 480–700 |', '',
        '收入（可以設成 0）：抗風款一次 NT$5。一天借出一把，一學年 200 天就有 1,000。',
        'Income, which you may set to nothing: storm NT$5 a loan. One a day makes 1,000 in a school year of 200 days.', '',
        '**沒算進去 Not included:** 列印機和工具、工錢、伺服器（任何一台舊電腦都行）、網域、台灣賣家的運費。如果附近沒有插座，請合格電工加裝。',
        'A printer and tools, labour, a server (any old computer will do), a domain name, shipping inside Taiwan. If there is no socket nearby, have a qualified electrician add one.', '',
        '**App 上架 App stores:** Apple Developer US$99 一年，Google Play US$25 一次。可以不上架：用網頁就能借還。Optional: borrowing works from the web page too.', '',
        '改數量用 [BOM.xlsx](../hardware/BOM.xlsx)：黃色格子改了，數量、單價和總價會自己換。To try other numbers, edit the yellow cells in the workbook.', '',
    ]
    for zh, en, rows in GROUPS:
        out += [f'## {zh} {en}', '', '| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |', '|---|---:|---:|---:|---:|---:|---|']
        for x in rows:
            k = amount(x, 1, d) / x['pack']
            pack = f"{k:.0f} × {x['pack']:,} {x['unit']}" if x['pack'] > 1 else f"{k:.0f} {x['unit']}"
            name = f"{x['zh']}<br>{x['en']}" + (f"<br><sub>{x['note']}</sub>" if x['note'] else '')
            scale = 1000 if x['unit'] == 'g' else 1
            bulk = lambda t: '（含在板子裡 in the board）' if t == (0, 0) else ('~' if x['guess'] else '') + span(*(v * scale for v in t)) + ('/kg' if scale > 1 else '')
            src = f"[{x['src'][0]}]({x['src'][1]})" + (f"<br>[{x['bulk'][0]}]({x['bulk'][1]})" if x['bulk'] else '')
            out.append(f"| {name} | {need(x, 1, d):,.0f} | {pack} | {span(*cost(x, 1, d))} | {bulk(x['ten'])} | {bulk(x['hundred'])} | {src} |")
        out.append('')
    out += [
        '## 怎麼看價格 How to read the prices', '',
        '* 網拍價格天天在變，連結失效時用品名搜尋。Marketplace prices move daily. If a link is dead, search for the name.',
        '* 只查到一個價格時，高價用它加三成。Where only one price was found, "high" is 30 % more.',
        f'* 中國工廠的價格是網頁上的開價，不是報價，已乘上美元 {USD} 和 {LANDED}（運費、5 % 營業稅、報關）。下單前一定要重新詢價。',
        f'  Factory prices are asking prices from web pages, not quotes. They are multiplied by {USD} NT$ to the dollar and by {LANDED} for freight, tax and customs. Ask for a quote before you order.',
        '* 有 ~ 的沒查到大量價：10 站用台灣賣家的低價，100 站再少兩成，是估計。"~" means no quantity price was found. Those are estimates: the lower shop price for ten stations, a fifth less for a hundred.',
        '* 「買」多算一成備品並湊整包，所以會剩。"Buy" adds 10 % spares to small parts and rounds up to whole packs, so some is left over.',
        '* 戶外請改用 ASA，每公斤約 410–1,090。Outdoors, use ASA instead.', '',
        '> 這個版本還沒有做出實體。先做一格插槽，拿真的傘試過再買全部。',
        '> This version has not been built yet. Make one slot, try it with a real umbrella, then buy the rest.', '',
        'Generated by `hardware/bom.py`. Change the table there, not here.', '',
    ]
    (ROOT / 'docs/BOM.md').write_text('\n'.join(out), encoding='utf-8')
    return station, whole


def workbook():
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation
    wb = Workbook()
    ws = wb.active
    ws.title = 'Summary'
    font = lambda **k: Font(name='Arial', size=k.pop('size', 10), **k)
    head, ink, yellow = PatternFill('solid', fgColor='17363D'), '17262B', PatternFill('solid', fgColor='FFFF00')
    band, line = PatternFill('solid', fgColor='E3EAEA'), Border(bottom=Side(style='thin', color='C9D3D4'))
    num = '#,##0;(#,##0);-'

    def header(sheet, row, texts):
        for j, t in enumerate(texts, 1):
            c = sheet.cell(row, j, t)
            c.font, c.fill, c.alignment = font(bold=True, color='FFFFFF'), head, Alignment(wrap_text=True, vertical='center', horizontal='left' if j == 1 else 'center')

    ws['A1'] = '建傘 CKasa: 材料與價格 parts and prices'
    ws['A1'].font = font(size=16, bold=True, color=ink)
    ws['A2'] = f'黃色格子可以改，其他會自己算。Edit the yellow cells, the rest follows. NT$, prices seen on {CHECKED}.'
    fields = [('stations', '站點 Stations', 1), ('slots', '每站格數 Slots per station', DEFAULTS['slots']), ('basic', '每站基本款 Basic umbrellas per station', DEFAULTS['basic']),
              ('storm', '每站抗風款 Storm umbrellas per station', DEFAULTS['storm']),
              ('spare', '小零件備品 Spares for small parts', DEFAULTS['spare']), ('students', '學生人數 Students', STUDENTS)]
    cell = {}
    for i, (k, text, v) in enumerate(fields, 4):
        ws.cell(i, 1, text).font = font()
        c = ws.cell(i, 2, v)
        c.font, c.fill, c.number_format = font(color='0000FF', bold=True), yellow, '0%' if k == 'spare' else '#,##0'
        cell[k] = f'Summary!$B${i}'
    whole = DataValidation(type='whole', operator='between', formula1='0', formula2='100000', showErrorMessage=True, error='0–100000')
    ws.add_data_validation(whole)
    whole.add('B4:B7')
    ws['C4'] = '1–9 站用零售整包價，10 站起和 100 站起用大量單價。Shop packs up to 9 stations, quantity prices from 10 and from 100.'
    ws['C5'] = '8 以下算一層，超過 8 算兩層。Up to 8 counts as one layer, more than 8 as two.'

    pt = wb.create_sheet('Parts')
    cols = ['組 Group', '品項', 'Item', '備註 Note', '每站 per station', '第二層 second layer', '每格 per slot', '每基本款 per basic', '每抗風款 per storm',
            '備品 Spares?', '每包 Pack', '單位 Unit', '1 站：一包低 Pack low', '1 站：一包高 Pack high', '10 站：單價低 Each low', '10 站：單價高 Each high', '100 站：單價低 Each low', '100 站：單價高 Each high',
            '需要 Need', '買多少 Buy (pieces)', '小計低 Low', '小計高 High', '大量價是估計？ Quantity price estimated?', '哪裡買 Where', '連結 Link', '大量 Quantity link']
    header(pt, 1, cols)
    n = 2
    for zh, en, rows in GROUPS:
        for x in rows:
            p, st = x['per'], cell['stations']
            each = f"E{n}+F{n}*IF({cell['slots']}>8,1,0)+G{n}*{cell['slots']}+H{n}*{cell['basic']}+I{n}*{cell['storm']}"
            spare = f'S{n}*(1+IF(J{n}="yes",{cell["spare"]},0))'
            sub = lambda a, b, c: f'=T{n}*IF({st}<10,{a}{n}/K{n},IF({st}<100,{b}{n},{c}{n}))'
            vals = [f'{zh} {en}', x['zh'], x['en'], x['note'], *(p.get(k, 0) for k in ('station', 'upper', 'slot', 'basic', 'storm')),
                    'yes' if x['spare'] else 'no', x['pack'], x['unit'], x['low'], x['high'], *(round(v, 4) for v in (*x['ten'], *x['hundred'])),
                    f'={st}*({each})', f'=IF({st}<10,ROUNDUP(ROUND({spare}/K{n},6),0)*K{n},ROUNDUP(ROUND({spare},6),0))', sub('M', 'O', 'Q'), sub('N', 'P', 'R'),
                    'yes' if x['guess'] else 'no', x['src'][0], x['src'][1], x['bulk'][1] if x['bulk'] else '']
            for j, v in enumerate(vals, 1):
                c = pt.cell(n, j, v)
                linked = isinstance(v, str) and v.startswith('=')
                c.font = font(color='008000' if linked else '0000FF' if 5 <= j <= 18 and j not in (10, 12) else '000000')
                c.border, c.alignment = line, Alignment(vertical='center', wrap_text=j in (2, 3, 4))
                if 5 <= j <= 22 and j not in (10, 12):
                    c.number_format = '#,##0.00;(#,##0.00);-' if 15 <= j <= 18 else num
            for j in (25, 26):
                link = pt.cell(n, j)
                if link.value and link.value.startswith('http'):
                    link.hyperlink, link.font = link.value, font(color='1B626B', underline='single')
            n += 1
    last = n - 1
    for j, w in enumerate([18, 32, 34, 40, 9, 9, 9, 9, 9, 9, 8, 7, 9, 9, 9, 9, 9, 9, 9, 10, 10, 10, 12, 13, 46, 46], 1):
        pt.column_dimensions[get_column_letter(j)].width = w
    pt.row_dimensions[1].height = 58
    pt.freeze_panes = 'D2'
    pt.auto_filter.ref = f'A1:Z{last}'

    top = 13
    header(ws, top, ['組 Group', '低 Low (NT$)', '高 High (NT$)'])
    i = top + 1
    for zh, en, _ in GROUPS:
        ws.cell(i, 1, f'{zh} {en}').font = font()
        for j, col in ((2, 'U'), (3, 'V')):
            c = ws.cell(i, j, f'=SUMIFS(Parts!${col}$2:${col}${last},Parts!$A$2:$A${last},$A{i})')
            c.font, c.number_format = font(color='008000'), num
        for j in (1, 2, 3):
            ws.cell(i, j).border = line
        i += 1
    tot = i
    for text, f in (('合計 Total', lambda c: f'=SUM({c}{top + 1}:{c}{tot - 1})'), ('每站 Per station', lambda c: f'=IF($B$4>0,{c}{tot}/$B$4,0)'), ('每位學生 Per student', lambda c: f'=IF($B$9>0,{c}{tot}/$B$9,0)')):
        ws.cell(i, 1, text)
        for j, c in ((2, 'B'), (3, 'C')):
            ws.cell(i, j, f(c)).number_format = '#,##0.0' if 'student' in text else num
        for j in (1, 2, 3):
            ws.cell(i, j).font = font(bold=i == tot)
            if i == tot:
                ws.cell(i, j).fill = band
        i += 1
    notes = [
        '藍字是查到的價格和用量，黑字和綠字是公式。Blue: prices and amounts typed in. Black and green: formulas.',
        '只查到一個價格時，高價用它加三成。Where only one price was found, High is 30 % more.',
        f'工廠開價已乘上美元 {USD} 和 {LANDED}（運費、稅、報關）。不是報價。Factory asking prices times {USD} and {LANDED} for freight, tax and customs. Not quotes.',
        '沒算進去：列印機、工具、工錢、台灣賣家運費、伺服器、網域。Not included: printer, tools, labour, shipping inside Taiwan, server, domain.',
        '要改品項，改 hardware/bom.py 再重新產生，或直接在 Parts 分頁改。To change items, edit hardware/bom.py and run it, or edit the Parts sheet.',
    ]
    for k, t in enumerate(notes, i + 1):
        ws.cell(k, 1, t)
    for row in ws.iter_rows():
        for c in row:
            if c.value is not None and c.font.name != 'Arial':
                c.font = font(color='445459')
    for col, w in (('A', 42), ('B', 16), ('C', 16)):
        ws.column_dimensions[col].width = w
    ws.sheet_view.showGridLines = False
    pt.sheet_view.showGridLines = False
    for sheet in (ws, pt):
        sheet.page_setup.orientation, sheet.page_setup.fitToWidth, sheet.page_setup.fitToHeight = 'landscape', 1, 0
        sheet.sheet_properties.pageSetUpPr.fitToPage = True
    wb.save(ROOT / 'hardware/BOM.xlsx')


if __name__ == '__main__':
    station, whole = markdown()
    workbook()
    for n in SCALES:
        print(f'{n:>3} stations: NT${about(station[n])} each, NT${about(whole[n])} with umbrellas')
