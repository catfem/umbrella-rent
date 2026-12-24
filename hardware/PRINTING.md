# 列印 Printing

一站 = 8 格插槽、一個主機、12 個傘扣。**只要兩種顏色、三捲 1 kg 的 PETG**：米白兩捲、磚紅一捲。 全部不用支撐。
One station: 8 slots, the head and 12 collars. **Two colours, three 1 kg spools of PETG**: two beige, one red. No supports anywhere.

![全部的列印零件 Every printed part](renders/printed.jpg)

| | 重量 Weight | 時間 Time |
|---|---:|---:|
| 一格插槽 One slot | 182 g | 14 h |
| 主機 The head | 225 g | 16 h |
| 一個傘扣 One collar | 31 g | 2.8 h |
| **整站 Whole station** | **2.1 kg**：米白 1,429 g、磚紅 663 g | **163 h** |

時間是一般印表機 40–80 mm/s 的估計。Bambu、Prusa MK4 這類快的大約一半。四台一起印，一站約 41 小時。
Times are for an ordinary printer at 40 to 80 mm/s. A fast one needs about half. Four printers together take about 41 hours.

**先印一格插槽和一個傘扣**（約 17 小時），確認推得進去、會「喀」、拉不出來，再印其他的。
**Print one slot and one collar first**, about 17 hours. Check that the collar slides in, clicks and holds, then print the rest.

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
| `slot_body`<br><sub>插槽本體 Slot body</sub> | 8 | 米白 beige | 4 | 20% | 底面 floor | 125.7 | 9.7 |
| `slot_lid`<br><sub>上蓋 Lid</sub> | 8 | 磚紅 red | 4 | 40% | 頂面 top face | 37.5 | 2.7 |
| `pawl`<br><sub>鎖鉤 Hook</sub> | 8 | 磚紅 red | 6 | 100% | 頂面 top face | 16.2 | 1.0 |
| `servo_arm`<br><sub>舵臂 Servo arm</sub> | 8 | 磚紅 red | 4 | 100% | 平面 flat side | 0.9 | 0.1 |
| `window_icon`<br><sub>燈窗，雨傘圖案 Light window, umbrella</sub> | 8 | 米白 beige | 2 | 100% | 正面朝上 front up | 0.9 | 0.1 |
| `window_1` … `window_8`<br><sub>燈窗，號碼 1–8 各一 Light window, one of each number</sub> | 8 | 米白 beige | 2 | 100% | 正面朝上 front up | 0.9 | 0.1 |
| `head_back`<br><sub>主機後殼 Head, back</sub> | 1 | 米白 beige | 4 | 100% | 背面 back | 105.3 | 7.7 |
| `head_face`<br><sub>主機面板 Head, face</sub> | 1 | 磚紅 red | 4 | 40% | 斜面 sloped front | 101.8 | 7.3 |
| `head_clamp`<br><sub>主機壓框 Head, clamp frame</sub> | 1 | 米白 beige | 4 | 100% | 平面 flat side | 15.3 | 1.3 |
| `head_window`<br><sub>主機燈窗 Head, light window</sub> | 1 | 米白 beige | 2 | 100% | 正面 front | 2.4 | 0.2 |
| `collar_half_shaft10`<br><sub>傘扣半邊，基本款 8 把 Collar half, 8 basic umbrellas</sub> | 16 | 米白 beige | 6 | 60% | 剖面 split face | 15.5 | 1.4 |
| `collar_half_shaft10`<br><sub>傘扣半邊，抗風款和定位款 Collar half, 2 storm and 2 finder</sub> | 8 | 磚紅 red | 6 | 60% | 剖面 split face | 15.5 | 1.4 |
| `pod_tray`<br><sub>電池盒底座，定位款 Pod tray, finder</sub> | 2 | 米白 beige | 4 | 50% | 背面 back | 13.5 | 1.3 |
| `pod_cap`<br><sub>電池盒蓋，定位款 Pod cap, finder</sub> | 2 | 米白 beige | 4 | 50% | 正面 front | 5.6 | 0.5 |

