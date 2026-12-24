# 材料與價格 Parts and prices

新台幣，2026-12-24 查到的價格。一站兩層共 16 格，配 20 把傘（基本款 16、抗風款 4）。傘上什麼都不裝。
NT$, prices seen on 2026-12-24. One station has two layers, 16 slots in all, and 20 umbrellas. Nothing goes on the umbrellas.

| 每站平均 Per station | 做 1 站 Building 1 | 一次 10 站 10 at once | 一次 100 站 100 at once |
|---|---:|---:|---:|
| 站點本身 The station itself | 7,200–12,800 | 5,800–9,000 | 4,100–5,700 |
| **加上 20 把傘 With 20 umbrellas** | **9,500–16,200** | **7,400–11,400** | **5,600–7,800** |
| 只裝一層，8 格 One layer, 8 slots | 4,600–7,900 | 3,200–5,000 | 2,300–3,200 |

* **每一格 NT$450–800**，上一版（一層、傘上有傘扣）是 650–1,100。That is per slot. The last version, one layer with collars, came to 650–1,100.
* 三站一起做，全校 3,300 人每人大約 NT$12，付一次。Three stations come to about NT$12 for each of 3,300 students, once.
* 先裝一層也可以，之後再往上加。One layer is enough to start with. The second goes on later.
* 100 站是很多學校一起訂的價錢。A hundred stations means many schools ordering together.

## 錢花在哪裡 Where the money goes

| 每站平均 Per station | 1 站 | 10 站 | 100 站 |
|---|---:|---:|---:|
| 電子零件 Electronics | 4,590–7,650 | 3,450–5,320 | 2,530–3,520 |
| 五金 Hardware | 1,740–4,080 | 1,640–2,830 | 1,320–1,660 |
| 列印線材 Filament | 820–1,030 | 670–850 | 250–490 |
| 雨傘 Umbrellas | 2,380–3,460 | 1,590–2,380 | 1,480–2,100 |

**便宜在哪裡 What made it cheaper**

| 以前 Before | 現在 Now | |
|---|---|---|
| 每把傘一個傘扣、四張標籤、八顆螺絲 a collar, four tags and eight screws on every umbrella | 什麼都不裝 nothing | 每把省 70–110 saved on each |
| 每格一片讀卡板 a card reader in every slot | 全站一片 one for the station | 每格省 50–65 saved on each |
| 一個主機帶 8 格 one head for 8 slots | 帶 16 格 for 16 | 主機的錢分成兩倍的格子 its cost is shared by twice as many |
| Raspberry Pi、7 吋螢幕、記憶卡 | 一片現成的 2.8 吋觸控板 one ready-made touch board | 6,400–8,000 → 630–790 |
| 鋁擠型機架 aluminium frame | 一片木板裁四段 one plank in four pieces | 2,150–3,400 → 430–560 |
| 12 V 變壓器和兩個降壓模組 12 V supply and two converters | 手機充電器 a phone charger | 1,750–2,400 → 140–370 |

## 還能更省 Cheaper still

* **傘用失物招領的。** 沒人領的長傘直接掛上去就能借。Unclaimed umbrellas from lost property work as they are: just hang them up.
* **用學校的 3D 列印機**，生活科技教室通常有。木板用工場的邊料。Use the school workshop’s printer, and an offcut for the board.
* **先裝一層。** 主機照樣是一台，之後再往上加。Start with one layer and add the other later: the head stays the same.
* **跟別校一起訂電路板。** 100 片以上，工廠焊好的一片只要 NT$50–70。Order boards with other schools: from 100, a soldered board is NT$50–70.

## 每年 Every year

| 一站 One station | 大約 About |
|---|---:|
| 電費：平均約 6 W，一年 53 度 Electricity: about 6 W, 53 kWh | 200 |
| 補傘：五把裡壞或丟一把 New umbrellas: one in five breaks or goes missing | 480–700 |

