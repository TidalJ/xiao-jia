# 小團 & 小鼠的小家 — v62 脫敏源碼包

當前線上版（版本徽章 **v62**）的文本源碼快照，供推送 GitHub `muse` 分支迭代用。
打包時未改任何功能、未改版本徽章、未動線上 server 數據庫與真實資料。

## 結構

- `client/` — React + three.js 前端（`src/` 全部源碼、`index.html`、`build.mjs`、`tsconfig.json`）
- `server/` — server actions 與 schema（`src/actions.ts`、`src/schema.ts`）
- `drizzle/` — 數據庫 migrations（0001–0016）與 `meta/_journal.json`
- `fixtures/` — **假資料示例**（日曆 / 一周菜譜 / 遊戲特價），只示範數據形狀，不是真實數據
- `space.json`、`package.json`、`tsconfig.base.json`、`bunfig.toml` — 設定檔
- `DEPENDENCIES.md` — 依賴清單與版本
- `BINARY-FILES.md` — 未包含的二進制文件清單（libie 原音 mp3、icon）
- `FILE-LIST.txt`、`SHA256SUMS.txt` — 文件清單與校驗和

## 脫敏說明（與線上版的差異，僅此數處）

1. 協作者 Muse ID 已替換為 `REPLACE_WITH_COLLABORATOR_MUSE_ID`
   （`server/src/actions.ts` 的 `PARTNER_MUSE_ID`）。
   部署前在本機填回真值，**不要提交到 GitHub**。
2. 真實姓名已替換為暱稱：小鼠 / 小團（註釋與兩處 UI 文案）。
3. 一次真實航班的過濾邏輯（航班號、日期、目的地）已替換為佔位值
   `XX0000` 與 2000 年日期窗（`isPartnerOnlyFlight`）。部署前本機填回，勿提交。
4. 一周菜譜來源 Space 的 slug 已替換為 `REPLACE_WITH_RECIPE_SPACE_SLUG`，
   名稱改為「一周菜譜空間」。
5. `package.json` 裡的本機 `file:` 路徑已換成對應版本號（見 DEPENDENCIES.md）。
6. 未包含：真實日曆 / 菜譜 / 遊戲數據、數據庫（`app.db`）、blobs、聊天記錄、
   帳號 / 密鑰 / token、真實照片、構建產物（`dist/`）、`node_modules`、
   `DATA-PLAN.md`（含真實資料說明）、`bun.lock`（含本機路徑）。
   日曆 / 菜譜 / 遊戲數據的形狀見 `fixtures/` 假資料。
7. 二進制文件（libie 原音 mp3 ×3、`icon.webp`）未混入文本源碼，
   路徑、大小、SHA-256 見 `BINARY-FILES.md`；`client/src/sound.ts`
   會 import 那三個 mp3，構建前需按清單放回原路徑。

## 數據流（概要）

- 冰箱日曆：兩人各自的真實日曆經後台同步任務寫入 `saveCalendarEvents`
  （一次性 sync token 授權），面板只讀已存行。
- 一周菜譜：由菜譜空間同步 `saveWeeklyRecipes`，也可直接在面板編輯。
- 遊戲特價：server 端抓 Steam 商店特價（澳元），存入數據庫後展示。
- 共享狀態（活動、電視進度、未接來電等）存 server 數據庫，兩人同一份。
