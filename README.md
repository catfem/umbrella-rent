# 建傘 CKasa

**建國中學的共享雨傘。** 嗶一下學生證，拉走一把傘；用完掛回任何一站的空格，再嗶一下就還好了。傘就是普通的傘，上面什麼都不裝。

A complete umbrella-sharing system for Taipei Municipal Jianguo High School (CKGSH): stations you can print and build,
the software that runs them, a web page and a phone app. Tap a student card, pull an umbrella. Hang it back in any
free slot, tap again, and you're done. The umbrellas are ordinary ones with nothing on them: every lock and every wire is on the base.

<img src="docs/images/station.jpg" alt="傘架：兩層共 16 格，右邊一個小螢幕" width="560">

**一站兩層、16 格，大約 NT$7,200–12,800，加上 20 把傘 9,500–16,200。** 一塊木板裁成四段、印出來的插槽、一片自己設計的電路板、一個手機充電器。
可以先裝一層（4,600–7,900），之後再往上加。很多站一起做更便宜：10 站時每站 5,800–9,000。[完整清單和價格](docs/BOM.md)。

**One station has two layers with 16 slots and costs about NT$7,200–12,800, or 9,500–16,200 with 20 umbrellas.** It is one plank cut in four, printed
slots, one circuit board of our own and a phone charger. Start with a single layer for 4,600–7,900 and add the other later. More stations at once cost less.
[Every part and price](docs/BOM.md).

> 這是設計，還沒有實際做過，站點的圖都是電腦畫的。This is a design that hasn't been built yet. The pictures of the station are renders.

| | |
|---|---|
| ![主機的螢幕和嗶卡處](hardware/renders/head.jpg) | ![亮綠燈的那一格開鎖](docs/images/take.jpg) |
| 嗶學生證 Tap a student card | 拉走亮綠燈的那把 Pull the one with the green light |
| ![手機 App 和網頁](docs/images/screens.jpg) | ![後台](docs/images/office.jpg) |
| 手機也能借 Or borrow by phone | 學務處後台 Office console |

## 怎麼用 How it feels

| | |
|---|---|
| **借 Borrow** | 學生證放上去 → 選一把（不選就是免費的基本款）→ 亮燈的那格開鎖 → 拉走 |
| **沒帶卡 No card** | 手機掃螢幕上的 QR code，或輸入學號和密碼 |
| **還 Return** | 掛進任何一站的空格，聽到「喀」，再嗶學生證。先嗶再掛也行，用手機也行 |
| **忘了嗶 Forgot to tap** | 手機上按一下，或學務處對一下名字就好 |
| **提醒 Reminders** | 到期前 App 會通知，隔一個上課日 17:00 到期，假日不算 |

兩款傘 Two models:

| | 租金 Rent | 逾期每上課日 Late, per school day | 遺失 If lost |
|---|---:|---:|---:|
| **基本款 Basic** | **免費 Free**，永遠都借得到 | NT$3 | NT$120 |
| 抗風款 Storm，27 吋十六骨 | NT$5 | NT$5 | NT$250 |

系統只記**誰借了傘**，不追蹤傘在哪裡。The system knows which student has an umbrella, never where it is.

## 有什麼 What is in here

| | |
|---|---|
| [`apps/server`](apps/server) | 伺服器：借還規則、帳號、站點連線 |
| [`apps/web`](apps/web) | 即時狀態頁、學生頁面、學務處後台 |
| [`apps/station`](apps/station) | 一個站點的全部行為，在伺服器裡替每一站跑一份 |
| [`apps/mobile`](apps/mobile) | iPhone 和 Android App |
| [`firmware`](firmware) | 主機螢幕和每格插槽的程式。斷網照樣能還傘 |
| [`hardware`](hardware) | 3D 列印檔、電路板、告示、材料試算表 |
| [`apps/kiosk`](apps/kiosk) | 大螢幕版的站點，用 Raspberry Pi。貴一點，不是必要的 |

## 開始 Start here

