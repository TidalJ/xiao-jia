# To put in front of any request

Copy the text, write the wish in the last line. It works for any assistant that can read files and run commands.

```
This is 小家, a 3D home for the phone. Before you change anything, read AGENTS.md in the main folder of the repository from top to bottom. It takes two minutes and tells you which files to open; don't read the whole code.
1. Work on the branch: muse (fixes by the host) or duet (new features). Never on main. Take the newest state first.
2. Find the recipe in docs/ai that fits the wish and follow it. Open only the files it names, search in long files instead of reading them, start no helpers that read the code again. Use the parts and tables that exist; no copies, no new packages, no shapes modelled in code: models are generated, see docs/ai/add-model.md. Keep it short and readable: the limits are under "Never" in AGENTS.md.
3. Decide open questions by docs/ai/style.md. Don't touch server, database, saved data or anything the wish does not need.
4. When it is done: node tools/xj.mjs check and rules must be clean, node tools/xj.mjs act <what you changed> shows no FAULT, and you have looked at one picture (node tools/xj.mjs look …). If you can't run commands, say so and list what has not been checked.
5. Learned something that saves the next one time? Add it to docs/ai, and take out what is no longer true.
6. Tell me in three sentences what is different for the user, which files changed and what you did not check. Then open a pull request to main; don't merge it.
The wish:
```

## 中文版
```
這是「小家」，手機上的 3D 小屋。動手之前，先把倉庫根目錄的 AGENTS.md 從頭到尾讀完，兩分鐘就夠，它會告訴你該開哪幾個檔案，不要通讀全部代碼。
1. 在分支上做：muse（修問題）或 duet（新功能），先拉最新的，絕不直接改 main。
2. 在 docs/ai 裡找到對應的步驟，照著做。只開步驟裡點名的檔案，長檔案用搜尋、不要通讀，也不要另開助手重讀代碼。用已有的組件和表格，不複製代碼，不加新的套件，不用代碼手寫模型：模型用生成軟件做，見 docs/ai/add-model.md。代碼要短、要讓人看得懂，上限寫在 AGENTS.md 的「Never」裡。
3. 拿不準的地方，按 docs/ai/style.md 決定。不碰伺服器、數據庫、已保存的資料，也不改這個願望以外的東西。
4. 做完以後：node tools/xj.mjs check 和 rules 要全部通過，node tools/xj.mjs act <改動的動作> 沒有 FAULT，再看一張截圖（node tools/xj.mjs look …）。如果你不能運行命令，就直說，並列出哪些沒有檢查。
5. 學到了能幫下一個人省時間的事，就補進 docs/ai，過時的刪掉。
6. 用三句話告訴我：用起來有什麼不同，改了哪些檔案，哪些沒有檢查。然後開一個到 main 的 pull request，不要自己合併。
我想要的是：
```
