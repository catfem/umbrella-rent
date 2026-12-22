#!/usr/bin/env python3
"""The parts list. One table, two outputs: docs/BOM.md to read, hardware/BOM.xlsx to calculate with.

    python3 hardware/bom.py        (needs openpyxl)

Prices are what the linked page asked on CHECKED, in NT$. Where a shop had one price, "high" is 30 % more.
"""
from math import ceil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHECKED = '2026-12-22'
DEFAULTS = {'stations': 1, 'slots': 8, 'basic': 12, 'storm': 6, 'finder': 6, 'spare': 0.1}

ruten = lambda i: ('露天', f'https://www.ruten.com.tw/item/{i}/')
pchome = lambda i: ('PChome', f'https://24h.pchome.com.tw/prod/{i}')
jmaker = lambda q: ('傑森創工', f'https://www.jmaker.com.tw/search?q={q}')


def r(zh, en, price, src, per, pack=1, unit='個', spare=False, optional=False, note=''):
    """`per` is what one station, slot, umbrella and so on needs. `price` is for one pack."""
    low, high = price if isinstance(price, tuple) else (price, ceil(price * 1.3))
    return dict(zh=zh, en=en, low=low, high=high, src=src, per=per, pack=pack, unit=unit, spare=spare, optional=optional, note=note)


def petg(zh, en, per, note):
    return r(f'PETG 1 kg，{zh}', f'PETG 1 kg, {en}', (606, 759), ruten(22622799958685), per, pack=1000, unit='g', spare=True, note=note)


