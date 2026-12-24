# 組裝 Building a station

8 格插槽、一個主機、一塊木板。先印零件：[PRINTING.md](PRINTING.md)。電路板：[pcb/README.md](pcb/README.md)。每條線：[WIRING.md](../docs/WIRING.md)。
Eight slots, one head, one wooden board. Print first, and have the circuit boards ready.

會動的 3D 版本和逐步動畫 The same steps in moving 3D: [3D Builds](https://claude.ai/artifact/K3ZH4ym2FBMVKiUj1fA6mu)（擁有者分享後才看得到 only once its owner shares it）

![完成的站點 The finished station](../docs/images/station.jpg)

## 開始之前 Before you start

* **一定要鎖在牆上。** 四支螺絲咬進水泥或實心磚。輕隔間不行。請總務處確認牆面和裡面的管線再鑽孔。
  **It must be screwed to a wall**, four screws into concrete or solid brick, never plasterboard. Ask the school's
  maintenance office about the wall, and about pipes and cables in it, before you drill.
* 每一格最多承受約 **10 公斤** 的倚靠。About **10 kg** of leaning per slot, no more.
* 進站的只有 5 V。充電器插在水噴不到的插座。Only 5 V enters the station. The charger goes in a socket out of the wet.
* 定位款裡有**鈕扣電池**，吞下去很危險。兩顆防盜螺絲都要鎖，每學期檢查。
  The finder's pod holds a **coin cell**, dangerous if swallowed. Both security screws go in. Check them every term.
* 數字是算出來的，還沒有實際做過。先做**一格和一個傘扣**，試過再做其他的，並請懂的人看過。
  The figures are calculated, not measured. Make **one slot and one collar** first, and have someone qualified look it over.

**工具 Tools:** 電烙鐵（含熱熔螺母頭）soldering iron with an insert tip、梅花防盜起子 T8 和 T10 security Torx、3 mm 短柄 L 型六角扳手 short 3 mm hex key、鑽頭 5.5、6.5、8 mm 和 20 mm 平翼鑽 drill bits and a 20 mm flat bit、
槌子 hammer、水平尺 level、電表 meter、護目鏡 safety glasses。

## 1. 八格插槽 Eight slots

![一格的全部零件 Everything for one slot](renders/slot-parts.jpg)

![一格的順序 How a slot goes together](renders/slot-exploded.jpg)

1. **銅螺母。** 烙鐵約 240 °C，把六顆 M3 銅螺母壓進本體頂面，壓到齊平。開窗通風。
   **Inserts.** Melt six M3 inserts into the top of the body until flush, at about 240 °C, in fresh air.
2. **燈。** 兩片燈窗點一點透明矽利康黏好：左邊有雨傘圖案，右邊是號碼。燈條剪成 2 顆一段，焊好線，貼在窗後面。
   **Lights.** Fix the two windows with a thin bead of clear silicone, umbrella sign on the left, number on the right. Cut the
   strip into pairs, solder the wires, and stick them behind the windows.
3. **開關。** 滾輪的在喉部最裡面，直柄的在鎖鉤下面。先焊線，再各用兩顆小螺絲鎖上，不要鎖太緊。
   **Switches.** Roller at the back of the throat, plain lever under the hook. Solder first, then two small screws each, just snug.
4. **電路板。** 零件朝前，USB-C 朝上，從上面滑進溝裡。蓋子會壓住它，不用螺絲。
   **Circuit board.** Parts to the front, USB-C up, slides down into its grooves. The lid holds it, no screws.
5. **讀卡板。** 平的那面朝喉部，從上面滑進喉部後面。
   **Reader.** Flat face towards the throat, slides in from above behind it.
6. **銷子、彈簧、鎖鉤。** 5 × 40 的銷子插到底，抹一點矽油，套上彈簧，再套鎖鉤。放手要自己彈回去。
   **Pin, spring, hook.** Push the 5 x 40 pin to the bottom, add a drop of silicone grease, then the spring, then the hook. It must snap shut by itself.
7. **伺服馬達。** 兩顆小螺絲鎖上，先通電讓它停在關的位置。舵臂剪成 10 mm，壓進紅色的小臂，再鎖進 M3 × 12 頂絲，留 1 mm 在上面。
   **Servo.** Two small screws. Power it once so it rests at "closed". Cut its horn to 10 mm, press it into the red arm, and turn the M3 x 12 set screw in until 1 mm stands above.
8. **插線**，照 [WIRING.md](../docs/WIRING.md)，再在桌上試：讀得到傘扣、兩個開關都有反應、鎖鉤開關 20 次都順。
   **Plug it in**, then try it on the desk: it reads a collar, both switches answer, the hook opens and shuts 20 times.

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

## 3. 木板 The board

![木板正面的孔 Holes, seen from the front](renders/plank.jpg)

1. 照圖鑽孔。插槽的孔用一個印好的本體當樣板最準。Drill as drawn. A printed slot body makes the best template.
2. 背面的 6.5 mm 孔先用 20 mm 鑽頭淺淺挖 1.5 mm，再敲進 36 顆四爪螺帽，敲到齊平。木板才貼得住牆。
   On the back, sink a 20 mm seat 1.5 mm deep around each 6.5 mm hole, then hammer in 36 tee nuts until flush, so that the board lies flat on the wall.
3. 兩面和切口塗護木漆，晾乾。Oil or varnish both sides and the cut ends, and let it dry.
4. 兩個人扶著量水平，標四個孔。8 mm 鑽頭鑽牆、放壁虎，鎖四支 5 × 60。**板子下緣離地約 99 公分。**
   Two people: hold it level and mark the four holes. Drill 8 mm, push in the plugs, and drive the four 5 x 60 screws. **Its lower edge sits about 99 cm above the floor.**

## 4. 合起來 Putting it together

1. 主機後殼鎖在正中間，四顆 M5 × 20。Screw the head's back to the middle with four M5 x 20.
2. 插槽由左到右 1–4、5–8。**先抽出讀卡板**，它擋住左邊一顆螺絲。一格四顆 M5 × 20，從裡面往後鎖，再把讀卡板放回去。
   Slots 1–4 on the left, 5–8 on the right. **Take the reader out first**: it covers a screw on the left. Four M5 x 20 each, from inside, then the reader goes back in.
3. 每一格用一條 XH 線接到隔壁：主機 → 4 → 3 → 2 → 1，主機 → 5 → 6 → 7 → 8。
   One XH lead from each slot to its neighbour, starting at the head and going both ways.
4. USB-C 線從主機下面插進來，用束帶綁在柱子上，再留一個往下垂的彎，水才不會順著流進去。
   The USB-C cable comes up into the head. Tie it to the post, and leave a loop hanging down so that water drips off.
5. 插上螢幕、讀卡板和燈的線，把紅色面板從上面掛到後殼上，用四顆 M3 × 10 防盜螺絲鎖上：兩側各一、底部兩顆。
   Plug in the screen, reader and light. Hang the red face over the top of the back and close it with four M3 x 10 security screws, one at each side and two underneath.
6. 照 [WIRING.md](../docs/WIRING.md) 最後的檢查做一次，再通電，照 [DEPLOY.md](../docs/DEPLOY.md) 編號。
   Do the checks at the end of WIRING.md, switch on, and number the slots as in DEPLOY.md.
7. 蓋上蓋子，每格六顆 M3 × 10。**一顆都不能少**：蓋子也撐著銷子的上端。
   Lids on, six M3 x 10 each. **Every one of them**: the lid also holds the top of the pin.
8. 貼告示（[sign.pdf](sign/sign.pdf)，A3，剪成兩條），下緣離蓋子約 4 mm，剛好蓋住牆面螺絲。地上放兩個水盤。
   Stick up the sign (one A3 page, two strips), about 4 mm above the lids so that it hides the wall screws. Put the two trays on the floor.

![主機和告示 The head and the sign](renders/head.jpg)

## 5. 傘扣，每把傘一個 A collar on every umbrella

![傘扣 Collar](renders/collar.jpg)

1. 握把下的中棒擦乾淨，矽膠片繞一圈。Clean the shaft under the handle and wrap one turn of silicone round it.
2. 四面各塞一張 NTAG213 貼紙，太大就沿線圈外緣剪到 25 mm。**先用手機全部讀一次再合起來。**
   One NTAG213 sticker behind each of the four faces, trimmed to 25 mm if needed: cut the clear edge, not the coil. **Read all four with a phone before you close it.**
3. 放四顆螺帽，鎖四顆 M3 × 25，兩邊輪流鎖，鎖到用手轉不動。中間留一點縫是對的。
   Four nuts, four M3 x 25, tightened in turn until the collar can't be twisted by hand. A small gap between the halves is right.
4. **定位款**再加電池盒：兩顆 M2.5 × 14 一定要鎖。The **finder** also gets its pod, with both M2.5 x 14 screws.

![定位款的傘扣和電池盒 Finder collar with its pod](renders/collar-finder.jpg)

中棒 8、12、14 mm 的傘，印對應的 `collar_half_shaft…`。For shafts of 8, 12 or 14 mm, print that size.

## 6. 開放之前 Before anyone uses it

- [ ] 每一格推進去都會「喀」，拔掉電源也一樣。Every slot clicks and holds, with the power off too.
- [ ] **每一格用行李秤直直拉 20 公斤。** 裂了、鬆了就換掉。**Pull every slot straight out with 20 kg** on a luggage scale. Replace whatever cracks or shifts.
- [ ] 主機也往外拉 20 公斤一次。Pull the head outwards once with 20 kg too.
- [ ] 每一格借、還各兩次。Borrow and return twice in every slot.
- [ ] 傘扣轉四個方向都讀得到。A collar reads in all four rotations.
- [ ] 一手用力按螢幕，沒有東西會動。Press the screen hard with one hand. Nothing moves.
- [ ] **先拔電源**，蓋子上倒一杯水，打開看，電路那側要是乾的。**Unplug it**, pour a cup of water over the lids, then open them. The electronics side must be dry.
- [ ] 蓋子、傘扣、電池盒、主機的螺絲都在。Every screw is in: lids, collars, pods, head.

## 換一格 Swapping a slot

拔掉充電器，打開蓋子，拔兩個插頭，抽出讀卡板，鬆四顆 M5。裝上新的，插回去，通電，在後台的站點頁按「換了新板子」，再按一下喉部最裡面的開關。
沒有線要剪。
Unplug the charger, take the lid off, pull the two plugs, slide the reader out and undo four M5 screws. Fit the new one, plug it in, switch on, press
"New board" on the station's page in the console, then press the switch at the back of its throat. Nothing is cut.
