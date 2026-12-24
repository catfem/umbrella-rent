# 接線 Wiring

全站只有 5 V，從一個普通的 USB-C 手機充電器來。線都插在電路板上，要焊的只剩燈條和開關那一頭。
The whole station runs on 5 V from an ordinary USB-C phone charger. Everything plugs into the board. Only the far ends at
the light strips and switches are soldered.

![電路板上的插座 The plugs on the board](images/wiring.jpg)

直排的插座由上到下讀，螢幕那排由左到右讀。板子背面也印了每一腳的名字。
Read the upright plugs from the top down, and the screen's from left to right. The names are printed on the back as well.

```
 上層 Upper      1 ◄─ 2 ◄─ 3 ◄─ 4 ◄─ 5 ◄─ 6 ◄─ 7 ◄─ 8 ◄─┐
                                                          │ 線槽裡，1 m 的線   in the duct, 1 m lead
                                        螢幕 Screen ─ 主機 Head ◄─ USB-C ─ 充電器 Charger, 5 V 3 A
                                                          │ 線槽裡，1 m 的線   in the duct, 1 m lead
 下層 Lower      9 ◄─ 10 ◄─ 11 ◄─ 12 ◄─ 13 ◄─ 14 ◄─ 15 ◄─ 16 ◄─┘
```

格和格之間是 20 cm 的現成 XH 4P 線，一層 7 條。只裝一層時，少接往上的那一條就好。往下的線太長沒關係，折好收在線槽裡。
Between slots: ready-made XH 4-pin leads of 20 cm, seven in each layer. With one layer, leave the lead that goes up out. The one that goes down is longer than it needs to be: fold the rest into the duct.

## 主機 The head

| 從 From | 到 To |
|---|---|
| 充電器 Charger | 主機板的 USB-C。線從下面進來，用束帶固定 The head board's USB-C, from below, tied down |
| 匯流排兩個插座 The two bus sockets | 一條往上到第 8 格，一條往下到第 16 格，都從左邊的缺口出去，走線槽 One lead up to slot 8, one down to slot 16, both out of the gate on the left and through the duct |
| 螢幕板 Screen board, `P1`: `VIN`, `GND` | 主機板 `5V`, `GND` |
| 螢幕板 Screen board, `CN1`: `IO27`, `IO22` | 主機板 `TX`, `RX` |
| RC522 | 8 針那排，一對一，`IRQ` 不接 The row of eight, straight across, without `IRQ` |
| 蜂鳴器（無源）Buzzer, passive | `SERVO` 的 `GND` 和 `signal`，中間空著 `GND` and `signal` of the servo plug, middle pin empty |
| 5 顆燈的燈條 Light bar, 5 LEDs | `LIGHT` |

* 螢幕要兩條 **JST 1.25 mm 4P** 的線，另一頭是杜邦母座。`P1` 的 `TX`、`RX` 不要接，那是燒錄用的。
  The screen takes two **JST 1.25 mm 4-pin** leads with loose Dupont ends. Leave `TX` and `RX` of `P1` alone: they belong to its USB port.
* `P1` 的 `VIN` 接錯會燒掉螢幕。通電前，先用電表確認 `VIN` 到 `5V` 是通的、和 `GND` 不通。
  A wrong `VIN` kills the screen. Before switching on, check with a meter that `VIN` reaches `5V` and not `GND`.
* **RC522 只能用 3.3 V，全站只有這一片。** 線插反會燒掉它：`SDA` 在最上面，靠近 USB-C 那一頭。線不要超過 10 公分。
  **The RC522 is a 3.3 V part, and the station's only one.** A lead put on backwards kills it: `SDA` goes at the top, on the USB-C side. Keep the lead under 10 cm.

## 每一格插槽 Each slot

