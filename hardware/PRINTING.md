# 列印 Printing

一站 = 兩層共 16 格插槽和一個主機。**只要兩種顏色、三捲 1 kg 的 PETG**：米白兩捲、磚紅一捲。全部不用支撐，傘上什麼都不用印。
One station: two layers with 16 slots, and the head. **Two colours, three 1 kg spools of PETG**: two beige, one red. No supports anywhere, and nothing to print for the umbrellas.

![全部的列印零件 Every printed part](renders/printed.jpg)

| | 重量 Weight | 時間 Time |
|---|---:|---:|
| 一格插槽 One slot | 124 g | 10 h |
| 主機 The head | 225 g | 16 h |
| **整站 Whole station** | **2.3 kg**：米白 1,559 g、磚紅 697 g | **180 h** |

時間是一般印表機 40–80 mm/s 的估計。Bambu、Prusa MK4 這類快的大約一半。四台一起印，一站約 45 小時。
Times are for an ordinary printer at 40 to 80 mm/s. A fast one needs about half. Four printers together take about 45 hours.

**先印一格插槽**（約 10 小時），拿每一種傘掛掛看：推得進去、會「喀」、拉不出來也抬不出來，再印其他的。
**Print one slot first**, about 10 hours. Hang every kind of umbrella in it: it must go in, click, and neither pull nor lift out. Then print the rest.

## 設定 Settings

| | |
|---|---|
| 材料 Material | PETG，先烘乾。戶外用 ASA。PETG, dried first. ASA outdoors. **不要用 PLA：** 熱和長時間受力會變形 no PLA, it bends with heat and steady load |
| 噴嘴、層高 Nozzle, layers | 0.4 mm, 0.2 mm |
| 溫度 Temperature | 噴嘴 240 °C，熱床 80 °C，以線材標示為準 or what the spool says |
| 熱床 Bed | 220 × 220 mm 以上 or larger |
| 頂層、底層 Top, bottom | 5, 4 |
| 填充 Infill | gyroid，比例照下表 as in the table |
| 支撐 Supports | 不用 none |

**外牆圈數和填充不要調低，也不要轉方向**，強度靠它們。`stl/` 裡的檔案已經擺好方向，直接切片就好。
**Don't lower the walls or infill, and don't turn the parts**: the strength depends on both. The files in `stl/` already lie the right way.

## 零件 Parts

| 檔案 File | 數量 Qty | 顏色 Colour | 外牆 Walls | 填充 Infill | 朝下的面 Side down | g | h |
|---|---:|---|---:|---:|---|---:|---:|
| `slot_body`<br><sub>插槽本體 Slot body</sub> | 16 | 米白 beige | 4 | 30% | 底面 floor | 84.7 | 7.0 |
| `slot_lid`<br><sub>上蓋 Lid</sub> | 16 | 磚紅 red | 4 | 40% | 頂面 top face | 23.4 | 1.8 |
| `pawl`<br><sub>鎖鉤 Hook</sub> | 16 | 磚紅 red | 6 | 100% | 頂面 top face | 8.8 | 0.7 |
| `seat_lever`<br><sub>撥片 Seat lever</sub> | 16 | 磚紅 red | 4 | 100% | 頂面 top face | 3.9 | 0.4 |
| `servo_arm`<br><sub>舵臂 Servo arm</sub> | 16 | 磚紅 red | 4 | 100% | 平面 flat side | 1.1 | 0.1 |
| `window_1` … `window_16`<br><sub>燈窗，號碼 1–16 各兩片 Light windows, two of each number</sub> | 32 | 米白 beige | 2 | 100% | 正面朝上 front up | 0.8 | 0.1 |
| `head_back`<br><sub>主機後殼 Head, back</sub> | 1 | 米白 beige | 4 | 100% | 背面 back | 105.5 | 7.6 |
| `head_face`<br><sub>主機面板 Head, face</sub> | 1 | 磚紅 red | 4 | 40% | 斜面 sloped front | 101.8 | 7.3 |
| `head_clamp`<br><sub>主機壓框 Head, clamp frame</sub> | 1 | 米白 beige | 4 | 100% | 平面 flat side | 15.3 | 1.3 |
| `head_window`<br><sub>主機燈窗 Head, light window</sub> | 1 | 米白 beige | 2 | 100% | 正面 front | 2.4 | 0.2 |
| `gate_blank`<br><sub>小塞片，每層最左邊一片 Blank for the open side of slots 1 and 9</sub> | 2 | 米白 beige | 3 | 100% | 平面 flat side | 0.6 | 0.1 |
| `gutter_bracket`<br><sub>水盤支架，上層才要 Tray bracket, for the upper layer</sub> | 2 | 米白 beige | 4 | 40% | 側面 its side | 26.8 | 2.0 |

* 米白 beige `#DDD6C6`，磚紅 red `#A63D2F`。別的顏色也行，但燈窗要用淺色，光才透得出來。Other colours work too, but the windows must be light.
* 鐵桿 8 到 14 mm 的傘都用同一種插槽。One slot fits every shaft from 8 to 14 mm.
* 只裝一層：插槽印一半，燈窗 1–8 各兩片，不用水盤支架。之後加上層時，原來那層改成 9–16 號，再印新的燈窗。
  For one layer: half the slots, windows 1 to 8, no tray brackets. When the upper layer comes later, the first one becomes 9 to 16 and gets new windows.