收入（可以設成 0）：抗風款一次 NT$5。一天借出一把，一學年 200 天就有 1,000。
Income, which you may set to nothing: storm NT$5 a loan. One a day makes 1,000 in a school year of 200 days.

**沒算進去 Not included:** 列印機和工具、工錢、伺服器（任何一台舊電腦都行）、網域、台灣賣家的運費。如果附近沒有插座，請合格電工加裝。
A printer and tools, labour, a server (any old computer will do), a domain name, shipping inside Taiwan. If there is no socket nearby, have a qualified electrician add one.

**App 上架 App stores:** Apple Developer US$99 一年，Google Play US$25 一次。可以不上架：用網頁就能借還。Optional: borrowing works from the web page too.

改數量用 [BOM.xlsx](../hardware/BOM.xlsx)：黃色格子改了，數量、單價和總價會自己換。To try other numbers, edit the yellow cells in the workbook.

## 電子零件 Electronics

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| CKasa 電路板，空板 10 片<br>CKasa circuit board, 10 bare ones<br><sub>含運費，一次訂 20 片會比兩包便宜。10 站以上改買工廠焊好零件的。Shipping included; 20 in one order cost less than two packs. From 10 stations: with the small parts already soldered on</sub> | 17 | 2 × 10 片 | 860–1,200 | 50–70 | 31–45 | [JLCPCB](https://jlcpcb.com/help/article/how-much-does-shipping-cost)<br>[JLCPCB](https://jlcpcb.com/help/article/pcb-assembly-price) |
| 板上的小零件，10 片份<br>Small parts for 10 boards<br><sub>清單：hardware/pcb/order/bom-*.csv，可直接上傳。List to upload</sub> | 17 | 2 × 10 片 | 540–1,060 | （含在板子裡 in the board） | （含在板子裡 in the board） | [LCSC](https://www.lcsc.com/) |
| ESP32-C3 SuperMini 開發板<br>ESP32-C3 SuperMini board | 17 | 19 個 | 1,007–1,824 | 55–91 | 41–58 | [露天](https://www.ruten.com.tw/item/22648275849951/)<br>[Alibaba](https://www.alibaba.com/product-detail/ESP32-C3-SuperMini-Development-Board-ESP32_1601207065528.html) |
| MG90S 金屬齒輪伺服馬達<br>MG90S metal-gear servo | 16 | 18 個 | 882–1,368 | 41–63 | 28–46 | [露天](https://www.ruten.com.tw/find/?q=MG90S)<br>[Alibaba](https://www.alibaba.com/showroom/servo-mg90s-price.html) |
| KW11-3Z 微動開關，直柄，10 個<br>KW11-3Z micro switches, plain lever, 10 | 32 | 4 × 10 個 | 160–240 | ~4–5 | ~3.2–4 | [露天](https://www.ruten.com.tw/item/21728682991869/) |
| ESP32-2432S028R 觸控螢幕板，2.8 吋<br>ESP32-2432S028R board with 2.8 in touch screen<br><sub>俗稱 CYD，整台站的螢幕和網路。The screen and the Wi-Fi of the whole station</sub> | 1 | 1 個 | 633–791 | 308–401 | 308 | [露天](https://www.ruten.com.tw/find/?q=ESP32-2432S028R)<br>[Alibaba](https://www.alibaba.com/wholesale/development-board-touch.html) |
| RC522 讀卡模組 60 × 39.5 mm<br>RC522 reader, 60 x 39.5 mm<br><sub>全站只有一片，讀學生證。One for the whole station, for the student cards</sub> | 1 | 1 個 | 51–65 | 21–58 | 16–25 | [露天](https://www.ruten.com.tw/item/22647217451089/)<br>[Alibaba](https://www.alibaba.com/showroom/rc522-rfid-reader-writer.html) |
| WS2812B 燈條 60 燈/m，1 m<br>WS2812B strip, 60 LEDs/m, 1 m | 69 | 2 × 60 燈 | 156–182 | ~1.3–1.4 | ~1–1.3 | [露天](https://www.ruten.com.tw/find/?q=WS2812B+60%E7%87%88) |
| XH 2.54 4P 雙頭線，20 cm<br>XH 2.54 4-pin lead, both ends, 20 cm<br><sub>格和格之間。Between the slots</sub> | 16 | 18 條 | 36–252 | ~2–8 | ~1.6–2 | [露天](https://www.ruten.com.tw/item/22012369470961/) |
| XH 2.54 4P 雙頭線，22AWG，1 m<br>XH 2.54 4-pin lead, both ends, 22 AWG, 1 m<br><sub>主機到上、下兩層。From the head to each layer</sub> | 2 | 2 條 | 40–66 | ~20–26 | ~16–20 | [露天](https://www.ruten.com.tw/item/22409875808890/) |
| JST 1.25 4P 轉杜邦線，螢幕用<br>JST 1.25 4-pin to Dupont lead, for the screen | 2 | 2 條 | 16–36 | ~8–13 | ~6.4–8 | [露天](https://www.ruten.com.tw/item/22630226700943/) |
| 杜邦線 母對母 10 cm，40 條<br>Dupont leads, both ends female, 10 cm, 40<br><sub>讀卡用，兩頭直接插。For the reader: plugs on at both ends</sub> | 7 | 1 × 40 條 | 8–20 | ~0.2–0.35 | ~0.16–0.2 | [露天](https://www.ruten.com.tw/find/?q=DIY_LAB+2075) |
| 杜邦線 母對母 30 cm，40 條<br>Dupont leads, both ends female, 30 cm, 40<br><sub>剪成兩半，焊在燈條和開關上。Cut in half and soldered to the light strips and switches</sub> | 115 | 3 × 40 條 | 54–171 | ~0.45–0.94 | ~0.36–0.45 | [露天](https://www.ruten.com.tw/item/22322830170617/) |
| 無源蜂鳴器<br>Passive buzzer | 1 | 1 個 | 7–10 | ~7–8.5 | ~5.6–7 | [傑森創工](https://www.jmaker.com.tw/search?q=蜂鳴器) |
| USB-C 充電頭，標示 5 V 3 A，有 BSMI<br>USB-C charger marked 5 V 3 A, with BSMI mark | 1 | 1 個 | 99–299 | ~99–199 | ~79–99 | [露天](https://www.ruten.com.tw/item/22114580060661/) |
| USB-C 雙頭線，2 m<br>USB-C to USB-C cable, 2 m | 1 | 1 條 | 43–69 | ~43–56 | ~34–43 | [露天](https://www.ruten.com.tw/item/21823172177876/) |

## 五金 Hardware

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| 木板 244 × 14 × 1.8 cm<br>Pine plank, 244 x 14 x 1.8 cm<br><sub>裁成 64、64、65、36.5 cm 四段。價格依賣家的尺寸表按面積估。Cut into 64, 64, 65 and 36.5 cm. Price worked out by area from the shop’s range of sizes</sub> | 230 | 1 × 244 cm | 430–560 | 1.8–2.3 | 1.4–1.8 | [露天](https://www.ruten.com.tw/item/22131261027692/) |
| 牆面螺絲 5 × 60 和 8 mm 尼龍壁虎<br>Wall screws 5 x 60 with 8 mm nylon plugs<br><sub>依牆面材質，請總務處確認。Ask the school’s maintenance office</sub> | 13 | 2 × 10 組 | 72–216 | ~3.6–7.2 | ~2.9–3.6 | [露天](https://www.ruten.com.tw/item/22321779188224/) |
| M5 四爪螺帽<br>M5 pronged tee nut<br><sub>螺紋段要 8 mm 以上，一包幾顆下單前確認。The threaded barrel must be 8 mm or longer. Check how many are in a pack</sub> | 36 | 2 × 20 個 | 44–200 | ~1.1–3 | ~0.88–1.1 | [露天](https://www.ruten.com.tw/item/22622779946804/) |
| M5 × 20 圓頭內六角，不鏽鋼<br>M5 x 20 button head, stainless | 36 | 2 × 20 個 | 56–122 | ~1.4–2.2 | ~1.1–1.4 | [露天](https://www.ruten.com.tw/item/21916032010500/) |
| 不鏽鋼圓柱銷 5 × 35<br>Steel dowel pin 5 x 35 | 32 | 32 個 | 128–640 | ~4–12 | ~3.2–4 | [露天](https://www.ruten.com.tw/item/21948933149171/) |
| 不鏽鋼扭簧，線徑 0.8、外徑 8、4 圈<br>Torsion spring, 0.8 wire, 8 outside, 4 coils | 32 | 36 個 | 468–1,080 | ~13–22 | ~10–13 | [露天](https://www.ruten.com.tw/find/?q=%E6%89%AD%E5%8A%9B%E5%BD%88%E7%B0%A7+0.8) |
| M3 × 10 沉頭防盜梅花螺絲<br>M3 x 10 countersunk security Torx<br><sub>上蓋和主機。Lids and head</sub> | 72 | 8 × 10 個 | 160–192 | ~2–2.2 | ~1.6–2 | [露天](https://www.ruten.com.tw/item/22625923526903/) |
| M3 熱熔銅螺母，長 5.7，100 顆<br>M3 heat-set inserts, 5.7 long, 100 | 68 | 1 × 100 個 | 81–106 | ~0.81–0.94 | ~0.65–0.81 | [露天](https://www.ruten.com.tw/find/?q=M3+%E7%86%B1%E7%86%94+%E9%8A%85%E8%9E%BA%E6%AF%8D) |
| 小螺絲：M2 × 8 自攻、M3 × 12 頂絲、4 × 16 木螺絲<br>Small screws: M2 x 8 self-tapping, M3 x 12 set screws, 4 x 16 wood screws<br><sub>開關、舵臂、水槽架。伺服馬達的螺絲隨馬達附。For switches, servo arms and the gutter. The servos bring their own</sub> | 85 | 1 × 100 顆 | 60–120 | ~0.6–0.9 | ~0.48–0.6 | [露天](https://www.ruten.com.tw/find/?q=M2+%E8%87%AA%E6%94%BB+%E8%9E%BA%E7%B5%B2) |
| 線槽 15 × 10 mm，有背膠，1 m<br>Cable duct 15 x 10 mm, self-adhesive, 1 m | 1 | 1 條 | 14–28 | ~14–21 | ~11–14 | [露天](https://www.ruten.com.tw/item/21405109356523/) |
| 長水盤或 PVC 方形天溝，64 × 11 × 4 cm<br>Long tray or square PVC gutter, 64 x 11 x 4 cm<br><sub>兩層之間接水。寬度不能超過 11 cm。Between the layers. No wider than 11 cm</sub> | 1 | 1 個 | 87–420 | ~87–254 | ~70–87 | [露天](https://www.ruten.com.tw/item/22628065831676/) |
| 塑膠長水盤，約 45–60 cm<br>Long plastic drip tray, about 45 to 60 cm<br><sub>花槽底盤，放地上接水。A planter tray on the floor</sub> | 2 | 2 個 | 90–278 | ~45–92 | ~36–45 | [露天](https://www.ruten.com.tw/item/21803601175521/) |
| 告示：A3 列印加護貝<br>Sign: one A3 print, laminated | 1 | 1 張 | 20–60 | ~20–40 | ~16–20 | [影印店 Print shop](../hardware/sign/sign.pdf) |
| 雙面膠、0.5 mm 泡棉膠、束帶<br>Double-sided tape, 0.5 mm foam tape, cable ties | 1 | 1 組 | 30–60 | ~30–45 | ~24–30 | [露天](https://www.ruten.com.tw/find/?q=%E9%9B%99%E9%9D%A2%E8%86%A0+%E6%9D%9F%E5%B8%B6) |

## 列印線材 Filament

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| PETG 1 kg，米白<br>PETG 1 kg, light beige<br><sub>插槽和主機。Slots and head</sub> | 1,543 | 2 × 1,000 g | 548–688 | 274–344/kg | 100–200/kg | [露天](https://www.ruten.com.tw/item/22614401978004/)<br>[Alibaba](https://www.alibaba.com/showroom/wholesale-petg-filament.html) |
| PETG 1 kg，磚紅<br>PETG 1 kg, brick red<br><sub>上蓋、鎖鉤、主機面板。Lids, hooks, the head’s face</sub> | 694 | 1 × 1,000 g | 274–344 | 274–344/kg | 100–200/kg | [露天](https://www.ruten.com.tw/item/22614401978004/)<br>[Alibaba](https://www.alibaba.com/showroom/wholesale-petg-filament.html) |

## 雨傘 Umbrellas

| 品項 Item | 一站用 Per station | 1 站：買 Buy | 小計 Subtotal | 10 站單價 Each at 10 | 100 站單價 Each at 100 | 哪裡買 Where |
|---|---:|---:|---:|---:|---:|---|
| 基本款：23 吋自動直傘<br>Basic: 23 in stick umbrella, auto open<br><sub>或用失物招領的舊傘，0 元。鐵桿 8–14 mm，握把下要有 42 mm 裸露。Or unclaimed lost umbrellas, for nothing. Shaft 8 to 14 mm, 42 mm of it bare under the handle</sub> | 16 | 16 把 | 1,584–2,400 | 77–112 | 71–99 | [PChome](https://24h.pchome.com.tw/prod/DXAB71-A900FH6LO)<br>[Alibaba](https://www.alibaba.com/product-detail/CHUVABAND-23-Inch-8k-Wholesale-Promotion_1601637745947.html) |
| 抗風款：27 吋十六骨<br>Storm: 27 in, 16 ribs<br><sub>只掛下層。Lower layer only</sub> | 4 | 4 把 | 796–1,060 | 89–149 | 86–127 | [露天](https://www.ruten.com.tw/find/?q=27%E5%90%8B+16%E9%AA%A8+%E7%9B%B4%E5%82%98)<br>[Alibaba](https://www.alibaba.com/showroom/16-ribs-umbrella.html) |

## 怎麼看價格 How to read the prices

* 網拍價格天天在變，連結失效時用品名搜尋。Marketplace prices move daily. If a link is dead, search for the name.
* 只查到一個價格時，高價用它加三成。Where only one price was found, "high" is 30 % more.
* 中國工廠的價格是網頁上的開價，不是報價，已乘上美元 33.1 和 1.25（運費、5 % 營業稅、報關）。下單前一定要重新詢價。
  Factory prices are asking prices from web pages, not quotes. They are multiplied by 33.1 NT$ to the dollar and by 1.25 for freight, tax and customs. Ask for a quote before you order.
* 有 ~ 的沒查到大量價：10 站用台灣賣家的低價，100 站再少兩成，是估計。"~" means no quantity price was found. Those are estimates: the lower shop price for ten stations, a fifth less for a hundred.
* 「買」多算一成備品並湊整包，所以會剩。"Buy" adds 10 % spares to small parts and rounds up to whole packs, so some is left over.
* 戶外請改用 ASA，每公斤約 410–1,090。Outdoors, use ASA instead.

> 這個版本還沒有做出實體。先做一格插槽，拿真的傘試過再買全部。
> This version has not been built yet. Make one slot, try it with a real umbrella, then buy the rest.

Generated by `hardware/bom.py`. Change the table there, not here.