* 米白 beige `#DDD6C6`，磚紅 red `#A63D2F`。別的顏色也行，但燈窗要用淺色，光才透得出來。Other colours work too, but the windows must be light.
* 中棒 8、12、14 mm 的傘，改印 `collar_half_shaft8`、`12`、`14`。電池盒只有 10 mm 的。For other shafts print that size. The pod comes for 10 mm only.
* 電路板用 [`pcb/order`](pcb/order) 的檔案另外訂做。Circuit boards are ordered with the files in `pcb/order`.

## 列印檔 Print files

| `print/` 裡的檔案 File | 內容 What is on it | 次數 Times |
|---|---|---:|
| `slot_module-plate-1`, `-2` | 一格插槽（號碼 1）和一個傘扣，**先印這個** one slot with number 1, and one collar: **start here** | 1 |
| `slot_number_2` … `_8` | 其他格的號碼燈窗 number windows for the other slots | 各 1 each |
| `head-plate-1`, `-2` | 整個主機 the whole head | 1 |
| `collar_half_beige`, `_red` | 半個傘扣 one collar half<br><sub>另外兩個米白的在 slot_module 裡 two more beige ones are on slot_module</sub> | 14, 8 |
| `tracker_pod` | 電池盒 pod for one finder | 2 |

第 2 到 8 格的本體、上蓋、鎖鉤和雨傘燈窗，用 `stl/` 自己排版，一次可以印好幾個。3MF 都是單色，照表換線。
For slots 2 to 8, lay out the other parts from `stl/` yourself, several at a time. Each 3MF is one colour: load the filament the table names.

`step/` 是同樣的零件，可以用 CAD 改。`step/` has the same parts for CAD.

## 強度 Strength

這些是**電腦估算，不是實測**，已經把層和層之間比較弱算進去。目標是安全係數 2 以上。
These are **computer estimates, not tests of a real part**, with the weaker bond between layers taken into account. The goal was a safety factor of 2 or more.

| 受力 Load | 零件 Part | 安全係數 Safety factor |
|---|---|---:|
| 直直拉鎖住的傘 200 N（20 公斤）Pull on a locked umbrella | 插槽本體 slot body | 2.28 |
| | 上蓋（撐著銷子上端）lid, which holds the pin | 2.94 |
| | 鎖鉤 hook | 7.31 |
| | 傘扣 collar | 4.54 |
| 往上抬傘 200 N Lift on an umbrella | 上蓋 lid | 2.04 |
| 10 公斤靠在一格上 Leaning on one slot | 插槽本體 slot body | 2.13 |
| 拉主機 200 N Pull on the head | 後殼 back | 2.08 |
| | 面板 face | 2.03 |
| 手掌壓主機 100 N Press with the heel of a hand | 刷卡處 card target | 2.22 |
| | 螢幕座 screen posts | 4.81 |
| | 壓框 clamp frame | 3.01 |

* 一根手指用力戳刷卡處，早期版本只算出 1.49，最後的版本沒有重算。A hard poke with one finger on the card target came out at only 1.49 on an earlier version. The final one was not checked for this.
* 用手算的：一格被拉 200 N 時，牆面螺絲約受 294 N，大多在最近的那一支。By hand: a 200 N pull on a slot puts about 294 N on the wall screws, mostly on the nearest one.

* 印得不好（線材受潮、溫度太低）的零件，十一項裡有七項可能撐不到上面的力。所以**每一格裝好都要用行李秤拉 20 公斤**，主機也拉一次，裂了就換。
  A badly printed part may fail below these loads in seven of the eleven tests. So **pull every finished slot, and the head, with 20 kg** on a luggage scale, and replace any that crack.
* 長期潛變、疲勞、日曬和高溫沒有計算。Creep, fatigue, sun and heat were not calculated.
* 開放使用前，請懂機械的人看過設計和牆面的固定。Have someone qualified check the design and the wall fixing before students use it.