* 電路板用 [`pcb/order`](pcb/order) 的檔案另外訂做。Circuit boards are ordered with the files in `pcb/order`.

## 列印檔 Print files

![21 個排好版的列印檔 The 21 print plates](renders/plates.jpg)

| `print/` 裡的檔案 File | 內容 What is on it | 次數 Times |
|---|---|---:|
| `slot_module-plate-1`, `-2` | 一整格插槽，號碼 1，**先印這個** one whole slot, number 1: **start here** | 1 |
| `slot_number_2` … `_16` | 其他格的號碼燈窗，一次兩片 number windows for the other slots, two at a time | 各 1 each |
| `head-plate-1`, `-2` | 整個主機 the whole head | 1 |
| `gutter-plate-1`, `-2` | 兩個水盤支架和兩片小塞片 two tray brackets and two blanks | 1 |

第 2 到 16 格的本體、上蓋、鎖鉤、撥片和舵臂，用 `stl/` 自己排版，一次可以印好幾個。3MF 都是單色，照表換線。
For slots 2 to 16, lay out the other parts from `stl/` yourself, several at a time. Each 3MF is one colour: load the filament the table names.

`step/` 是同樣的零件，可以用 CAD 改。`step/` has the same parts for CAD.

## 強度 Strength

這些是**電腦估算，不是實測**，已經把層和層之間比較弱算進去。目標是安全係數 2 以上。
These are **computer estimates, not tests of a real part**, with the weaker bond between layers taken into account. The goal was a safety factor of 2 or more.

| 受力 Load | 零件 Part | 安全係數 Safety factor |
|---|---|---:|
| 直直拉鎖住的傘 200 N（20 公斤）Pull on a locked umbrella | 插槽本體 slot body | 2.75 |
| | 上蓋（撐著銷子上端）lid, which holds the pins | 2.32 |
| | 鎖鉤 hook | 3.59 |
| 10 公斤靠在一格上 Leaning on one slot | 本體加上蓋 body and lid | **1.91** |
| 往上抬傘 200 N Lifting an umbrella | 本體加上蓋 body and lid | **1.56** |
| 抓著握把往旁邊扳 100 N Levering the handle sideways | 本體加上蓋 body and lid | **0.93** |
| 上層水盤裝滿 5 公斤 A full 5 kg drip tray | 支架 bracket | 2.37 |
| 拉主機 200 N Pull on the head | 後殼 back | **1.83** |
| | 面板 face | 2.03 |
| 手掌壓主機 100 N Press with the heel of a hand | 刷卡處 card target | 2.22 |
| | 螢幕座 screen posts | 4.81 |
| | 壓框 clamp frame | 3.01 |

**粗體的四項沒有達到 2。The four in bold miss the goal of 2.**

* **往旁邊扳最弱。** 握把是一根槓桿：粗桿的傘，用大約 9 公斤的力往旁邊扳，上蓋可能彎掉，插槽可能裂。8 mm 的細桿會先彎。
  **Levering sideways is the weakest.** The handle is a lever: with a thick-shafted umbrella, about 9 kg sideways may buckle the lid and crack the slot. A thin 8 mm shaft bends first.
* **四顆上蓋螺絲都要鎖。** 靠和抬的數字都算進了上蓋，沒有上蓋只剩 1.64 和 1.24。
  **All four lid screws must be in.** Leaning and lifting count on the lid. Without it they drop to 1.64 and 1.24.
* 上層水盤只靠一個支架撐的時候是 1.55，所以兩個都要裝好。The tray bracket drops to 1.55 if one carries everything, so fit both.
* 一根手指用力戳刷卡處，早期版本只算出 1.49，最後的版本沒有重算。A hard poke with one finger on the card target came out at only 1.49 on an earlier version. The final one was not checked for this.
* 用手算的牆面螺絲，一支最多受力：上層 117 N、下層 148 N（有人靠 10 公斤）、立板下段 229 N（拉主機 200 N）。**只適合混凝土或實心磚牆**，並對照塞子的資料表。
  Wall screws, by hand, the most one of them carries: 117 N in the upper board, 148 N in the lower one, both with 10 kg leaning, and 229 N in the lower column piece when the head is pulled with 200 N. **Concrete or solid brick only**, and check the plug's data sheet.
* 印得不好（線材受潮、溫度太低）的零件，往上抬只撐得住大約一半的力，往旁邊扳大約三分之一。所以**每一格裝好都要用行李秤拉 20 公斤**，主機也拉一次，裂了就換。
  A badly printed part may break at about half the lifting load and a third of the levering load. So **pull every finished slot, and the head, with 20 kg** on a luggage scale, and replace any that crack.
* 長期潛變、疲勞、日曬和高溫沒有計算。Creep, fatigue, sun and heat were not calculated.
* 開放使用前，請懂機械的人看過設計和牆面的固定。Have someone qualified check the design and the wall fixing before students use it.
