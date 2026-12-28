# 小家 v39：給布丁

這一包只改「互動、動作、按鈕」。底稿是你給的 v37 脫敏源碼包（MANIFEST 的 `source_tree_fingerprint`：`c422d54e87f0b6913b380cf1eaa2875459ec1826f029ec9d5b479aad916ae5b6`）。戶型、傢俱位置都沒有動，模型沒有重做：只讓門窗、蓋子、抽屜、杯子這些能動起來，加了幾件拿在手上的小東西。

包裡只有「改過的檔」和「新檔」，路徑和專案裡一樣，都在 `client/` 底下。

## 1. 先備份
1. 把現在的 `client/` 整個複製一份，放在專案外面（例如 `client-backup-v37/`），或做一次 commit。
2. 要退回 v37：刪掉新的 `client/src/` 和 `client/index.html`，把備份放回去，再建一次。伺服器和資料沒有動過，不用處理。

## 2. 先看 v37 之後有沒有再改過
把這個包解到專案外面，在專案根目錄執行 `sha256sum -c <這個包>/ORIGINAL.sha256`。這份清單是「會被取代的檔」在 v37 裡的原樣。
- 全部 OK：可以直接換。
- 有 FAILED：那個檔在 v37 之後又改過。先比對改了什麼，換完新檔後把那些修改補進新檔，並告訴我們補了哪些。

## 3. 換檔
把包裡的 `client/` 照原路徑蓋進專案。這些檔互相配合，請整包一起換，不要只換其中幾個。
沒有要刪的檔，不用裝新套件。換完可以在包的目錄裡執行 `sha256sum -c SHA256SUMS.txt`，確認包本身沒有壞。

檔案清單：

```
取代（61 個）：
client/index.html
client/src/App.tsx
client/src/HomeUI.tsx
client/src/House3D.tsx
client/src/SyncPanels.tsx
client/src/WeChat.tsx
client/src/actors.ts
client/src/buttonIcons.ts
client/src/furnish.ts
client/src/furnishMoves.ts
client/src/furnishTable.ts
client/src/homeState.ts
client/src/labels.ts
client/src/mover.ts
client/src/parts/beach/gear.ts
client/src/parts/beach/place.ts
client/src/parts/beach/stall.ts
client/src/parts/characters/libie.ts
client/src/parts/characters/motion.ts
client/src/parts/characters/people.ts
client/src/parts/characters/props.ts
client/src/parts/characters/types.ts
client/src/parts/clinic/people.ts
client/src/parts/clinic/place.ts
client/src/parts/clinic/script.ts
client/src/parts/doors-windows/windows.ts
client/src/parts/gym/place.ts
client/src/parts/living-kitchen/counters.ts
client/src/parts/market/place.ts
client/src/parts/market/produce.ts
client/src/parts/office/coffee.ts
client/src/parts/office/desk.ts
client/src/parts/office/fridge.ts
client/src/parts/office/lunch.ts
client/src/parts/office/meeting.ts
client/src/parts/office/microwave.ts
client/src/parts/office/place.ts
client/src/parts/office/snacks.ts
client/src/parts/office/water.ts
client/src/parts/park/cart.ts
client/src/parts/park/place.ts
client/src/parts/park/seesaw.ts
client/src/parts/park/slide.ts
client/src/parts/park/swing.ts
client/src/parts/park/types.ts
client/src/parts/pool/deck.ts
client/src/parts/pool/people.ts
client/src/parts/pool/place.ts
client/src/placeActs.ts
client/src/places.ts
client/src/placesClinic.ts
client/src/placesLive.ts
client/src/placesPeople.ts
client/src/placesTypes.ts
client/src/plan.ts
client/src/sceneTypes.ts
client/src/scenes.ts
client/src/shell.ts
client/src/shellMesh.ts
client/src/theme.css
client/src/viewpoint.ts

新增（21 個）：
client/src/catActor.ts
client/src/furnishHands.ts
client/src/interact.ts
client/src/live.ts
client/src/parts/beach/handy.ts
client/src/parts/characters/acts.ts
client/src/parts/characters/idle.ts
client/src/parts/characters/near.ts
client/src/parts/park/round.ts
client/src/placesBeach.ts
client/src/placesBeachActs.ts
client/src/placesClinicActs.ts
client/src/placesGym.ts
client/src/placesKit.ts
client/src/placesMarket.ts
client/src/placesOffice.ts
client/src/placesOfficeActs.ts
client/src/placesPark.ts
client/src/placesPool.ts
client/src/placesRounds.ts
client/src/taps.ts
```

## 4. 沒有改的
- `server/`、`drizzle/`、`fixtures/`、`package.json`、`space.json`：包裡沒有這些檔，你那邊真實的 ID、行程過濾和同步設定不會被蓋掉。
- 所有接口的名稱和參數、查詢鍵、手機裡原有記錄的鍵名和格式。
- 手機上只多存一個新的記錄 `home-tap-hint`（第一次的點擊提示看過了沒有），原有的都沒動。
- 日曆、菜譜、打折遊戲、電視進度、通話記錄照舊用真實資料。包裡沒有任何假資料。

## 5. 請保留
- `main.tsx` 裡的 root 元素和 App 傳給 House3D 的 props。
- `furnishTable.ts` 裡的 id（bed、sofa、fridge…）和門窗的 id。動作靠這些名字找位置，改名人物就會走錯地方。

## 6. 換好之後請檢查
1. `bun run build` 通過；`bun run typecheck` 沒有比 v37 多出新的錯誤。
2. 打開頁面，console 沒有紅字；載入走完後看得到兩個人和 libie。
3. 照 `驗收清單.md` 從上往下點一遍。
4. 日曆、菜譜、打折遊戲是真實資料，不是空的。
5. 用真的手機打開，截一張圖傳回來。伺服器上的截圖或只看代碼都不算。

請先回覆「**代碼已改，等手機確認**」。小團在手機上看過並說可以之後，才算修好。
出錯的話，把 console 的完整訊息和截圖傳回來，先換回備份。