| 從 From | 到 To |
|---|---|
| 伺服馬達 Servo | `SERVO`，棕線在最上面 brown wire at the top |
| 兩邊的燈，各 2 顆 Two LEDs on each side | `LIGHT`，兩條並接 both strips on the same three wires |
| 喉部撥片後面的開關，接 **`COM` 和 `NC`** The switch behind the lever in the throat, on **`COM` and `NC`** | `SEAT` |
| 鎖鉤旁邊的開關，接 **`COM` 和 `NO`** The switch beside the hook, on **`COM` and `NO`** | `LOCK` |

* 兩個開關接的腳不一樣：格子空著時撥片壓住 `SEAT`，掛上傘就放開；鎖鉤關好時壓住 `LOCK`。兩條線不分方向。
  The two switches use different legs. The lever holds `SEAT` down while the slot is empty and lets go when an umbrella hangs there. The shut hook holds `LOCK` down. The two wires of a switch may go either way round.
* 插槽裡沒有讀卡機，8 針那排空著就好。There is no reader in a slot. The row of eight stays empty.
* 燈條和開關：30 公分的杜邦線剪成兩半，剪斷的那頭焊在零件上，另一頭直接插。右邊的燈條接在左邊那條的同三個焊點上。
  Lights and switches: cut 30 cm Dupont leads in half and solder the cut ends to the part. The right strip hangs on the same three pads as the left one.
* 燈條有箭頭，從 `DIN` 那頭進。The strips have an arrow: go in at `DIN`.

## 匯流排 The bus

四條線：`5V`、`GND`、`A`、`B`。插座有方向，插不反。兩個插座內部相通，哪個進、哪個出都可以。
Four wires. The sockets only go in one way, and the two on a board are joined, so either can be the way in.

* 線短又慢，所以**不需要**終端電阻。The line is short and slow, so it needs **no** end resistors.
* 每片板子有自己的 1.1 A 自復保險絲：一格短路，別格照常。
  Every board has its own 1.1 A fuse that resets itself. One shorted slot doesn't stop the others.
* 充電器一定要有 BSMI 標誌，而且標示 **5 V 3 A**。只有「9 V 2.2 A」的不行。
  The charger must carry the BSMI mark and say **5 V 3 A**. "9 V 2.2 A" alone is not enough.

## 腳位 Pins

ESP32-C3 SuperMini。`firmware/slot-node/include/pins.h` 和電路板用同一張表。The firmware and the board share this table.

| GPIO | 插槽 Slot | 主機 Head |
|---|---|---|
| 0 | 鎖鉤開關 Lock switch | |
| 1 | 到位開關 Seat switch | |
| 3 | 燈 Lights | 燈 Lights |
| 4 | 伺服馬達 Servo | 蜂鳴器 Buzzer |
| 5, 6, 7, 10 | | RC522 `SDA`, `SCK`, `MOSI`, `MISO` |
| 20, 21 | 匯流排 Bus RX, TX | 相同 same |

2、8、9 決定晶片怎麼開機，所以不接。2, 8 and 9 decide how the chip starts, so nothing is on them.

## 蓋上蓋子之前 Before the lids go on

1. 還沒通電：電表量 `5V` 和 `GND` 之間，不能短路。Power off: no short between `5V` and `GND`.
2. 通電：最左邊的第 1 格和第 9 格離主機最遠，都要量得到 4.5 V 以上。Power on: at least 4.5 V at slots 1 and 9, the two farthest from the head.
3. 拔掉電源，把一把傘掛進去，要「喀」一聲，而且拉不出來也提不起來。Unplug it and hang an umbrella in. It must click, and neither pull nor lift out.
4. 插回電源，在後台一格一格開鎖，傘拉得出來才算好。Plug it back in, unlock each slot from the console, and pull the umbrella out.
5. 每條進站的線先往下垂再往上，水才不會順著流進去。Every cable that comes in hangs down first, so water drips off.

大螢幕版（Raspberry Pi）的程式還在，見 [DEPLOY.md](DEPLOY.md)。The software for a big screen on a Raspberry Pi is still here.