| 我想… | |
|---|---|
| 一本看完：怎麼用、怎麼做、怎麼修 Everything in one handbook | 手冊 [PDF](docs/HANDBOOK.pdf)、[Word](docs/HANDBOOK.docx)（後半是英文 English in the second half）。裡面說的 `3mf/` 在這裡是 The `3mf/` it mentions is here as [`hardware/print`](hardware/print) |
| 向學校提案 Propose it to the school | 企劃書 [PDF](docs/PROPOSAL.zh-TW.pdf)、[Word](docs/PROPOSAL.zh-TW.docx)，（待填）的地方請補上 fill in every （待填） |
| 看要花多少錢 What it costs | [docs/BOM.md](docs/BOM.md)、[BOM.xlsx](hardware/BOM.xlsx) |
| 印出來、組起來 Print and build a station | [PRINTING.md](hardware/PRINTING.md) → [電路板 PCB](hardware/pcb/README.md) → [ASSEMBLY.md](hardware/ASSEMBLY.md) → [WIRING.md](docs/WIRING.md) |
| 架起來 Set up the server and stations | [docs/DEPLOY.md](docs/DEPLOY.md) |
| 做出 App Build and sign the apps | [docs/APP.md](docs/APP.md) |
| 每天怎麼管 Run it from the office | [docs/OFFICE.zh-TW.md](docs/OFFICE.zh-TW.md) |
| 知道為什麼這樣設計 Why it is built this way, and what could come later | [docs/TECH.md](docs/TECH.md) |

不用硬體就能試。這個示範把站點、螢幕和手機放在同一頁，可以真的嗶卡、拉傘、掛傘，全部在瀏覽器裡跑。
Try it without hardware. The demo puts the station, its screen and a phone on one page, all inside the browser
(Node 22.13 or later):

```bash
npm install
```

```bash
npm run try
```

打開 http://localhost:5175。要改程式的話，用 `npm run dev` 開真的伺服器和三個模擬站點：網頁在 5173，大螢幕版在 5174。
Then open port 5175. To work on the code, `npm run dev` starts the real server with three simulated stations: the web
page is on 5173, the big-screen version on 5174, and `curl -X POST localhost:8090/sim/tap/04A1B2C0` taps a card.

裝在真的機器上 On a real machine: `sudo ./install.sh server`。站點不用裝：貼上一行配對碼就會連上。
Stations need no install. They connect once you paste one pairing line.

## 跟學校系統的關係 How it fits the school

* **數位學生證**：只讀晶片序號，存的是轉換過的代碼。不碰悠遊卡的錢。
* **學號**：八碼，從校務系統匯出的名單直接匯入，Big5 也可以。
* **學校帳號**：`@gl.ck.tp.edu.tw` 的 Google 帳號，或臺北市校園單一身分驗證。
* **個資**：借還紀錄一年後自動刪除。說明在 `/privacy`，啟用前請學校先看過。

## 測試 Tests

```bash
npm test
```

```bash
npm run build && npm run e2e
```

第二個指令會開真的瀏覽器，跟模擬的站點一起跑完借、還、斷網、換傘。`npm run typecheck` 檢查型別。

**還沒做過的 Not tested yet:** 這套系統還沒有在真的硬體上跑過，圖片是電腦算出來的，不是照片。強度數字是電腦估算，不是實測。第一站請先放在有人看得到的地方，
照 [ASSEMBLY.md](hardware/ASSEMBLY.md) 最後的檢查做完，並請懂機械和電的人看過，再開放使用。
Nothing here has run on real hardware yet. The pictures are computer renders, and the strength figures are computer estimates. Build one station, do the
checks at the end of ASSEMBLY.md, and have someone qualified look it over before students use it.

## 授權 License

[修改版 MIT](LICENSE)：程式、韌體、硬體設計檔和製作、架設、使用、維修說明都可以自由使用、修改和販售，留下著作權聲明就好。
產品名稱、圖示、視覺設計、圖片和其他文字不開放，權利歸 Catzerone；設計由 Catzerone 和 Claude（Anthropic）共同完成。字型和函式庫照它們自己的授權，見 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

[MIT, modified](LICENSE): use, change and sell the code, firmware, hardware files and the instructions for building, setting up, running and repairing, as long as you keep the copyright notice.
The product's name, icons, visual identity, pictures and other writing are not included and stay with Catzerone. Designed by Catzerone together with Claude (Anthropic). Fonts and libraries keep their own licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
