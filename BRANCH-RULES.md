# 分支規矩（Charlie，2027-01-01）

- Space 每次更新只同步 `space` 分支。
- 絕不直接改 `main` / `duet` / `antigravity`。
- 絕不整包覆蓋；更新前先拉對應分支 diff 合併，保留其他 AI 改動，衝突逐項列出。
- `main` 單向推送 Space（main → Space），Space 不反向改 main。
- 同步前驗證真實資料不上公開倉庫：真實/假數據用 `.gitignore` 分開
  （`app.db*`、`blobs/`、`private-data/`、`*.local.json`、`DATA-PLAN.md`
  不進倉庫；假數據只放 `fixtures/*.example.json`）。
- 每次同步後報告 Space 版本 + `space` 分支 commit，核對一致；
  Charlie 確認前不說修好。
