# 材料與價格 Parts and prices

一站 8 格，加上 24 把傘（基本款 12、抗風款 6、定位款 6）。新台幣，2026-12-22 查到的網路售價，未含運費。
One station with 8 slots and 24 umbrellas. NT$, online prices on 2026-12-22, without shipping.

| | 低 Low | 高 High |
|---|---:|---:|
| 插槽 Slots | 4,214 | 5,831 |
| 資訊站 Kiosk head | 6,701 | 8,538 |
| 機架 Frame | 2,150 | 3,389 |
| 電源 Power | 1,750 | 2,416 |
| 雨傘 Umbrellas | 11,498 | 17,610 |
| 列印線材 Filament | 5,454 | 6,831 |
| **合計 Total** | **31,767** | **44,615** |

站點本身約 NT$19,693–26,312，其餘是雨傘和傘扣。The station itself is about NT$19,693–26,312. The rest is umbrellas and their collars.

想改站數、格數或傘的數量，用 [BOM.xlsx](../hardware/BOM.xlsx)，黃色格子改了，數量和總價會自己算。
To change the numbers of stations, slots or umbrellas, use [BOM.xlsx](../hardware/BOM.xlsx) and edit the yellow cells.

**沒算進去 Not included:** 3D 列印機和工具、工錢、電工（插座要有漏電斷路器，請合格電工施作）、印校徽、伺服器（任何一台舊電腦都行）、網域。
A printer and tools, labour, the electrician (the socket needs a residual-current breaker), printing the school crest, a server (any old computer will do), a domain name.

**App 上架 App stores:** Apple Developer US$99 一年，Google Play US$25 一次。可以不上架：用網頁就能借還。Optional: borrowing works from the web page too.

## 插槽 Slots

| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |
|---|---:|---:|---:|---:|---|
| ESP32-C3 SuperMini 開發板<br>ESP32-C3 SuperMini board<br><sub>傑森創工 85 起</sub> | 9 | 10 個 | 58–96 | 580–960 | [露天](https://www.ruten.com.tw/item/21740190106854/) |
| RC522 讀卡模組 60 × 39.5 mm<br>RC522 reader, 60 x 39.5 mm | 9 | 10 個 | 65–85 | 650–850 | [傑森創工](https://www.jmaker.com.tw/search?q=RC522) |
| TTL 轉 RS-485 模組，自動流控<br>TTL to RS-485 board, automatic direction | 9 | 10 個 | 38–50 | 380–500 | [露天](https://www.ruten.com.tw/item/22607153632636/) |
| MG90S 金屬齒輪伺服馬達<br>MG90S metal-gear servo | 8 | 9 個 | 65–85 | 585–765 | [傑森創工](https://www.jmaker.com.tw/search?q=MG90S) |
| KW11-3Z 微動開關，滾輪<br>KW11-3Z micro switch, roller | 8 | 9 個 | 22–27 | 198–243 | [露天](https://www.ruten.com.tw/item/22645120525767/) |
| KW11-3Z 微動開關，直柄<br>KW11-3Z micro switch, plain lever | 8 | 9 個 | 22–27 | 198–243 | [露天](https://www.ruten.com.tw/item/22645120525767/) |
| WS2812B 燈條 144 燈/m，1 m<br>WS2812B strip, 144 LEDs/m, 1 m<br><sub>每槽兩段各 5 燈</sub> | 80 | 1 × 144 燈 | 272–318 | 272–318 | [露天](https://www.ruten.com.tw/item/21840723824630/) |
| 不鏽鋼圓柱銷 5 × 40<br>Steel dowel pin 5 x 40<br><sub>一包，下單前確認數量</sub> | 8 | 1 × 10 個 | 157–231 | 157–231 | [露天](https://www.ruten.com.tw/item/22520577011350/) |
| 不鏽鋼扭簧，線徑 0.8、外徑 8<br>Torsion spring, 0.8 wire, 8 outside | 8 | 9 個 | 30–39 | 270–351 | [露天](https://www.ruten.com.tw/item/22620720866876/) |
| 電解電容 1000 µF 10 V 以上<br>Capacitor 1000 uF, 10 V or more | 8 | 9 個 | 3–6 | 27–54 | [露天](https://www.ruten.com.tw/item/22323890923979/) |
| 二極體 1N4007<br>Diode 1N4007 | 9 | 1 × 40 個 | 21–25 | 21–25 | [露天](https://www.ruten.com.tw/item/21626991244275/) |
| 電阻 330 Ω 1/4 W<br>Resistor 330 ohm | 9 | 1 × 20 個 | 10–24 | 10–24 | [露天](https://www.ruten.com.tw/item/22028863269312/) |
| M3 × 10 沉頭防盜梅花螺絲<br>M3 x 10 countersunk security Torx<br><sub>上蓋</sub> | 48 | 6 × 10 個 | 20–24 | 120–144 | [露天](https://www.ruten.com.tw/item/22625923526903/) |
| M3 熱熔銅螺母，長 5.7<br>M3 heat-set insert, 5.7 long | 60 | 7 × 10 個 | 12–20 | 84–140 | [露天](https://www.ruten.com.tw/item/22420571291386/) |
| M2 × 8 自攻螺絲<br>M2 x 8 self-tapping screw | 48 | 3 × 20 個 | 15–21 | 45–63 | [露天](https://www.ruten.com.tw/item/22410930365410/) |
| M5 × 12 圓頭內六角，不鏽鋼<br>M5 x 12 button head, stainless | 32 | 4 × 10 個 | 35–50 | 140–200 | [露天](https://www.ruten.com.tw/item/21403202854999/) |
| M5 平墊片，外徑 10<br>M5 washer, 10 outside | 32 | 1 × 50 個 | 37–80 | 37–80 | [露天](https://www.ruten.com.tw/item/22415291928061/) |
| WAGO 221-413 三孔快速接頭<br>WAGO 221-413 lever connector, 3-way<br><sub>每槽四個：5V、GND、A、B</sub> | 36 | 4 × 10 個 | 110–160 | 440–640 | [露天](https://www.ruten.com.tw/item/21701007683566/) |

## 資訊站 Kiosk head

| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |
|---|---:|---:|---:|---:|---|
| Raspberry Pi 4，2 GB<br>Raspberry Pi 4, 2 GB<br><sub>2026 年記憶體缺貨漲價，舊的 Pi 4 也能用</sub> | 1 | 1 個 | 3,180–3,290 | 3,180–3,290 | [露天](https://www.ruten.com.tw/item/22626988349144/) |
| Raspberry Pi Touch Display 2，7 吋<br>Raspberry Pi Touch Display 2, 7 in | 1 | 1 個 | 2,673–3,780 | 2,673–3,780 | [露天](https://www.ruten.com.tw/item/21201175579932/) |
| microSD 32 GB（建議 High Endurance）<br>microSD 32 GB, High Endurance if you can | 1 | 1 個 | 539–899 | 539–899 | [PChome](https://24h.pchome.com.tw/prod/DGAG0H-A900JW07W) |
| WS2812B 燈環 12 燈，外徑 52<br>WS2812B ring, 12 LEDs, 52 outside | 1 | 1 個 | 38–50 | 38–50 | [露天](https://www.ruten.com.tw/item/22416354420339/) |
| 無源蜂鳴器<br>Passive buzzer | 1 | 1 個 | 7–10 | 7–10 | [傑森創工](https://www.jmaker.com.tw/search?q=蜂鳴器) |
| USB 轉 RS-485<br>USB to RS-485 adapter | 1 | 1 個 | 35–85 | 35–85 | [傑森創工](https://www.jmaker.com.tw/search?q=RS485) |
| Type-C 公頭 2 芯電源線<br>USB-C power lead, bare ends<br><sub>0.5 mm² 以上，接 Pi</sub> | 1 | 1 個 | 24–38 | 24–38 | [露天](https://www.ruten.com.tw/item/22635492240447/) |
| M4 × 20 圓頭防盜梅花螺絲<br>M4 x 20 button head security Torx | 8 | 1 × 10 個 | 13–28 | 13–28 | [露天](https://www.ruten.com.tw/item/22644063399389/) |
| M4 熱熔銅螺母，長 8<br>M4 heat-set insert, 8 long | 8 | 1 × 10 個 | 15–30 | 15–30 | [露天](https://www.ruten.com.tw/item/22420571291386/) |
| M3 × 10 圓頭防盜梅花螺絲<br>M3 x 10 button head security Torx | 8 | 1 × 10 個 | 20–35 | 20–35 | [露天](https://www.ruten.com.tw/item/22644063399389/) |
| 不鏽鋼螺絲組 M3–M6<br>Assorted stainless screws, M3 to M6<br><sub>其餘的 M3 × 12、M3 × 10、止付螺絲</sub> | 1 | 1 盒 | 157–293 | 157–293 | [露天](https://www.ruten.com.tw/find/?q=%E4%B8%8D%E9%8F%BD%E9%8B%BC+%E8%9E%BA%E7%B5%B2+%E5%A5%97%E7%B5%84+M3+M4+M5) |
| NTAG 424 DNA 貼紙，手機感應用（選配 optional）<br>NTAG 424 DNA stickers, for phones<br><sub>一包可供 10 站</sub> | 1 | 1 × 10 個 | 300–390 | 300–390 | [露天](https://www.ruten.com.tw/item/22633391306840/) |

## 機架 Frame

| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |
|---|---:|---:|---:|---:|---|
| 2040 鋁擠型（共 2.9 m，請店家裁切）<br>2040 extrusion, 2.9 m, cut to size<br><sub>800 × 1、841 × 2、200 × 2 mm</sub> | 3 | 3 m | 260–338 | 780–1,014 | [Yahoo](https://tw.bid.yahoo.com/item/100027042438) |
| 2020 鋁擠型（共 2.4 m，請店家裁切）<br>2020 extrusion, 2.4 m, cut to size<br><sub>800 × 2、280 × 2、45 × 4 mm</sub> | 3 | 3 m | 140–182 | 420–546 | [Yahoo](https://tw.bid.yahoo.com/item/100027041686) |
| 2020 角碼<br>2020 corner bracket | 16 | 16 個 | 8–12 | 128–192 | [露天](https://www.ruten.com.tw/item/21514897411935/) |
| M5 T 型螺帽，槽 6<br>M5 T-nut, slot 6 | 72 | 80 個 | 1–4 | 80–320 | [露天](https://www.ruten.com.tw/item/21544936489285/) |
| M5 × 8、× 10、× 16 圓頭內六角<br>M5 x 8, x 10 and x 16 button head<br><sub>32 + 4 + 4 支</sub> | 40 | 5 × 10 個 | 35–50 | 175–250 | [露天](https://www.ruten.com.tw/item/21403202854999/) |
| 鋼製 L 型角碼 40 × 40 × 40，3 mm 厚，接牆<br>Steel wall angle 40 x 40 x 40, 3 mm thick<br><sub>價格是估的。一定要 3 mm 厚，薄鐵片不行。整站靠這四個固定</sub> | 4 | 4 個 | 30–60 | 120–240 | [露天](https://www.ruten.com.tw/find/?q=L%E5%9E%8B%E8%A7%92%E9%90%B5+40x40+3mm) |
| M6 × 50 壁虎，304<br>M6 x 50 wall fixing, stainless<br><sub>依牆面材質，請總務處確認</sub> | 4 | 4 個 | 38–60 | 152–240 | [露天](https://www.ruten.com.tw/find/?q=M6x50+%E8%86%A8%E8%84%B9%E8%9E%BA%E7%B5%B2) |
| 鋁擠型端蓋 2020、2040<br>End caps, 2020 and 2040 | 12 | 12 個 | 4–14 | 48–168 | [露天](https://www.ruten.com.tw/item/21514897190850/) |
| 16 mm 軟管<br>16 mm hose | 1 | 1 m | 25–50 | 25–50 | [露天](https://www.ruten.com.tw/item/21950033810978/) |
| 中性矽利康，透明<br>Neutral silicone, clear | 1 | 1 支 | 59–120 | 59–120 | [露天](https://www.ruten.com.tw/item/21601554756899/) |
| 矽油膏，10 g<br>Silicone grease, 10 g<br><sub>鎖鉤的軸</sub> | 1 | 1 條 | 49–99 | 49–99 | [露天](https://www.ruten.com.tw/item/22334514281072/) |
| 泡棉膠帶 1 mm 與 3 mm<br>Foam tape, 1 and 3 mm | 2 | 2 捲 | 57–75 | 114–150 | [露天](https://www.ruten.com.tw/item/22605091317095/) |

## 電源 Power

| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |
|---|---:|---:|---:|---:|---|
| 12 V 5 A 變壓器，有安規認證<br>12 V 5 A adapter, safety approved<br><sub>台達或僑威。別買沒有 BSMI 標示的</sub> | 1 | 1 個 | 750–980 | 750–980 | [PChome](https://24h.pchome.com.tw/prod/DCAGWA-A900IDLNE) |
| 降壓模組 12→5 V 5 A，附電壓表<br>12 to 5 V 5 A converter with voltmeter<br><sub>給 Pi 和螢幕</sub> | 1 | 1 個 | 120–156 | 120–156 | [傑森創工](https://www.jmaker.com.tw/search?q=降壓) |
| XL4015 降壓模組 5 A<br>XL4015 5 A converter<br><sub>給插槽</sub> | 1 | 1 個 | 60–100 | 60–100 | [露天](https://www.ruten.com.tw/item/22644032695058/) |
| 防水保險絲座＋5 A 保險絲<br>Waterproof fuse holder with 5 A fuse | 1 | 1 個 | 141–162 | 141–162 | [露天](https://www.ruten.com.tw/item/22635508481374/) |
| DC 5.5 × 2.1 防水接頭<br>DC 5.5 x 2.1 waterproof connector | 1 | 1 個 | 30–105 | 30–105 | [露天](https://www.ruten.com.tw/find/?q=DC+5.5+2.1+%E9%98%B2%E6%B0%B4%E6%8E%A5%E9%A0%AD) |
| 4 芯電纜 0.75 mm²，雙絞<br>4-core cable, 0.75 mm2, twisted pairs<br><sub>插槽匯流排，用 2.5 m</sub> | 3 | 3 m | 175–177 | 525–531 | [露天](https://www.ruten.com.tw/item/22350346888290/) |
| 電阻 120 Ω<br>Resistor 120 ohm<br><sub>匯流排兩端</sub> | 2 | 2 個 | 1–5 | 2–10 | [露天](https://www.ruten.com.tw/item/22405734678503/) |
| 22 AWG 矽膠線，數色<br>22 AWG silicone wire, several colours | 1 | 1 組 | 60–180 | 60–180 | [露天](https://www.ruten.com.tw/item/22606133942198/) |
| 熱縮套管組<br>Heat-shrink assortment | 1 | 1 盒 | 62–192 | 62–192 | [露天](https://www.ruten.com.tw/item/22605100071868/) |
| IP65 防水盒，放變壓器（選配 optional）<br>IP65 box for the adapter<br><sub>附近只有戶外插座時</sub> | 1 | 1 個 | 150–400 | 150–400 | [露天](https://www.ruten.com.tw/item/22614414383154/) |
| 12 V 小型不斷電系統（選配 optional）<br>Small 12 V UPS<br><sub>停電時還能借。沒有它，停電時仍然能還</sub> | 1 | 1 個 | 882–1,075 | 882–1,075 | [露天](https://www.ruten.com.tw/find/?q=DC+UPS+12V) |

## 雨傘 Umbrellas

| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |
|---|---:|---:|---:|---:|---|
| 基本款：23 吋直傘<br>Basic: 23 in stick umbrella<br><sub>握把下要有 45 mm 裸露中棒。印校徽另外詢價，常見 20 把起</sub> | 12 | 12 把 | 139–250 | 1,668–3,000 | [露天](https://www.ruten.com.tw/find/?q=23%E5%90%8B+%E7%9B%B4%E5%82%98) |
| 抗風款：27 吋雙層傘<br>Storm: 27 in, double canopy | 6 | 6 把 | 441–737 | 2,646–4,422 | [露天](https://www.ruten.com.tw/find/?q=%E9%9B%99%E5%B1%A4+%E6%8A%97%E9%A2%A8+%E7%9B%B4%E5%82%98) |
| 定位款：同抗風款<br>Finder: same as storm<br><sub>需要 60 mm 裸露中棒</sub> | 6 | 6 把 | 441–737 | 2,646–4,422 | [露天](https://www.ruten.com.tw/find/?q=%E9%9B%99%E5%B1%A4+%E6%8A%97%E9%A2%A8+%E7%9B%B4%E5%82%98) |
| 藍牙信標 nRF52810，CR2032<br>Bluetooth beacon, nRF52810, CR2032<br><sub>MAC 位址固定才能用。阿里巴巴大量買約 US$4–10</sub> | 6 | 6 個 | 430–480 | 2,580–2,880 | [露天](https://www.ruten.com.tw/find/?q=nRF52810+beacon) |
| CR2032 電池，5 顆<br>CR2032 cells, pack of 5 | 6 | 2 × 5 個 | 160–199 | 320–398 | [PChome](https://24h.pchome.com.tw/prod/DYBE3W-A900KAHQU) |
| NTAG213 貼紙 25 mm<br>NTAG213 sticker, 25 mm | 96 | 11 × 10 個 | 110–143 | 1,210–1,573 | [露天](https://www.ruten.com.tw/item/21916954564147/) |
| M3 × 25 圓頭防盜梅花螺絲<br>M3 x 25 button head security Torx | 96 | 11 × 10 個 | 20–35 | 220–385 | [露天](https://www.ruten.com.tw/item/22644063399389/) |
| M3 螺帽，不鏽鋼<br>M3 nut, stainless | 100 | 2 × 50 個 | 30–66 | 60–132 | [露天](https://www.ruten.com.tw/item/22322862450949/) |
| M2.5 × 14 防盜梅花螺絲<br>M2.5 x 14 security Torx<br><sub>電池不能讓人徒手打開，一定要裝</sub> | 12 | 2 × 10 個 | 33–64 | 66–128 | [露天](https://www.ruten.com.tw/item/22445178886960/) |
| 矽膠片 1 mm，寬 38，自黏<br>Silicone sheet, 1 mm, 38 wide | 840 | 1 × 1,000 mm | 82–270 | 82–270 | [露天](https://www.ruten.com.tw/find/?q=%E7%9F%BD%E8%86%A0%E7%89%87+1mm+%E8%87%AA%E9%BB%8F) |

## 列印線材 Filament

| 品項 Item | 需要 Need | 買 Buy | 單價 Each | 小計 Subtotal | 哪裡買 Where |
|---|---:|---:|---:|---:|---|
| PETG 1 kg，米白<br>PETG 1 kg, beige<br><sub>插槽和資訊站</sub> | 1,449 | 2 × 1,000 g | 606–759 | 1,212–1,518 | [露天](https://www.ruten.com.tw/item/22622799958685/) |
| PETG 1 kg，墨綠<br>PETG 1 kg, teal<br><sub>水槽、背蓋、定位款傘扣</sub> | 1,317 | 2 × 1,000 g | 606–759 | 1,212–1,518 | [露天](https://www.ruten.com.tw/item/22622799958685/) |
| PETG 1 kg，磚紅<br>PETG 1 kg, red<br><sub>上蓋、抗風款傘扣</sub> | 486 | 1 × 1,000 g | 606–759 | 606–759 | [露天](https://www.ruten.com.tw/item/22622799958685/) |
| PETG 1 kg，深灰<br>PETG 1 kg, dark<br><sub>支架、格柵</sub> | 496 | 1 × 1,000 g | 606–759 | 606–759 | [露天](https://www.ruten.com.tw/item/22622799958685/) |
| PETG 1 kg，卡其<br>PETG 1 kg, khaki<br><sub>基本款傘扣</sub> | 372 | 1 × 1,000 g | 606–759 | 606–759 | [露天](https://www.ruten.com.tw/item/22622799958685/) |
| PETG 1 kg，琥珀<br>PETG 1 kg, amber<br><sub>鎖鉤。功能不看顏色，用剩下的別色也行</sub> | 130 | 1 × 1,000 g | 606–759 | 606–759 | [露天](https://www.ruten.com.tw/item/22622799958685/) |
| PETG 1 kg，透明<br>PETG 1 kg, clear<br><sub>燈窗，用量很少</sub> | 29 | 1 × 1,000 g | 606–759 | 606–759 | [露天](https://www.ruten.com.tw/item/22622799958685/) |

## 怎麼看價格 How to read the prices

* 網拍價格天天在變，連結失效時用品名搜尋。Marketplace prices move daily. If a link is dead, search for the name.
* 只查到一個價格時，高價用它加三成。Where only one price was found, "high" is 30 % more.
* 標「需要」的是一站的實際用量，「買」多算一成備品並湊整包。"Need" is what goes in. "Buy" adds 10 % spares to small parts and rounds up to whole packs.
* 線材每色至少買一捲，所以會剩。戶外請改用 ASA，每公斤約 410–1,090。Filament comes in whole spools, so some is left over. Use ASA outdoors.
* 雨傘、信標和膠片的連結是搜尋頁，因為要先量中棒、比尺寸。Umbrellas, beacons and rubber link to a search: measure first.

Generated by `hardware/bom.py`. Change the table there, not here.
