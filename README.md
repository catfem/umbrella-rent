# 建傘 CKasa

**建國中學的共享雨傘。** 嗶一下學生證，拉走一把傘；用完推進任何一站的空格，聽到「喀」就還好了。

A complete umbrella-sharing system for Taipei Municipal Jianguo High School (CKGSH): stations you can print and build,
the software that runs them, a web page and a phone app. Tap a student card, pull an umbrella. Push it back into any
free slot and you're done.

![資訊站、手機 App](docs/images/screens.jpg)

![3D 列印的站點，和打開蓋子的插槽](docs/images/station.jpg)

| | |
|---|---|
| ![即時狀態頁](docs/images/status.jpg) | ![後台](docs/images/office.jpg) |
| 每一站現在有幾把傘 Live status | 學務處後台 Office console |

## 怎麼用 How it feels

| | |
|---|---|
| **借 Borrow** | 學生證放上去 → 選一把（不選就是免費的基本款）→ 亮燈的那格開鎖 → 拉走 |
| **沒帶卡 No card** | 手機掃螢幕上的 QR code，或輸入學號和密碼 |
| **還 Return** | 推進任何一站的空格。不用卡、不用手機、停電也能還 |
| **提醒 Reminders** | 到期前 App 會通知，隔一個上課日 17:00 到期，假日不算 |

三款傘 Three models, one collar, any slot:

| | 租金 Rent | 逾期每上課日 Late, per school day | 遺失 If lost |
|---|---:|---:|---:|
| **基本款 Basic** | **免費 Free**，永遠都借得到 | NT$5 | NT$200 |
| 抗風款 Storm，雙層傘面 | NT$10 | NT$10 | NT$450 |
| 定位款 Finder，忘在哪裡找得到 | NT$20 | NT$10 | NT$750 |

## 有什麼 What is in here

| | |
|---|---|
| [`apps/server`](apps/server) | 伺服器：借還規則、帳號、站點連線 |
| [`apps/web`](apps/web) | 即時狀態頁、學生頁面、學務處後台 |
| [`apps/kiosk`](apps/kiosk), [`apps/station`](apps/station) | 站點的螢幕，和樹莓派上控制插槽的程式。斷網照常運作 |
| [`apps/mobile`](apps/mobile) | iPhone 和 Android App |
| [`firmware`](firmware/slot-node) | 每個插槽裡的小電腦 |
| [`hardware`](hardware) | 3D 列印檔、STEP、規格、材料試算表 |

## 開始 Start here

| 我想… | |
|---|---|
| 看要花多少錢 What it costs | [docs/BOM.md](docs/BOM.md)、[BOM.xlsx](hardware/BOM.xlsx) |
| 印出來、組起來 Print and build a station | [PRINTING.md](hardware/PRINTING.md) → [ASSEMBLY.md](hardware/ASSEMBLY.md) → [WIRING.md](docs/WIRING.md) |
| 架起來 Set up the server and stations | [docs/DEPLOY.md](docs/DEPLOY.md) |
| 做出 App Build and sign the apps | [docs/APP.md](docs/APP.md) |
| 每天怎麼管 Run it from the office | [docs/OFFICE.zh-TW.md](docs/OFFICE.zh-TW.md) |
| 知道為什麼用 NFC Why NFC, and what else we considered | [docs/TECH.md](docs/TECH.md) |

不用硬體就能試。這個示範把站點、螢幕和手機放在同一頁，可以真的嗶卡、拉傘、還傘，全部在瀏覽器裡跑。
Try it without hardware. The demo puts the station, its screen and a phone on one page, all inside the browser
(Node 22.13 or later):

```bash
npm install
```

```bash
npm run try
```

打開 http://localhost:5175。要改程式的話，用 `npm run dev` 開真的伺服器和三個模擬站點：網頁在 5173，站點螢幕在 5174。
Then open port 5175. To work on the code, `npm run dev` starts the real server with three simulated stations: the web
page is on 5173, a station's screen on 5174, and `curl -X POST localhost:8090/sim/tap/04A1B2C0` taps a card.

裝在真的機器上 On a real machine: `sudo ./install.sh server`、`sudo ./install.sh station`。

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

**還沒做過的 Not tested yet:** 這套系統還沒有在真的硬體上跑過。強度數字是電腦估算，不是實測。第一站請先放在有人看得到的地方，
照 [ASSEMBLY.md](hardware/ASSEMBLY.md) 最後的檢查做完，並請懂機械和電的人看過，再開放使用。
Nothing here has run on real hardware yet, and the strength figures are computer estimates. Build one station, do the
checks at the end of ASSEMBLY.md, and have someone qualified look it over before students use it.
