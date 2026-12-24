# 材料與價格 Parts and prices

新台幣，2026-12-24 查到的價格。一站 8 格，配 12 把傘（基本款 8、抗風款 2、定位款 2）。
NT$, prices seen on 2026-12-24. One station has 8 slots and 12 umbrellas.

| 每站平均 Per station | 做 1 站 Building 1 | 一次 10 站 10 at once | 一次 100 站 100 at once |
|---|---:|---:|---:|
| 站點本身 The station itself | 5,200–8,800 | 3,800–6,000 | 2,700–3,700 |
| **加上 12 把傘 With 12 umbrellas** | **7,300–12,000** | **5,300–8,300** | **4,000–5,600** |

* **第一版要 19,700–26,300**，還不含傘。現在是它的四分之一到三分之一。The first design cost 19,700–26,300 without umbrellas. This one costs a quarter to a third of that.
* 三站一起做，全校 3,300 人每人大約 NT$9，付一次。Three stations come to about NT$9 for each of 3,300 students, once.
* 100 站是很多學校一起訂的價錢。A hundred stations means many schools ordering together.

## 錢花在哪裡 Where the money goes

| 每站平均 Per station | 1 站 | 10 站 | 100 站 |
|---|---:|---:|---:|
| 電子零件 Electronics | 3,220–5,490 | 2,230–3,830 | 1,680–2,300 |
| 五金 Hardware | 1,130–2,230 | 1,030–1,550 | 830–1,030 |
| 列印線材 Filament | 820–1,030 | 630–790 | 230–460 |
| 雨傘 Umbrellas | 2,130–3,220 | 1,420–2,120 | 1,300–1,840 |

**便宜在哪裡 What made it cheaper**

| 第一版 First design | 現在 Now | |
|---|---|---|
| Raspberry Pi、7 吋螢幕、記憶卡 | 一片現成的 2.8 吋觸控板 one ready-made touch board | 6,400–8,000 → 630–790 |
| 每格四片模組、四個快速接頭、剪線焊線 four modules and four connectors a slot | 一片電路板，現成的插頭線 one circuit board, ready-made leads | 一格約省 150–200，也少很多工 |
| 鋁擠型機架和水槽 aluminium frame and trough | 一塊木板、兩個現成水盤 one board, two bought trays | 2,150–3,400 → 約 500–900 |
| 12 V 變壓器和兩個降壓模組 12 V supply and two converters | 手機充電器 a phone charger | 1,750–2,400 → 140–370 |
| 七種顏色的線材 seven colours of filament | 兩種 two | 5,450–6,800 → 約 550–1,400 |

## 還能更省 Cheaper still

* **傘用失物招領的。** 沒人領的長傘換上傘扣就能用，這是最大的一筆。Unclaimed umbrellas from lost property only need a collar. That is the biggest saving.
* **用學校的 3D 列印機**，生活科技教室通常有。木板用工場的邊料。Use the school workshop’s printer, and an offcut for the board.
* **先裝 4 格。** 主機照樣是一台，之後再往旁邊加。Start with four slots and add the rest later: the head stays the same.
* **跟別校一起訂電路板。** 100 片以上，工廠焊好的一片只要 NT$50–70。Order boards with other schools: from 100, a soldered board is NT$50–70.

## 每年 Every year

| 一站 One station | 大約 About |
|---|---:|
| 電費：平均 3 W，一年 26 度 Electricity: 3 W, 26 kWh | 100 |
| 補傘：五把裡壞或丟一把 New umbrellas: one in five breaks or goes missing | 300–450 |
| 定位款電池 Batteries for the finder umbrellas | 30–60 |

收入（可以全部設成 0）：抗風款一次 NT$5、定位款 NT$10。一天借出兩把抗風款，一學期就補得回來。
Income, which you may set to nothing: storm NT$5 a loan, finder NT$10. Two storm loans a day pay for the above within a term.