GROUPS = [
    ('插槽', 'Slots', [
        r('ESP32-C3 SuperMini 開發板', 'ESP32-C3 SuperMini board', (58, 96), ruten(21740190106854), {'station': 1, 'slot': 1}, spare=True, note='傑森創工 85 起'),
        r('RC522 讀卡模組 60 × 39.5 mm', 'RC522 reader, 60 x 39.5 mm', 65, jmaker('RC522'), {'station': 1, 'slot': 1}, spare=True),
        r('TTL 轉 RS-485 模組，自動流控', 'TTL to RS-485 board, automatic direction', 38, ruten(22607153632636), {'station': 1, 'slot': 1}, spare=True),
        r('MG90S 金屬齒輪伺服馬達', 'MG90S metal-gear servo', (65, 85), jmaker('MG90S'), {'slot': 1}, spare=True),
        r('KW11-3Z 微動開關，滾輪', 'KW11-3Z micro switch, roller', (22, 27), ruten(22645120525767), {'slot': 1}, spare=True),
        r('KW11-3Z 微動開關，直柄', 'KW11-3Z micro switch, plain lever', (22, 27), ruten(22645120525767), {'slot': 1}, spare=True),
        r('WS2812B 燈條 144 燈/m，1 m', 'WS2812B strip, 144 LEDs/m, 1 m', (272, 318), ruten(21840723824630), {'slot': 10}, pack=144, unit='燈', note='每槽兩段各 5 燈'),
        r('不鏽鋼圓柱銷 5 × 40', 'Steel dowel pin 5 x 40', (157, 231), ruten(22520577011350), {'slot': 1}, pack=10, note='一包，下單前確認數量'),
        r('不鏽鋼扭簧，線徑 0.8、外徑 8', 'Torsion spring, 0.8 wire, 8 outside', 30, ruten(22620720866876), {'slot': 1}, spare=True),
        r('電解電容 1000 µF 10 V 以上', 'Capacitor 1000 uF, 10 V or more', (3, 6), ruten(22323890923979), {'slot': 1}, spare=True),
        r('二極體 1N4007', 'Diode 1N4007', (21, 25), ruten(21626991244275), {'station': 1, 'slot': 1}, pack=40),
        r('電阻 330 Ω 1/4 W', 'Resistor 330 ohm', (10, 24), ruten(22028863269312), {'station': 1, 'slot': 1}, pack=20),
        r('M3 × 10 沉頭防盜梅花螺絲', 'M3 x 10 countersunk security Torx', (20, 24), ruten(22625923526903), {'slot': 6}, pack=10, spare=True, note='上蓋'),
        r('M3 熱熔銅螺母，長 5.7', 'M3 heat-set insert, 5.7 long', (12, 20), ruten(22420571291386), {'station': 12, 'slot': 6}, pack=10, spare=True),
        r('M2 × 8 自攻螺絲', 'M2 x 8 self-tapping screw', (15, 21), ruten(22410930365410), {'slot': 6}, pack=20, spare=True),
        r('M5 × 12 圓頭內六角，不鏽鋼', 'M5 x 12 button head, stainless', (35, 50), ruten(21403202854999), {'slot': 4}, pack=10, spare=True),
        r('M5 平墊片，外徑 10', 'M5 washer, 10 outside', (37, 80), ruten(22415291928061), {'slot': 4}, pack=50),
        r('WAGO 221-413 三孔快速接頭', 'WAGO 221-413 lever connector, 3-way', (110, 160), ruten(21701007683566), {'station': 4, 'slot': 4}, pack=10, spare=True, note='每槽四個：5V、GND、A、B'),
    ]),
    ('資訊站', 'Kiosk head', [
        r('Raspberry Pi 4，2 GB', 'Raspberry Pi 4, 2 GB', (3180, 3290), ruten(22626988349144), {'station': 1}, note='2026 年記憶體缺貨漲價，舊的 Pi 4 也能用'),
        r('Raspberry Pi Touch Display 2，7 吋', 'Raspberry Pi Touch Display 2, 7 in', (2673, 3780), ruten(21201175579932), {'station': 1}),
        r('microSD 32 GB（建議 High Endurance）', 'microSD 32 GB, High Endurance if you can', (539, 899), pchome('DGAG0H-A900JW07W'), {'station': 1}),
        r('WS2812B 燈環 12 燈，外徑 52', 'WS2812B ring, 12 LEDs, 52 outside', 38, ruten(22416354420339), {'station': 1}),
        r('無源蜂鳴器', 'Passive buzzer', 7, jmaker('蜂鳴器'), {'station': 1}),
        r('USB 轉 RS-485', 'USB to RS-485 adapter', (35, 85), jmaker('RS485'), {'station': 1}),
        r('Type-C 公頭 2 芯電源線', 'USB-C power lead, bare ends', (24, 38), ruten(22635492240447), {'station': 1}, note='0.5 mm² 以上，接 Pi'),
        r('M4 × 20 圓頭防盜梅花螺絲', 'M4 x 20 button head security Torx', (13, 28), ruten(22644063399389), {'station': 8}, pack=10),
        r('M4 熱熔銅螺母，長 8', 'M4 heat-set insert, 8 long', (15, 30), ruten(22420571291386), {'station': 8}, pack=10),
        r('M3 × 10 圓頭防盜梅花螺絲', 'M3 x 10 button head security Torx', (20, 35), ruten(22644063399389), {'station': 8}, pack=10),
        r('不鏽鋼螺絲組 M3–M6', 'Assorted stainless screws, M3 to M6', (157, 293), ('露天', 'https://www.ruten.com.tw/find/?q=%E4%B8%8D%E9%8F%BD%E9%8B%BC+%E8%9E%BA%E7%B5%B2+%E5%A5%97%E7%B5%84+M3+M4+M5'), {'station': 1}, unit='盒', note='其餘的 M3 × 12、M3 × 10、止付螺絲'),
        r('NTAG 424 DNA 貼紙，手機感應用', 'NTAG 424 DNA stickers, for phones', 300, ruten(22633391306840), {'station': 1}, pack=10, optional=True, note='一包可供 10 站'),
    ]),
    ('機架', 'Frame', [
        r('2040 鋁擠型（共 2.9 m，請店家裁切）', '2040 extrusion, 2.9 m, cut to size', 260, ('Yahoo', 'https://tw.bid.yahoo.com/item/100027042438'), {'station': 3}, unit='m', note='800 × 1、841 × 2、200 × 2 mm'),
        r('2020 鋁擠型（共 2.4 m，請店家裁切）', '2020 extrusion, 2.4 m, cut to size', 140, ('Yahoo', 'https://tw.bid.yahoo.com/item/100027041686'), {'station': 3}, unit='m', note='800 × 2、280 × 2、45 × 4 mm'),
        r('2020 角碼', '2020 corner bracket', (8, 12), ruten(21514897411935), {'station': 16}),
        r('M5 T 型螺帽，槽 6', 'M5 T-nut, slot 6', (1, 4), ruten(21544936489285), {'station': 40, 'slot': 4}, spare=True),
        r('M5 × 8、× 10、× 16 圓頭內六角', 'M5 x 8, x 10 and x 16 button head', (35, 50), ruten(21403202854999), {'station': 40}, pack=10, spare=True, note='32 + 4 + 4 支'),
        r('鋼製 L 型角碼 40 × 40 × 40，3 mm 厚，接牆', 'Steel wall angle 40 x 40 x 40, 3 mm thick', (30, 60), ('露天', 'https://www.ruten.com.tw/find/?q=L%E5%9E%8B%E8%A7%92%E9%90%B5+40x40+3mm'), {'station': 4}, note='價格是估的。一定要 3 mm 厚，薄鐵片不行。整站靠這四個固定'),
        r('M6 × 50 壁虎，304', 'M6 x 50 wall fixing, stainless', (38, 60), ('露天', 'https://www.ruten.com.tw/find/?q=M6x50+%E8%86%A8%E8%84%B9%E8%9E%BA%E7%B5%B2'), {'station': 4}, note='依牆面材質，請總務處確認'),
        r('鋁擠型端蓋 2020、2040', 'End caps, 2020 and 2040', (4, 14), ruten(21514897190850), {'station': 12}),
        r('16 mm 軟管', '16 mm hose', (25, 50), ruten(21950033810978), {'station': 1}, unit='m'),
        r('中性矽利康，透明', 'Neutral silicone, clear', (59, 120), ruten(21601554756899), {'station': 1}, unit='支'),
        r('矽油膏，10 g', 'Silicone grease, 10 g', (49, 99), ruten(22334514281072), {'station': 1}, unit='條', note='鎖鉤的軸'),
        r('泡棉膠帶 1 mm 與 3 mm', 'Foam tape, 1 and 3 mm', 57, ruten(22605091317095), {'station': 2}, unit='捲'),
    ]),
    ('電源', 'Power', [
        r('12 V 5 A 變壓器，有安規認證', '12 V 5 A adapter, safety approved', (750, 980), pchome('DCAGWA-A900IDLNE'), {'station': 1}, note='台達或僑威。別買沒有 BSMI 標示的'),
        r('降壓模組 12→5 V 5 A，附電壓表', '12 to 5 V 5 A converter with voltmeter', 120, jmaker('降壓'), {'station': 1}, note='給 Pi 和螢幕'),
        r('XL4015 降壓模組 5 A', 'XL4015 5 A converter', (60, 100), ruten(22644032695058), {'station': 1}, note='給插槽'),
        r('防水保險絲座＋5 A 保險絲', 'Waterproof fuse holder with 5 A fuse', (141, 162), ruten(22635508481374), {'station': 1}),
        r('DC 5.5 × 2.1 防水接頭', 'DC 5.5 x 2.1 waterproof connector', (30, 105), ('露天', 'https://www.ruten.com.tw/find/?q=DC+5.5+2.1+%E9%98%B2%E6%B0%B4%E6%8E%A5%E9%A0%AD'), {'station': 1}),
        r('4 芯電纜 0.75 mm²，雙絞', '4-core cable, 0.75 mm2, twisted pairs', (175, 177), ruten(22350346888290), {'station': 3}, unit='m', note='插槽匯流排，用 2.5 m'),
        r('電阻 120 Ω', 'Resistor 120 ohm', (1, 5), ruten(22405734678503), {'station': 2}, note='匯流排兩端'),
        r('22 AWG 矽膠線，數色', '22 AWG silicone wire, several colours', (60, 180), ruten(22606133942198), {'station': 1}, unit='組'),
        r('熱縮套管組', 'Heat-shrink assortment', (62, 192), ruten(22605100071868), {'station': 1}, unit='盒'),
        r('IP65 防水盒，放變壓器', 'IP65 box for the adapter', (150, 400), ruten(22614414383154), {'station': 1}, optional=True, note='附近只有戶外插座時'),
        r('12 V 小型不斷電系統', 'Small 12 V UPS', (882, 1075), ('露天', 'https://www.ruten.com.tw/find/?q=DC+UPS+12V'), {'station': 1}, optional=True, note='停電時還能借。沒有它，停電時仍然能還'),
    ]),
    ('雨傘', 'Umbrellas', [
        r('基本款：23 吋直傘', 'Basic: 23 in stick umbrella', (139, 250), ('露天', 'https://www.ruten.com.tw/find/?q=23%E5%90%8B+%E7%9B%B4%E5%82%98'), {'basic': 1}, unit='把', note='握把下要有 45 mm 裸露中棒。印校徽另外詢價，常見 20 把起'),
        r('抗風款：27 吋雙層傘', 'Storm: 27 in, double canopy', (441, 737), ('露天', 'https://www.ruten.com.tw/find/?q=%E9%9B%99%E5%B1%A4+%E6%8A%97%E9%A2%A8+%E7%9B%B4%E5%82%98'), {'storm': 1}, unit='把'),
        r('定位款：同抗風款', 'Finder: same as storm', (441, 737), ('露天', 'https://www.ruten.com.tw/find/?q=%E9%9B%99%E5%B1%A4+%E6%8A%97%E9%A2%A8+%E7%9B%B4%E5%82%98'), {'finder': 1}, unit='把', note='需要 60 mm 裸露中棒'),
        r('藍牙信標 nRF52810，CR2032', 'Bluetooth beacon, nRF52810, CR2032', (430, 480), ('露天', 'https://www.ruten.com.tw/find/?q=nRF52810+beacon'), {'finder': 1}, note='MAC 位址固定才能用。阿里巴巴大量買約 US$4–10'),
        r('CR2032 電池，5 顆', 'CR2032 cells, pack of 5', (160, 199), pchome('DYBE3W-A900KAHQU'), {'finder': 1}, pack=5),
        r('NTAG213 貼紙 25 mm', 'NTAG213 sticker, 25 mm', 110, ruten(21916954564147), {'umbrella': 4}, pack=10, spare=True),
        r('M3 × 25 圓頭防盜梅花螺絲', 'M3 x 25 button head security Torx', (20, 35), ruten(22644063399389), {'umbrella': 4}, pack=10, spare=True),
        r('M3 螺帽，不鏽鋼', 'M3 nut, stainless', (30, 66), ruten(22322862450949), {'station': 4, 'umbrella': 4}, pack=50),
        r('M2.5 × 14 防盜梅花螺絲', 'M2.5 x 14 security Torx', (33, 64), ruten(22445178886960), {'finder': 2}, pack=10, note='電池不能讓人徒手打開，一定要裝'),
        r('矽膠片 1 mm，寬 38，自黏', 'Silicone sheet, 1 mm, 38 wide', (82, 270), ('露天', 'https://www.ruten.com.tw/find/?q=%E7%9F%BD%E8%86%A0%E7%89%87+1mm+%E8%87%AA%E9%BB%8F'), {'umbrella': 35}, pack=1000, unit='mm'),
    ]),
    # Grams per station, slot and umbrella from PRINTING.md
    ('列印線材', 'Filament', [
        petg('米白', 'beige', {'station': 346.7, 'slot': 137.8}, note='插槽和資訊站'),
        petg('墨綠', 'teal', {'station': 1016.7, 'finder': 50.1}, note='水槽、背蓋、定位款傘扣'),
        petg('磚紅', 'red', {'slot': 37.5, 'storm': 31}, note='上蓋、抗風款傘扣'),
        petg('深灰', 'dark', {'station': 488.8, 'slot': 0.9}, note='支架、格柵'),
        petg('卡其', 'khaki', {'basic': 31}, note='基本款傘扣'),
        petg('琥珀', 'amber', {'slot': 16.2}, note='鎖鉤。功能不看顏色，用剩下的別色也行'),
        petg('透明', 'clear', {'slot': 3.6}, note='燈窗，用量很少'),
    ]),
]


