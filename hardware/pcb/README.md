# 電路板 Circuit board

一片板子，每一格插槽和主機都用同一種。40.4 × 31 mm，雙面。
One design, used by every slot and by the head. 40.4 × 31 mm, two layers.

![兩面 Both sides](../renders/board.jpg)

| 檔案 File | 用途 What it is for |
|---|---|
| [`order/ckasa-node-gerbers.zip`](order/ckasa-node-gerbers.zip) | 給電路板廠的製作檔。上傳這個就能訂空板。Upload this to order bare boards |
| `order/bom-slot.csv`, `order/cpl-slot.csv` | 請工廠代焊「插槽」板時再加這兩個。Add these to have the factory solder the slot version |
| `order/bom-head.csv`, `order/cpl-head.csv` | 「主機」板：多了 USB-C 電源和螢幕接頭。The head version, with USB-C power and the screen plug |
| `ckasa-node.kicad_pcb` | 用 KiCad 打開看。Open it in KiCad |
| `make_board.py` | 畫出這片板子的程式。要改就改裡面的表格，再跑一次。Draws the board. Change its tables and run it again |

## 訂購 Ordering

普通的板子就好：1.6 mm 厚、2 層、HASL 無鉛、任何顏色。最小線寬 0.2 mm、最小孔 0.3 mm。
Any ordinary service will do: 1.6 mm, 2 layers, lead-free HASL, any colour. Thinnest track 0.2 mm, smallest hole 0.3 mm.

- **一站（兩層 17 片，一層 9 片）**：訂 20 片或 10 片空板，自己焊。最小的零件是 0805，SOT-23 三隻腳，烙鐵焊得到。
  **One station (17 boards for two layers, 9 for one):** order 20 or 10 bare ones and solder them yourself. The smallest parts are 0805 and SOT-23, fine for an ordinary iron.
- **十站以上**：請工廠焊好表面零件和 XH 插座，回來只要插排針和兩個模組。
  **Ten stations or more:** let the factory fit the small parts and the XH sockets. What is left is pin headers and two modules.
- 付款前看工廠的擺放預覽：二極體 D1、電容 C1、IC 的方向要和板上的印字一致。
  Look at the factory's placement preview before paying: D1, C1 and the ICs must match the printing on the board.

## 有哪些零件 What is on it

| 代號 Ref | 零件 Part | 做什麼 Why |
|---|---|---|
| U1 | ESP32-C3 SuperMini | 大腦 The brain |
| J3 | RC522 (8 pins) | 主機讀學生證用，插槽空著 Reads student cards in the head. Empty in a slot |
| U2, Q1 | SP3485, 2N7002 | 匯流排，自動切換收發 The bus. Q1 switches between listening and talking by itself |
| F1 | 1.1 A 自復保險絲 resettable fuse | 一格短路，其他格照常 One slot can short out without stopping the rest |
| C1 | 470 µF | 舵機起動時撐住電壓 Holds the voltage up when a servo starts |
| D1 | M7 | 燈的電壓降到 4.3 V，才聽得懂 3.3 V 的訊號 Drops the LEDs to 4.3 V, so they understand a 3.3 V signal |
| J9, U3, Q2 … | 只有主機板 head only | 電源入口，和螢幕說話 Power in, and the line to the screen |

線路檢查（KiCad DRC）0 錯誤。**還沒有做出實體測試**：先訂一批 10 片，裝好一格試過，再訂更多。
KiCad's rule check finds no faults. **No board has been made and tested yet**: order ten, build one slot, then order more.
