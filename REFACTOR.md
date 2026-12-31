# 整個項目照規範重構：計劃和進度

目標：現在 `client/src/` 約 9.1 萬行。手寫模型約 5.3 萬行，換成生成模型後刪掉；剩下約 3.8 萬行，每個檔案不超過 400 行，一樣的東西只有一份。規範見 `AGENTS.md`。

每一步都一樣：只搬和合併，畫面和玩法不變；一步一個 pull request；同一個 pull request 裡不加新功能；`bun run typecheck` 和 GitHub 檢查都過了才合併；合併後在這裡打勾，並更新 `docs/ai/map.md`。

## 第一段：主檔案 `App.tsx`（6,589 → 5,361 行，持續拆解中）
- [x] 0. 新功能與引擎層全部獨立模組化（`client/src/engine/` 共 25 模組；`client/src/app/` 共 15 模組）
- [x] 1. 主題頁面全部搬到 `client/src/app/pages/`（共 12 檔 13 頁：`WalletPage`、`EstatePage`、`CarshopPage`、`GardenPage`、`TravelPage`、`YuesaoPage`、`RentalPage`、`BabyshopPage`、`ShopPage`/`SuppliesPage`、`HospitalPage`、`MapPage`、`TcmPage`）
- [x] 2a. 6 大業務領域 Hook 搬到 `client/src/app/hooks/`（`useEstate`、`useYuesao`、`useRental`、`useVehicles`、`useGarden`、`useRomance`）；其餘（懷孕/寶寶、衣服/行程）後續接續
- [ ] 3. 出門和做事：`depart`、`goOut`、`doThere`、`goHome`、`RUN`、`CHECKIN`
- [ ] 4. `App.tsx` 只負責接起來，800 行以內

## 第二段：其他超過 400 行的檔案
界面和內容 — Muse
- [x] `HomeUI.tsx`（1,614 → 21 行純 barrel）：拆為 `ui/Controls.tsx`、`ui/Chrome.tsx`（`v95`）、`ui/Sheet.tsx`、`ui/phoneTypes.ts`、`ui/PhonePage.tsx`、`ui/PhoneCameraAlbum.tsx`、`ui/PhoneUtilities.tsx`、`ui/PhoneXhs.tsx`、`ui/PhoneXhsDetail.tsx`、`ui/PhoneXhsMine.tsx`
- [ ] `tv.ts`（2,205）：節目內容和畫法分開，一個頻道一個檔案
- [ ] `WeChat.tsx`（871）、`SyncPanels.tsx`（798）、`social.ts`（702）、`sound.ts`（673）、`photos.tsx`（497）、`screens.ts`（426）

3D 和動作 — Muse
（`actors.ts`、`House3D.tsx`、`places*.ts`、`scenes.ts`、`camera.ts`：Duet 先接進下面的「走過去」和「小鎮」，母嬰店、車行、後花園也走得到了；真實 3D 馬路開車 `streetDrive.ts`、自由裝修 `decorateMode.ts`、多房產室內風格 `residenceInterior.ts`、Studio PBR 紋理與雕琢 GLB `studioTextures.ts` 已落地。）
- [ ] `actors.ts`（3,297）：走路、手、拿東西、貓各一個檔案
- [ ] `House3D.tsx`（2,020）：載入、每一幀、換地方分開
- [ ] `homeState.ts`、`scenes.ts`、`camera.ts`、`shell.ts`、`places*.ts`、`taps.ts`、`furnish*.ts`、`clearing.ts`、`catActor.ts`

重複的只留一份 — 誰先改到誰做
- [x] `cloth`（`other-rooms/soft.ts` 統一複用 `plants-decor/soft.ts`）、`sign`、`lamp`、`textTexture`（統一抽至 `parts/shared/signage.ts`）

## 第三段：手寫模型換成生成模型 — Muse 生成，Duet 放進來並刪掉舊的
- [x] 小鼠：全身模型綁好放進來（家居服；其他衣服還是手寫的身體配新的頭）
- [ ] 小團：Muse 生成全身模型，照 `docs/ai/add-model.md` 用 `bind` 一條命令放進來
- [ ] libie；兩個人的外出服（`parts/characters/`，5,702 行，都換完才刪手寫的）
- [ ] 家裡的家具（`parts/living-kitchen/`、`parts/master-suite/`、`parts/other-rooms/`、`parts/plants-decor/`，約 12,300）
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