def need(row, d):
    p = row['per']
    all_umbrellas = d['basic'] + d['storm'] + d['finder']
    return (p.get('station', 0) * d['stations'] + p.get('slot', 0) * d['stations'] * d['slots'] + p.get('umbrella', 0) * all_umbrellas
            + sum(p.get(m, 0) * d[m] for m in ('basic', 'storm', 'finder')))


def packs(row, d):
    return ceil(round(need(row, d) * (1 + (d['spare'] if row['spare'] else 0)) / row['pack'], 6))


def total(rows, d):
    return tuple(sum(packs(x, d) * x[k] for x in rows if not x['optional']) for k in ('low', 'high'))


money = lambda n: f'{n:,.0f}'
span = lambda a, b: money(a) if a == b else f'{money(a)}–{money(b)}'


def markdown():
    d = DEFAULTS
    out = [
        '# 材料與價格 Parts and prices', '',
        f"一站 {d['slots']} 格，加上 {d['basic'] + d['storm'] + d['finder']} 把傘（基本款 {d['basic']}、抗風款 {d['storm']}、定位款 {d['finder']}）。"
        f"新台幣，{CHECKED} 查到的網路售價，未含運費。",
        f"One station with {d['slots']} slots and {d['basic'] + d['storm'] + d['finder']} umbrellas. NT$, online prices on {CHECKED}, without shipping.", '',
        '| | 低 Low | 高 High |', '|---|---:|---:|',
    ]
    sums = []
    for zh, en, rows in GROUPS:
        t = total(rows, d)
        sums.append(t)
        out.append(f'| {zh} {en} | {money(t[0])} | {money(t[1])} |')
    lo, hi = (sum(t[i] for t in sums) for i in (0, 1))
    out += [f'| **合計 Total** | **{money(lo)}** | **{money(hi)}** |', '']
    slots = {**d, 'basic': 0, 'storm': 0, 'finder': 0}
    st = [total(rows, slots) for _, _, rows in GROUPS]
    a, b = (sum(t[i] for t in st) for i in (0, 1))
    out += [
        f'站點本身約 NT${span(a, b)}，其餘是雨傘和傘扣。The station itself is about NT${span(a, b)}. The rest is umbrellas and their collars.', '',
        '想改站數、格數或傘的數量，用 [BOM.xlsx](../hardware/BOM.xlsx)，黃色格子改了，數量和總價會自己算。',
        'To change the numbers of stations, slots or umbrellas, use [BOM.xlsx](../hardware/BOM.xlsx) and edit the yellow cells.', '',
        '**沒算進去 Not included:** 3D 列印機和工具、工錢、電工（插座要有漏電斷路器，請合格電工施作）、印校徽、伺服器（任何一台舊電腦都行）、網域。',
        'A printer and tools, labour, the electrician (the socket needs a residual-current breaker), printing the school crest, a server (any old computer will do), a domain name.', '',
        '**App 上架 App stores:** Apple Developer US$99 一年，Google Play US$25 一次。可以不上架：用網頁就能借還。Optional: borrowing works from the web page too.', '',
    ]
    for zh, en, rows in GROUPS:
        out += [f'## {zh} {en}', '', '| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |', '|---|---:|---:|---:|---:|---|']
        for x in rows:
            n, k = need(x, d), packs(x, d)
            pack = f"{k} × {x['pack']:,} {x['unit']}" if x['pack'] > 1 else f"{k} {x['unit']}"
            name = f"{x['zh']}{'（選配 optional）' if x['optional'] else ''}<br>{x['en']}" + (f"<br><sub>{x['note']}</sub>" if x['note'] else '')
            out.append(f"| {name} | {n:,.0f} | {pack} | {span(x['low'], x['high'])} | {span(k * x['low'], k * x['high'])} | [{x['src'][0]}]({x['src'][1]}) |")
        out.append('')
    out += [
        '## 怎麼看價格 How to read the prices', '',
        '* 網拍價格天天在變，連結失效時用品名搜尋。Marketplace prices move daily. If a link is dead, search for the name.',
        '* 只查到一個價格時，高價用它加三成。Where only one price was found, "high" is 30 % more.',
        '* 標「需要」的是一站的實際用量，「買」多算一成備品並湊整包。"Need" is what goes in. "Buy" adds 10 % spares to small parts and rounds up to whole packs.',
        '* 線材每色至少買一捲，所以會剩。戶外請改用 ASA，每公斤約 410–1,090。Filament comes in whole spools, so some is left over. Use ASA outdoors.',
        '* 雨傘、信標和膠片的連結是搜尋頁，因為要先量中棒、比尺寸。Umbrellas, beacons and rubber link to a search: measure first.', '',
        'Generated by `hardware/bom.py`. Change the table there, not here.', '',
    ]
    (ROOT / 'docs/BOM.md').write_text('\n'.join(out), encoding='utf-8')
    return lo, hi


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
    ws['A1'] = '建傘 CKasa: 材料與價格 parts and prices'
    ws['A1'].font = font(size=16, bold=True, color=ink)
    ws['A2'] = f'黃色格子可以改，其他會自己算。Edit the yellow cells, the rest follows. NT$, prices seen on {CHECKED}, without shipping.'
    labels = [('stations', '站點 Stations'), ('slots', '每站格數 Slots per station'), ('basic', '基本款雨傘 Basic umbrellas'), ('storm', '抗風款雨傘 Storm umbrellas'),
              ('finder', '定位款雨傘 Finder umbrellas'), ('spare', '小零件備品 Spares for small parts')]
    cell = {}
    for i, (k, text) in enumerate(labels, 4):
        ws.cell(i, 1, text).font = font()
        c = ws.cell(i, 2, DEFAULTS[k])
        c.font, c.fill = font(color='0000FF', bold=True), yellow
        c.number_format = '0%' if k == 'spare' else '0'
        cell[k] = f'Summary!$B${i}'
    whole = DataValidation(type='whole', operator='between', formula1='0', formula2='2000', showErrorMessage=True, error='0–2000')
    ws.add_data_validation(whole)
    whole.add('B4:B8')
    ws['C5'] = '機架以 8 格設計，最多 30 格。格數不同時，鋁擠型長度要自己改。The frame is drawn for 8 slots: for another number, change the extrusion lengths yourself.'
    ws['C4'] = '一站約配 2 到 3 倍格數的傘。Plan two to three umbrellas per slot.'

    pt = wb.create_sheet('Parts')
    cols = ['組 Group', '品項', 'Item', '備註 Note', '每站 per station', '每格 per slot', '每把傘 per umbrella', '每基本款 per basic', '每抗風款 per storm', '每定位款 per finder',
            '備品 Spares?', '每包 Pack', '單位 Unit', '需要 Need', '買幾包 Buy', '單價低 Low', '單價高 High', '小計低 Low', '小計高 High', '選配 Optional?', '哪裡買 Where', '連結 Link']
    for j, t in enumerate(cols, 1):
        c = pt.cell(1, j, t)
        c.font, c.fill, c.alignment = font(bold=True, color='FFFFFF'), head, Alignment(wrap_text=True, vertical='center')
    n = 2
    for zh, en, rows in GROUPS:
        for x in rows:
            p = x['per']
            vals = [f'{zh} {en}', x['zh'], x['en'], x['note'], *(p.get(k, 0) for k in ('station', 'slot', 'umbrella', 'basic', 'storm', 'finder')),
                    'yes' if x['spare'] else 'no', x['pack'], x['unit'],
                    f"=E{n}*{cell['stations']}+F{n}*{cell['stations']}*{cell['slots']}+G{n}*({cell['basic']}+{cell['storm']}+{cell['finder']})+H{n}*{cell['basic']}+I{n}*{cell['storm']}+J{n}*{cell['finder']}",
                    f'=ROUNDUP(ROUND(N{n}*(1+IF(K{n}="yes",{cell["spare"]},0))/L{n},6),0)',
                    x['low'], x['high'], f'=O{n}*P{n}', f'=O{n}*Q{n}', 'yes' if x['optional'] else 'no', x['src'][0], x['src'][1]]
            for j, v in enumerate(vals, 1):
                c = pt.cell(n, j, v)
                linked = isinstance(v, str) and v.startswith('=') and 'Summary' in v
                c.font = font(color='008000' if linked else '0000FF' if j in (5, 6, 7, 8, 9, 10, 12, 16, 17) else '000000')
                c.border = line
                c.alignment = Alignment(vertical='center', wrap_text=j in (2, 3, 4))
                if 5 <= j <= 19 and j not in (11, 13):
                    c.number_format = '#,##0;(#,##0);-'
            link = pt.cell(n, 22)
            link.hyperlink, link.font = x['src'][1], font(color='1B626B', underline='single')
            n += 1
    last = n - 1
    for j, w in enumerate([18, 34, 36, 34, 9, 9, 10, 9, 9, 9, 9, 8, 7, 9, 8, 9, 9, 10, 10, 10, 11, 48], 1):
        pt.column_dimensions[get_column_letter(j)].width = w
    pt.row_dimensions[1].height = 32
    pt.freeze_panes = 'D2'
    pt.auto_filter.ref = f'A1:V{last}'

    top = 12
    for j, t in enumerate(['', '低 Low (NT$)', '高 High (NT$)'], 1):
        c = ws.cell(top, j, t or '組 Group')
        c.font, c.fill = font(bold=True, color='FFFFFF'), head
    i = top + 1
    for zh, en, _ in GROUPS:
        ws.cell(i, 1, f'{zh} {en}').font = font()
        for j, col in ((2, 'R'), (3, 'S')):
            c = ws.cell(i, j, f'=SUMIFS(Parts!${col}$2:${col}${last},Parts!$A$2:$A${last},$A{i},Parts!$T$2:$T${last},"no")')
            c.font, c.number_format = font(color='008000'), '#,##0;(#,##0);-'
        for j in (1, 2, 3):
            ws.cell(i, j).border = line
        i += 1
    for text, f in (('合計 Total', lambda c: f'=SUM({c}{top + 1}:{c}{i - 1})'), ('選配另計 Optional extras', lambda c: f'=SUMIFS(Parts!${"R" if c == "B" else "S"}$2:${"R" if c == "B" else "S"}${last},Parts!$T$2:$T${last},"yes")')):
        row = i if text.startswith('合計') else i + 1
        ws.cell(row, 1, text)
        for j, c in ((2, 'B'), (3, 'C')):
            ws.cell(row, j, f(c)).number_format = '#,##0;(#,##0);-'
        for j in (1, 2, 3):
            ws.cell(row, j).font = font(bold=row == i)
            if row == i:
                ws.cell(row, j).fill = band
    notes = [
        '藍字是查到的價格和每站用量，黑字和綠字是公式。Blue: prices and amounts typed in. Black and green: formulas.',
        '只查到一個價格時，高價用它加三成。Where only one price was found, High is 30 % more.',
        '沒算進去：列印機、工具、工錢、電工、運費、伺服器、網域。Not included: printer, tools, labour, electrician, shipping, server, domain.',
        '要改品項，改 hardware/bom.py 再重新產生，或直接在 Parts 分頁改。To change items, edit hardware/bom.py and run it, or edit the Parts sheet.',
    ]
    for k, t in enumerate(notes, i + 4):
        ws.cell(k, 1, t)
    for row in ws.iter_rows():
        for c in row:
            if c.value is not None and c.font.name != 'Arial':
                c.font = font(color='445459')
    ws.column_dimensions['A'].width, ws.column_dimensions['B'].width, ws.column_dimensions['C'].width = 38, 16, 16
    ws.sheet_view.showGridLines = False
    pt.sheet_view.showGridLines = False
    for sheet in (ws, pt):
        sheet.page_setup.orientation, sheet.page_setup.fitToWidth, sheet.page_setup.fitToHeight = 'landscape', 1, 0
        sheet.sheet_properties.pageSetUpPr.fitToPage = True
    wb.save(ROOT / 'hardware/BOM.xlsx')


if __name__ == '__main__':
    lo, hi = markdown()
    workbook()
    print(f'NT${lo:,.0f} to NT${hi:,.0f}')
