# space 分支分批同步 — 第一批（v119–v122 改動文件）

只寫 `space` 分支，不碰 main/duet/antigravity，不整包覆蓋。
真實資料不提交（.gitignore：app.db*、blobs/、private-data/、
*.local.json、DATA-PLAN.md）；假數據僅 fixtures/*.example.json。

第一批文件：
- BRANCH-RULES.md（新分支規矩）
- SPACE-SYNC-BATCH1.md（本清單）
- client/src/ui/Chrome.tsx（版本號、橫幅可見關閉）
- client/src/App.tsx（六入口首屏、定位膠囊、上班中註明是誰、靜音開關）
- client/src/sound.ts（語音/貓叫預設靜音、降頻）
- client/src/House3D.tsx（拖動鏡頭不 veil 黑閃）
- client/src/pregnancy.ts（小小團儲存月齡同源）
- client/src/actors.ts（名牌/模型同源、走路直行）

每批同步後報告該批 space commit；Charlie 確認前不算修好。
