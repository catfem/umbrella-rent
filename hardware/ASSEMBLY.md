# 組裝 Building the base

兩層、每層 8 格、一個主機。**傘上什麼都不裝**，機構全部在這個傘架上。先印零件：[PRINTING.md](PRINTING.md)。電路板：[pcb/README.md](pcb/README.md)。每條線：[WIRING.md](../docs/WIRING.md)。
Two layers of eight slots, and one head. **Nothing goes on the umbrellas**: the whole mechanism is in this base. Print first, and have the circuit boards ready.

會動的 3D 版本和逐步動畫 The same steps in moving 3D: [3D Builds](https://claude.ai/artifact/K3ZH4ym2FBMVKiUj1fA6mu)（擁有者分享後才看得到 only once its owner shares it）

<img src="../docs/images/station.jpg" alt="完成的傘架 The finished base" width="560">

## 開始之前 Before you start

* **一定要鎖在牆上。** 13 支螺絲咬進水泥或實心磚。輕隔間不行。請總務處確認牆面和裡面的管線再鑽孔。
  **It must be screwed to a wall**, 13 screws into concrete or solid brick, never plasterboard. Ask the school's
  maintenance office about the wall, and about pipes and cables in it, before you drill.
* 每一格最多承受約 **10 公斤** 的倚靠。About **10 kg** of leaning per slot, no more.
* 進傘架的只有 5 V。充電器插在水噴不到的插座。Only 5 V enters the base. The charger goes in a socket out of the wet.
* 數字是算出來的，還沒有實際做過。先做**一格**，拿真的傘試過再做其他的，並請懂的人看過。
  The figures are calculated, not measured. Make **one slot** first, try it with a real umbrella, and have someone qualified look it over.
* 想省錢可以**先裝下層**：下層木板、下段立板、主機、8 格。上層之後再加。
  To save money, **start with the lower layer**: its board, the lower column piece, the head and 8 slots. The upper layer can follow later.

<img src="renders/one-layer.jpg" alt="只裝下層、八格 Only the lower layer, eight slots" width="420">

**傘合不合？** 鐵桿 8–14 mm、握把下有 45 mm 以上裸露的鐵桿、握把下端至少 22 mm 粗。折傘不行。
**Will an umbrella fit?** Shaft 8 to 14 mm, at least 45 mm of it bare under the handle, and a handle at least 22 mm across at its lower end. No folding umbrellas.

**工具 Tools:** 電烙鐵（含熱熔螺母頭）soldering iron with an insert tip、梅花防盜起子 T10 security Torx、3 mm **球頭**長六角扳手 long 3 mm **ball-end** hex key、十字起子 Phillips screwdriver、鑽頭 5.5、6.5、8 mm 和 20 mm 平翼鑽 drill bits and a 20 mm flat bit、
槌子 hammer、水平尺 level、電表 meter、護目鏡 safety glasses、行李秤 luggage scale。

## 1. 十六格插槽 Sixteen slots

![一格的全部零件 Everything for one slot](renders/slot-parts.jpg)

![一格的順序 How a slot goes together](renders/slot-exploded.jpg)

1. **銅螺母。** 烙鐵約 240 °C，把四顆 M3 銅螺母壓進本體頂面，壓到齊平。開窗通風。
   **Inserts.** Melt four M3 inserts into the top of the body until flush, at about 240 °C, in fresh air.
2. **燈。** 兩片同號的燈窗從上面插進溝裡，左右各一。燈條剪成 2 顆一段，焊好線，貼在窗後面。
   **Lights.** Slide the two windows into their grooves from above. Both carry the slot's number. Cut the
   strip into pairs, solder the wires, and stick them behind the windows.
3. **開關。** 兩個都一樣，平放在底板上，各用兩顆小螺絲。先焊線：**撥片後面那個焊 `COM`、`NC`，鎖鉤旁邊那個焊 `COM`、`NO`**。先不要鎖緊。
   **Switches.** Two of the same kind lie on the floor, two small screws each. Solder first: **`COM` and `NC` on the one behind the lever, `COM` and `NO` on the one beside
   the hook**. Leave the screws a little loose for now.
4. **電路板。** 零件朝前，USB-C 朝上，從上面滑進溝裡。蓋子會壓住它，不用螺絲。
   **Circuit board.** Parts to the front, USB-C up, slides down into its grooves. The lid holds it, no screws.
5. **銷子、彈簧、鎖鉤、撥片。** 兩支 5 × 35 銷子插到底，抹一點矽油，各套一個彈簧，再套上鎖鉤（前面）和撥片（後面）。放手都要自己彈回去。
   **Pins, springs, hook and lever.** Push the two 5 x 35 pins to the bottom, add a drop of silicone grease and a spring to each, then the hook in front and the lever
   behind. Both must snap back by themselves.
6. **調開關。** 沒有傘時撥片要壓到開關，鎖鉤關好時也要壓到。前後移一下，兩個都聽到「喀」再鎖緊。
   **Set the switches.** The lever must press its switch while the slot is empty, and the hook must press the other one when it is shut. Move each until you hear
   it click, then tighten it.
7. **先放 M5 螺絲，再裝伺服馬達。** 兩顆 M5 × 20 現在就放進後牆的孔，用膠帶貼住：右邊那顆要斜著放，馬達裝上後就很難放了。馬達用兩顆小螺絲鎖上，它的線從前面柱子底下的小洞往左拉。
   **First the M5 screws, then the servo.** Put both M5 x 20 screws into the holes in the back wall now and hold them with tape. The right one goes in at a slant, and the servo
   blocks its way later. Two small screws hold the servo. Its lead goes left through the small tunnel under the front post.
8. **舵臂要對正。** 馬達的舵臂每 17° 左右才卡一格，插槽要準到幾度，所以每一格都要調一次。先載入程式（[DEPLOY.md](../docs/DEPLOY.md) 第 4 節），USB 線插著，打開 `pio device monitor`：
   1. 按 `s`。馬達的舵臂剪成 10 mm，壓進紅色小臂，套上馬達，讓小臂**盡量指向正前方**，鎖上中間的小螺絲。
   2. 按 `+` 或 `-`，一次 1°，調到小臂和側牆平行。它會自己記住。
   3. 按 `b`，把 M3 × 12 頂絲鎖進小臂前端，剛好落進鎖鉤上面的叉口。
   4. 按 `f`：鎖鉤用手指推得開。按 `b`：推不開。按 `o`：鎖鉤全開，小臂不碰牆。

   **Set the arm straight.** A servo's horn only fits on every 17° or so, and the slot needs it within a few, so set every slot once. Load its program first (section 4 of DEPLOY.md), leave the USB
   cable in and open `pio device monitor`:
   1. Press `s`. Cut the horn to 10 mm, press it into the red arm and put it on the servo so that the arm points **as straight to the front as it can**. Fasten the small screw in its middle.
   2. Press `+` or `-`, one degree each, until the arm is in line with the side wall. The board remembers it.
   3. Press `b` and turn the M3 x 12 set screw into the end of the arm. It comes down into the fork on top of the hook.
   4. Press `f`: a finger can push the hook open. Press `b`: it can't. Press `o`: the hook is fully open and the arm touches no wall.
9. **插線**，照 [WIRING.md](../docs/WIRING.md)，再拿一把傘在桌上試：推進去會「喀」、拉不出來、鎖住後用尺撥不開鎖鉤，開關 20 次都順。
   **Plug it in**, then try it with an umbrella on the desk: it clicks in, can't be pulled out, a ruler can't lever the hook open once it is locked, and it opens and shuts 20 times.

![裝好、還沒蓋蓋子 Ready for its lid](renders/slot-open.jpg)

## 2. 主機 The head

![主機的順序 How the head goes together](renders/head-exploded.jpg)

1. 四顆 M3 銅螺母壓進後殼：兩側各一、底部兩顆。Melt four M3 inserts into the back: one at each side, two at the bottom.
2. 紅色面板朝下放。依序放入燈窗、讀卡板（平的朝下）、螢幕（玻璃朝下），再放壓框，腳上貼 0.5 mm 泡棉膠。燈條貼在壓框的燈槽上。
   Lay the red face on its front. In go the light window, the reader with its flat side down, the screen glass down, then the clamp frame, with 0.5 mm foam tape on its feet and the light bar stuck to it.
3. 四顆 M3 × 10 鎖住壓框。**螢幕不動就停**，再緊玻璃會裂。
   Four M3 x 10 screws hold the frame. **Stop as soon as the screen no longer moves**: tighter cracks the glass.
4. 電路板滑進後殼，USB-C 朝下，用一顆 M3 × 6 固定。蜂鳴器壓進底部的圓座。
   Slide the circuit board into the back, USB-C down, and hold it with one M3 x 6. Press the buzzer into its ring at the bottom.
5. 螢幕、讀卡、燈的線先不要插，等後殼上牆。Leave the screen, reader and light unplugged until the back is on the wall.

## 3. 木板 The boards

![木板正面的孔 Holes, seen from the front](renders/plank.jpg)

1. 一塊 244 × 14 × 1.8 公分的板子鋸成 **64、64、65、36.5 公分**。木材行可以代鋸。
   Cut one 244 x 14 x 1.8 cm plank into **64, 64, 65 and 36.5 cm**. The timber shop will do it.
2. 照圖鑽孔：上下兩層一模一樣。插槽的孔用一個印好的本體當樣板最準。
   Drill as drawn. Both layers are the same. A printed slot body makes the best template for its two holes.
3. 背面的 6.5 mm 孔先用 20 mm 鑽頭淺淺挖 1.5 mm，再敲進四爪螺帽（每層 16 顆、主機 4 顆，螺紋段 8 mm 以上），敲到齊平。木板才貼得住牆。
   On the back, sink a 20 mm seat 1.5 mm deep around each 6.5 mm hole, then hammer in the tee nuts, 16 in each layer and 4 for the head, with a barrel of 8 mm or longer, until flush, so that the boards lie flat on the wall.
4. 兩面和切口塗護木漆，晾乾。Oil or varnish both sides and the cut ends, and let them dry.
5. 兩個人扶著量水平，標孔。8 mm 鑽頭鑽牆、放壁虎，鎖 5 × 60。**先下層，再立板，最後上層：**
   Two people: hold each board level and mark its holes. Drill 8 mm, push in the plugs, and drive the 5 x 60 screws. **Lower layer first, then the column, then the upper layer:**

| 木板 Board | 下緣離地 Lower edge above the floor | 螺絲 Screws |
|---|---:|---:|
| 下層 Lower layer, 64 cm | **85 cm** | 4 |
| 立板下段，接在下層右邊 Lower column piece, right of it, 36.5 cm | 85 cm | 3 |
| 立板上段 Upper column piece, 65 cm | 123 cm | 2 |
| 上層 Upper layer, 64 cm | **174 cm** | 4 |

立板兩段中間留 1.5 公分的縫，主機的上緣要勾進去。Leave the 1.5 cm gap between the two column pieces: the top of the head hooks into it.

<img src="renders/front-side.jpg" alt="正面和右側面的尺寸，公分 Front and right side, in centimetres" width="560">

## 4. 合起來 Putting it together

![整個傘架的順序 How the whole base goes together](renders/whole.jpg)

1. 主機後殼鎖在立板下段，四顆 M5 × 20。Screw the head's back to the lower column piece with four M5 x 20.
2. 插槽由左到右：**上層 1–8，下層 9–16**。把裡面的兩顆 M5 用球頭扳手從上面斜斜地鎖緊。右邊那顆位置很小，轉不到就先拆下伺服馬達（兩顆小螺絲）。
   Slots from left to right, **1–8 in the upper layer and 9–16 in the lower one**. Tighten the two M5 screws inside from above with the ball-end key, at a slant. The right one is only just in
   reach: if the key slips, take the servo out first (two small screws).
3. 立板左邊貼線槽，往上到 8 號、往下到 16 號。主機的兩條 1 公尺線從左邊的開口出來，一條往上、一條往下，多的線折好收在線槽裡。
   Stick the cable duct along the column's left edge, up to slot 8 and down to slot 16. The head's two 1 m leads leave through the opening on its left, one up and one down. Fold the spare length into the duct.
4. 每一格用一條 20 公分的 XH 線接到左邊那一格：8 → 7 → … → 1，16 → 15 → … → 9。1 號和 9 號左邊的洞塞上小塞片。
   One 20 cm XH lead from each slot to the next one on its left. Close the open hole on the left of slots 1 and 9 with a printed blank.
5. USB-C 線從主機下面插進來，用束帶綁在柱子上，再留一個往下垂的彎，水才不會順著流進去。
   The USB-C cable comes up into the head. Tie it to the post, and leave a loop hanging down so that water drips off.
6. 插上螢幕、讀卡板和燈的線，把紅色面板從上面掛到後殼上，用四顆 M3 × 10 防盜螺絲鎖上：兩側各一、底部兩顆。
   Plug in the screen, reader and light. Hang the red face over the top of the back and close it with four M3 x 10 security screws, one at each side and two underneath.
7. 照 [WIRING.md](../docs/WIRING.md) 最後的檢查做一次，再通電，照 [DEPLOY.md](../docs/DEPLOY.md) 編號。
   Do the checks at the end of WIRING.md, switch on, and number the slots as in DEPLOY.md.
8. 蓋上蓋子，每格四顆 M3 × 10。**一顆都不能少**：蓋子撐著兩支銷子的上端，也幫本體分擔力量。
   Lids on, four M3 x 10 each. **Every one of them**: the lid holds the tops of the pins and carries part of the load.
9. **接水盤。** 兩個支架放在下層木板的上緣，中心離左端 16 和 48 公分，各用兩顆 4 × 16 木螺絲。長水盤放上去，端起來就能倒水。地上再放兩個水盤。
   **Drip trays.** Two brackets stand on the top edge of the lower board, 16 and 48 cm from its left end, two 4 x 16 wood screws each. The long tray sits on them and lifts out to be emptied. Two more trays go on the floor.
10. 貼告示（[sign.pdf](sign/sign.pdf)，A3，剪成四張）：每一層左邊「借傘」、右邊「還傘」，剛好蓋住牆面螺絲。
    Stick up the signs (one A3 page, four pieces): borrow on the left and return on the right of each layer. They hide the wall screws.

![主機 The head](renders/head.jpg)

## 5. 掛傘 The umbrellas

普通的直傘，掛進空格，聽到「喀」就好。什麼都不用貼、不用登記。27 吋的長傘只掛下層。
Hang plain umbrellas in free slots until they click. Nothing goes on them. 27 in umbrellas go in the lower layer only.

## 6. 開放之前 Before anyone uses it

- [ ] 每一格掛進去都會「喀」，拔掉電源也一樣。Every slot clicks and holds, with the power off too.
- [ ] 每一種傘都試過：鎖得住、放得開、抬不出來。Every kind of umbrella: it locks, lets go, and can't be lifted out.
- [ ] **每一格用行李秤直直拉 20 公斤。** 裂了、鬆了就換掉。**Pull every slot straight out with 20 kg** on a luggage scale. Replace whatever cracks or shifts.
- [ ] **每一格再往上抬 10 公斤。** 不要用更大的力，也不要拿握把當槓桿往旁邊扳：這兩個方向比較弱（[PRINTING.md](PRINTING.md)）。**Then lift every slot's umbrella with 10 kg.** No harder, and don't lever the handle sideways: those two directions are weaker.
- [ ] 主機也往外拉 20 公斤一次。Pull the head outwards once with 20 kg too.
- [ ] 鎖住的時候，用尺或原子筆撥不開鎖鉤。A ruler or a pen can't open a locked hook.
- [ ] 每一格借、還各兩次，後台的紀錄都對。Borrow and return twice in every slot, and check the record in the office console.
- [ ] 一手用力按螢幕，沒有東西會動。Press the screen hard with one hand. Nothing moves.
- [ ] **先拔電源**，蓋子上倒一杯水，打開看，電路那側要是乾的。**Unplug it**, pour a cup of water over the lids, then open them. The electronics side must be dry.
- [ ] 上層的水盤裝滿一次，支架不會彎。Fill the upper tray once. Its brackets must not bend.
- [ ] 蓋子和主機的螺絲都在。Every screw is in: lids and head.

## 換一格 Swapping a slot

拔掉充電器，打開蓋子，拔兩個插頭，鬆兩顆 M5（右邊那顆轉不到就先拆伺服馬達）。裝上新的，插回去，通電，在後台的站點頁按「換了新板子」，再按一下喉部後面的撥片。沒有線要剪。
Unplug the charger, take the lid off, pull the two plugs and undo two M5 screws (if the right one is out of reach, take the servo out first). Fit the new one, plug it in, switch on, press "New board" on the station's
page in the console, then press the lever at the back of its throat. Nothing is cut.
