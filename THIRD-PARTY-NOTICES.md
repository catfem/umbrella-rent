# 第三方授權 Third-party notices

這個專案自己的程式、硬體設計檔和製作說明採[修改版 MIT](LICENSE)，名稱、圖片和其他文字不在內。下面這些是別人的作品，各自照原本的授權。
The project's own code, hardware files and build instructions are under a [modified MIT licence](LICENSE), which leaves out its name, pictures and other writing. The parts below belong to others and keep their own licences.

## 放在這裡的檔案 Files kept in this repository

| 檔案 File | 授權 Licence |
|---|---|
| `apps/server/assets/NotoSansTC-*.ttf` (Noto Sans TC) | SIL OFL 1.1, text in [`OFL.txt`](apps/server/assets/OFL.txt) |
| `apps/mobile/assets/fonts/`, `apps/demo/src/fonts/` (Noto Serif TC, Barlow Semi Condensed) | SIL OFL 1.1 |
| Standard footprints in `hardware/pcb/ckasa-node.kicad_pcb` | KiCad libraries, CC BY-SA 4.0, with [an exception](https://www.kicad.org/libraries/license/) for designs that use them |
| Root certificates in `firmware/head/include/roots.h` | Copied from Debian's `ca-certificates`; they belong to the authorities that issued them |

## 編譯或安裝時才下載 Downloaded when you build or install

| 用在 Used by | 名稱 Name | 授權 Licence |
|---|---|---|
| 韌體 Firmware | Arduino core for ESP32 | LGPL-2.1 |
| 韌體 Firmware | Adafruit NeoPixel | LGPL-3.0 |
| 主機韌體 Head firmware | WebSockets (links2004) | LGPL-2.1 |
| 主機韌體 Head firmware | LovyanGFX | FreeBSD (BSD-2-Clause), with parts under MIT, BSD and the IPA Font License |
| 讀卡韌體 Reader firmware | MFRC522 | Unlicense |
| 伺服器 Server | `@resvg/resvg-wasm` | MPL-2.0 |
| 手機 App | `lightningcss` | MPL-2.0 |
| 手機 App | `node-forge` | BSD-3-Clause or GPL-2.0; used here under BSD-3-Clause |
| 產生電路板的腳本 Board script `hardware/pcb/make_board.py` | KiCad `pcbnew` | GPL-3.0-or-later; needed only to run the script, not included |

其他 npm 套件多半是 MIT、ISC、BSD 或 Apache-2.0，完整清單在兩份 `package-lock.json`。
Most other npm packages are MIT, ISC, BSD or Apache-2.0. Both `package-lock.json` files list them all.

**散布編譯好的韌體時要注意 If you hand out compiled firmware:** 三個 LGPL 函式庫會一起編進去。請附上它們的授權文字和取得原始碼的方法，也要讓對方能換掉函式庫重新編譯。
把這個 repo 的原始碼和建置設定一起提供就做得到。
Three LGPL libraries are compiled in. Include their licence texts and say where their source is, and let people rebuild with a changed library. Supplying this repository's source and build files along with it does that.
