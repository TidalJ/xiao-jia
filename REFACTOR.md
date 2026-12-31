# 整個項目照規範重構：計劃和進度

目標：現在 `client/src/` 約 9.1 萬行。手寫模型約 5.3 萬行，換成生成模型後刪掉；剩下約 3.8 萬行，每個檔案不超過 400 行，一樣的東西只有一份。規範見 `AGENTS.md`。

每一步都一樣：只搬和合併，畫面和玩法不變；一步一個 pull request；同一個 pull request 裡不加新功能；`bun run typecheck` 和 GitHub 檢查都過了才合併；合併後在這裡打勾，並更新 `docs/ai/map.md`。

## 第一段：主檔案 `App.tsx`（6,589 → 3,809 行，已減 2,780 行 / -42.2%）
- [x] 0. 新功能與引擎層全部獨立模組化（`client/src/engine/` 共 25 模組；`client/src/app/` 共 21 模組）
- [x] 1. 主題頁面全部搬到 `client/src/app/pages/`（共 12 檔 13 頁）+ 9 個面板組件搬到 `client/src/app/panels/`（含 `CorePanels`、`ActivityPanels`）
- [x] 2. 10 大業務領域 Hook 搬到 `client/src/app/hooks/`（含 `useOuting` + `outingHelpers`）
- [x] 3. 出門和做事：`depart`、`goOut`、`doThere`、`goHome`、`RUN`、`CHECKIN` 搬至 `client/src/app/hooks/useOuting.ts` & `outingHelpers.ts`（PR #72）
- [ ] 4. `App.tsx` 只負責接起來，800 行以內

## 第二段：其他超過 400 行的檔案
界面和內容 — Muse
- [x] `HomeUI.tsx`（1,614 → 21 行純 barrel）：完整拆為 `client/src/ui/` 11 個模組（`v96`）
- [x] `tv.ts`（2,205 → 892 行，-59.5%）：節目腳本、集數引擎、基礎/進階頻道繪製已拆入 `client/src/tv/` 6 個模組（`helpers`、`channelsBasic`、`channelsMore`、`scriptsA`、`scriptsB`、`episodes`）
- [x] `WeChat.tsx`（871 → 8 行，-99.1%）：完整拆為 `client/src/ui/wechat/` 6 個模組（PR #73）
- [x] `SyncPanels.tsx`（798 → 25 行，-96.9%）：完整拆為 `client/src/ui/sync/` 4 個模組（PR #73）
- [ ] `social.ts`（702）、`sound.ts`（673）、`photos.tsx`（497）、`screens.ts`（426）

3D 和動作 — Muse
（`actors.ts`、`House3D.tsx`、`places*.ts`、`scenes.ts`、`camera.ts`：真實 3D 馬路開車 `streetDrive.ts`、自由裝修 `decorateMode.ts`、多房產室內風格 `residenceInterior.ts`、9 套 AI Studio PBR 紋理 + 17 個全屋實機熱替換 PBR GLB 家具已於 `v97` 落地。）
- [x] `House3D.tsx`（2,026 → 1,570 行，-456 行）：拆出 `client/src/house3d/` 4 個模組（`types`、`sceneHelpers`、`overlayController`、`debugBridge`，PR #74）
- [x] `actors.ts`（3,727 → 2,565 行，-1,162 行 / -31.2%）：拆出 `client/src/actors/` 4 個模組（`world`、`fanAndMoments`、`yuesaoTenants`、`vehicleController`，PR #75）；下一步繼續拆出 `PersonActor` 和 `PregnancyController`
- [ ] `homeState.ts`、`scenes.ts`、`camera.ts`、`shell.ts`、`places*.ts`、`taps.ts`、`furnish*.ts`、`clearing.ts`、`catActor.ts`

重複的只留一份 — 誰先改到誰做
- [x] `cloth`（`other-rooms/soft.ts` 統一複用 `plants-decor/soft.ts`）、`sign`、`lamp`、`textTexture`（統一抽至 `parts/shared/signage.ts`）、`weightOf`（統一複用 `screens.ts`）、`pickLine`（統一複用 `app/homeConstants.ts`）

## 第三段：手寫模型換成生成模型 — Muse 生成，Duet 放進來並刪掉舊的
- [x] 小鼠：全身模型綁好放進來（家居服；全 PBR 399 KB `shu.glb.txt`）
- [ ] 小團 & 小小團：待老婆 Google Drive 模型匯入後，照 `docs/ai/add-model.md` 用 `bind` 一條命令放進來
- [ ] libie；兩個人的外出服（`parts/characters/`，5,702 行，都換完才刪手寫的）
- [x] 家裡核心家具首批 17 個實機 PBR GLB 槽位已熱替換（`assetManifest.ts`：茶几、雙邊桌、落地燈、蘑菇檯燈、花盆、圓弧羊羔絨單人椅、龜背竹花盆、橡木大書架、藤編貓窩等；剩餘手寫家具持續替換中）
- [ ] 外面的地方，去得最多的先換（`parts/clinic/`、`parts/market/`、`parts/office/`……）

## Duet 已做好、還沒進倉庫的功能
照最新版本一個一個接進來，邏輯放自己的新檔案，`App.tsx` 只加幾行：
- [x] 每個動作做完一次就停（`once.ts`、`app/useOnce.ts`、`app/useOnceFlow.ts`；拆 `App.tsx` 時，`useOnce`、`useSince`、`useOnceFlow` 這三處呼叫照原來的先後搬）
- [x] 出門真的走過去，開門、沿街走、再走回家（`journey.ts`；十二個地方，其餘的和開車、坐車還是淡入淡出）
- [x] 小鎮：十二個地方的外牆、招牌和門在同一張地圖上（`town/`）

## 不互相覆蓋
- `duet` 只由 Duet 更新：開工前和交出來之前，Duet 自己拿一次最新的 `main`。`main` 不自動合進去，Muse 也不同步它。Muse 只在 `muse` 分支開發，照 `AGENTS.md`。
- 從 Space 同步到 GitHub 之前，先把最新的 `main` 拿進 Space。不然 Duet 剛合進 `main` 的東西會被 Space 裡的舊檔案蓋掉。
- 誰在拆哪個檔案，先在這裡寫上名字，另一邊先不動它。