**沒算進去 Not included:** 列印機和工具、工錢、伺服器（任何一台舊電腦都行）、網域、台灣賣家的運費。如果附近沒有插座，請合格電工加裝。
A printer and tools, labour, a server (any old computer will do), a domain name, shipping inside Taiwan. If there is no socket nearby, have a qualified electrician add one.

**App 上架 App stores:** Apple Developer US$99 一年，Google Play US$25 一次。可以不上架：用網頁就能借還。Optional: borrowing works from the web page too.

改數量用 [BOM.xlsx](../hardware/BOM.xlsx)：黃色格子改了，數量、單價和總價會自己換。To try other numbers, edit the yellow cells in the workbook.

## 電子零件 Electronics

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| CKasa 電路板，空板 10 片<br>CKasa circuit board, 10 bare ones<br><sub>含運費。10 站以上改買工廠焊好零件的。From 10 stations: with the small parts already soldered on</sub> | 9 | 1 × 10 片 | 430–600 | 50–70 | 31–45 | [JLCPCB](https://jlcpcb.com/help/article/how-much-does-shipping-cost)<br>[JLCPCB](https://jlcpcb.com/help/article/pcb-assembly-price) |
| 板上的小零件，10 片份<br>Small parts for 10 boards<br><sub>清單：hardware/pcb/order/bom-*.csv，可直接上傳。List to upload</sub> | 9 | 1 × 10 片 | 270–530 | （含在板子裡 in the board） | （含在板子裡 in the board） | [LCSC](https://www.lcsc.com/) |
| ESP32-C3 SuperMini 開發板<br>ESP32-C3 SuperMini board | 9 | 10 個 | 530–960 | 55–91 | 41–58 | [露天](https://www.ruten.com.tw/item/22648275849951/)<br>[Alibaba](https://www.alibaba.com/product-detail/ESP32-C3-SuperMini-Development-Board-ESP32_1601207065528.html) |
| RC522 讀卡模組 60 × 39.5 mm<br>RC522 reader, 60 x 39.5 mm | 9 | 10 個 | 510–650 | 21–58 | 16–25 | [露天](https://www.ruten.com.tw/item/22647217451089/)<br>[Alibaba](https://www.alibaba.com/showroom/rc522-rfid-reader-writer.html) |
| MG90S 金屬齒輪伺服馬達<br>MG90S metal-gear servo | 8 | 9 個 | 441–684 | 41–63 | 28–46 | [露天](https://www.ruten.com.tw/find/?q=MG90S)<br>[Alibaba](https://www.alibaba.com/showroom/servo-mg90s-price.html) |
| KW11-3Z 微動開關，滾輪<br>KW11-3Z micro switch, roller | 8 | 9 個 | 45–243 | ~5–16 | ~4–5 | [露天](https://www.ruten.com.tw/item/22635491033873/) |
| KW11-3Z 微動開關，直柄<br>KW11-3Z micro switch, plain lever | 8 | 9 個 | 45–243 | ~5–16 | ~4–5 | [露天](https://www.ruten.com.tw/item/22635491033873/) |
| ESP32-2432S028R 觸控螢幕板，2.8 吋<br>ESP32-2432S028R board with 2.8 in touch screen<br><sub>俗稱 CYD，整台站的螢幕和網路。The screen and the Wi-Fi of the whole station</sub> | 1 | 1 個 | 633–791 | 308–401 | 308 | [露天](https://www.ruten.com.tw/find/?q=ESP32-2432S028R)<br>[Alibaba](https://www.alibaba.com/wholesale/development-board-touch.html) |
| WS2812B 燈條 60 燈/m，1 m<br>WS2812B strip, 60 LEDs/m, 1 m | 37 | 1 × 60 燈 | 78–91 | ~1.3–1.4 | ~1–1.3 | [露天](https://www.ruten.com.tw/find/?q=WS2812B+60%E7%87%88) |
| XH 2.54 4P 雙頭線，20–30 cm<br>XH 2.54 4-pin lead, both ends, 20 to 30 cm<br><sub>格和格之間，每格一條。Between the slots, one for each</sub> | 8 | 9 條 | 18–126 | ~2–8 | ~1.6–2 | [露天](https://www.ruten.com.tw/item/22012369470961/) |
| JST 1.25 4P 轉杜邦線，螢幕用<br>JST 1.25 4-pin to Dupont lead, for the screen | 2 | 2 條 | 16–36 | ~8–13 | ~6.4–8 | [露天](https://www.ruten.com.tw/item/22630226700943/) |
| 杜邦線 母對母 10 cm，40 條<br>Dupont leads, both ends female, 10 cm, 40<br><sub>讀卡用，兩頭直接插。For the readers: plugs on at both ends</sub> | 63 | 2 × 40 條 | 16–40 | ~0.2–0.35 | ~0.16–0.2 | [露天](https://www.ruten.com.tw/find/?q=DIY_LAB+2075) |
| 杜邦線 母對母 30 cm，40 條<br>Dupont leads, both ends female, 30 cm, 40<br><sub>剪成兩半，焊在燈條和開關上。Cut in half and soldered to the light strips and switches</sub> | 59 | 2 × 40 條 | 36–114 | ~0.45–0.94 | ~0.36–0.45 | [露天](https://www.ruten.com.tw/item/22322830170617/) |
| 無源蜂鳴器<br>Passive buzzer | 1 | 1 個 | 7–10 | ~7–8.5 | ~5.6–7 | [傑森創工](https://www.jmaker.com.tw/search?q=蜂鳴器) |
| USB-C 充電頭，標示 5 V 3 A，有 BSMI<br>USB-C charger marked 5 V 3 A, with BSMI mark | 1 | 1 個 | 99–299 | ~99–199 | ~79–99 | [露天](https://www.ruten.com.tw/item/22114580060661/) |
| USB-C 雙頭線，2 m<br>USB-C to USB-C cable, 2 m | 1 | 1 條 | 43–69 | ~43–56 | ~34–43 | [露天](https://www.ruten.com.tw/item/21823172177876/) |

## 五金 Hardware

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| 木板 90 × 14 × 1.8 cm<br>Board, 90 x 14 x 1.8 cm<br><sub>松木或夾板，請店家裁。工科教室的邊料也行。Pine or plywood, cut by the shop</sub> | 1 | 1 片 | 200–400 | ~200–300 | ~160–200 | [露天](https://www.ruten.com.tw/item/22116911058286/) |
| 牆面螺絲 5 × 60 和 8 mm 尼龍壁虎<br>Wall screws 5 x 60 with 8 mm nylon plugs<br><sub>依牆面材質，請總務處確認。Ask the school’s maintenance office</sub> | 4 | 1 × 10 組 | 36–108 | ~3.6–7.2 | ~2.9–3.6 | [露天](https://www.ruten.com.tw/item/22321779188224/) |
| M5 四爪螺帽<br>M5 pronged tee nut<br><sub>一包數量下單前確認。Check how many are in a pack</sub> | 36 | 2 × 20 個 | 44–200 | ~1.1–3 | ~0.88–1.1 | [露天](https://www.ruten.com.tw/item/22622779946804/) |
| M5 × 20 圓頭內六角，不鏽鋼<br>M5 x 20 button head, stainless | 36 | 2 × 20 個 | 56–122 | ~1.4–2.2 | ~1.1–1.4 | [露天](https://www.ruten.com.tw/item/21916032010500/) |
| 不鏽鋼圓柱銷 5 × 40<br>Steel dowel pin 5 x 40 | 8 | 8 個 | 160–400 | ~20–35 | ~16–20 | [露天](https://www.ruten.com.tw/item/21450964648717/) |
| 不鏽鋼扭簧，線徑 0.8、外徑 8<br>Torsion spring, 0.8 wire, 8 outside | 8 | 9 個 | 225–270 | ~25–28 | ~20–25 | [露天](https://www.ruten.com.tw/item/22620720866876/) |
| M3 × 10 沉頭防盜梅花螺絲<br>M3 x 10 countersunk security Torx<br><sub>上蓋和主機。Lids and head</sub> | 56 | 7 × 10 個 | 140–168 | ~2–2.2 | ~1.6–2 | [露天](https://www.ruten.com.tw/item/22625923526903/) |
| M3 熱熔銅螺母，長 5.7，100 顆<br>M3 heat-set inserts, 5.7 long, 100 | 52 | 1 × 100 個 | 81–106 | ~0.81–0.94 | ~0.65–0.81 | [露天](https://www.ruten.com.tw/find/?q=M3+%E7%86%B1%E7%86%94+%E9%8A%85%E8%9E%BA%E6%AF%8D) |
| M2 × 8 小自攻螺絲，雜包<br>Small self-tapping screws, M2 x 8, assorted<br><sub>鎖開關。伺服馬達的螺絲隨馬達附。For the switches. The servos bring their own</sub> | 33 | 1 × 50 個 | 30–60 | ~0.6–0.9 | ~0.48–0.6 | [露天](https://www.ruten.com.tw/find/?q=M2+%E8%87%AA%E6%94%BB+%E8%9E%BA%E7%B5%B2) |
| 塑膠長水盤，約 45–60 cm<br>Long plastic drip tray, about 45 to 60 cm<br><sub>花槽底盤，放地上接水。A planter tray on the floor</sub> | 2 | 2 個 | 104–278 | ~52–96 | ~42–52 | [露天](https://www.ruten.com.tw/item/21527981753011/) |
| 告示：A3 列印加護貝<br>Sign: one A3 print, laminated | 1 | 1 張 | 20–60 | ~20–40 | ~16–20 | [影印店 Print shop](../hardware/sign/sign.pdf) |
| 雙面膠、0.5 mm 泡棉膠、束帶<br>Double-sided tape, 0.5 mm foam tape, cable ties | 1 | 1 組 | 30–60 | ~30–45 | ~24–30 | [露天](https://www.ruten.com.tw/find/?q=%E9%9B%99%E9%9D%A2%E8%86%A0+%E6%9D%9F%E5%B8%B6) |

## 列印線材 Filament

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| PETG 1 kg，米白<br>PETG 1 kg, light beige<br><sub>插槽、主機、基本款傘扣。Slots, head, basic collars</sub> | 1,433 | 2 × 1,000 g | 548–688 | 274–344/kg | 100–200/kg | [露天](https://www.ruten.com.tw/item/22614401978004/)<br>[Alibaba](https://www.alibaba.com/showroom/wholesale-petg-filament.html) |
| PETG 1 kg，磚紅<br>PETG 1 kg, brick red<br><sub>上蓋、鎖鉤、抗風款傘扣。Lids, hooks, storm collars</sub> | 666 | 1 × 1,000 g | 274–344 | 274–344/kg | 100–200/kg | [露天](https://www.ruten.com.tw/item/22614401978004/)<br>[Alibaba](https://www.alibaba.com/showroom/wholesale-petg-filament.html) |

## 雨傘 Umbrellas

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| 基本款：23 吋自動直傘<br>Basic: 23 in stick umbrella, auto open<br><sub>或用失物招領的舊傘，0 元。握把下要有 45 mm 裸露中棒。Or unclaimed lost umbrellas, for nothing</sub> | 8 | 8 把 | 792–1,200 | 77–112 | 71–99 | [PChome](https://24h.pchome.com.tw/prod/DXAB71-A900FH6LO)<br>[Alibaba](https://www.alibaba.com/product-detail/CHUVABAND-23-Inch-8k-Wholesale-Promotion_1601637745947.html) |
| 抗風款：27 吋十六骨<br>Storm: 27 in, 16 ribs | 2 | 2 把 | 398–530 | 89–149 | 86–127 | [露天](https://www.ruten.com.tw/find/?q=27%E5%90%8B+16%E9%AA%A8+%E7%9B%B4%E5%82%98)<br>[Alibaba](https://www.alibaba.com/showroom/16-ribs-umbrella.html) |
| 定位款：同抗風款，換個顏色<br>Finder: same as storm, another colour<br><sub>需要 60 mm 裸露中棒。Needs 60 mm of bare shaft</sub> | 2 | 2 把 | 398–530 | 89–149 | 86–127 | [露天](https://www.ruten.com.tw/find/?q=27%E5%90%8B+16%E9%AA%A8+%E7%9B%B4%E5%82%98)<br>[Alibaba](https://www.alibaba.com/showroom/16-ribs-umbrella.html) |
| 藍牙防丟器 iTag，含電池<br>iTag Bluetooth tag, battery included<br><sub>先買一個試：位址必須固定。Try one first: its address must never change</sub> | 2 | 2 個 | 130–140 | ~65–68 | ~52–65 | [露天](https://www.ruten.com.tw/find/?q=iTag+%E8%97%8D%E7%89%99+%E9%98%B2%E4%B8%9F) |
| NTAG213 貼紙 25 mm，60 張<br>NTAG213 stickers, 25 mm, 60<br><sub>含邊 26 mm，沿線圈剪到 25。Sold 26 mm wide: trim the clear edge to 25</sub> | 48 | 1 × 60 張 | 190–298 | 3.2–5 | 3.2–5 | [露天](https://www.ruten.com.tw/item/22533508217468/) |
| M3 × 25 圓頭防盜梅花螺絲<br>M3 x 25 button head security Torx | 48 | 6 × 10 個 | 78–120 | ~1.3–1.6 | ~1–1.3 | [露天](https://www.ruten.com.tw/item/22644063399389/) |
| M3 螺帽，不鏽鋼<br>M3 nut, stainless | 48 | 1 × 50 個 | 30–66 | ~0.6–0.96 | ~0.48–0.6 | [露天](https://www.ruten.com.tw/item/22322862450949/) |
| M2.5 × 14 防盜梅花螺絲<br>M2.5 x 14 security Torx<br><sub>電池不能讓人徒手打開，一定要裝。Must be fitted: a coin cell may not be reachable by hand</sub> | 4 | 1 × 10 個 | 33–64 | ~3.3–4.8 | ~2.6–3.3 | [露天](https://www.ruten.com.tw/item/22445178886960/) |
| 矽膠片 1 mm，寬 38，自黏，1 m<br>Silicone sheet, 1 mm, 38 wide, 1 m | 420 | 1 × 1,000 mm | 82–270 | ~0.082–0.18 | ~0.066–0.082 | [露天](https://www.ruten.com.tw/find/?q=%E7%9F%BD%E8%86%A0%E7%89%87+1mm+%E8%87%AA%E9%BB%8F) |

## 怎麼看價格 How to read the prices

* 網拍價格天天在變，連結失效時用品名搜尋。Marketplace prices move daily. If a link is dead, search for the name.
* 只查到一個價格時，高價用它加三成。Where only one price was found, "high" is 30 % more.
* 中國工廠的價格是網頁上的開價，不是報價，已乘上美元 33.1 和 1.25（運費、5 % 營業稅、報關）。下單前一定要重新詢價。
  Factory prices are asking prices from web pages, not quotes. They are multiplied by 33.1 NT$ to the dollar and by 1.25 for freight, tax and customs. Ask for a quote before you order.
* 有 ~ 的沒查到大量價：10 站用台灣賣家的低價，100 站再少兩成，是估計。"~" means no quantity price was found. Those are estimates: the lower shop price for ten stations, a fifth less for a hundred.
* 「買」多算一成備品並湊整包，所以會剩。"Buy" adds 10 % spares to small parts and rounds up to whole packs, so some is left over.
* 戶外請改用 ASA，每公斤約 410–1,090。Outdoors, use ASA instead.

> 這個版本還沒有做出實體。先做一格插槽和一個傘扣，試過再買全部。
> This version has not been built yet. Make one slot and one collar, try them, then buy the rest.

Generated by `hardware/bom.py`. Change the table there, not here.
