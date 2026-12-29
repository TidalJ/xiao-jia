# Binary files（未包含在本源碼包內）

以下二進制文件不混入文本源碼，未打包進本目錄與 zip。構建前按原路徑放回，
用 SHA-256 核對是否為同一文件。

| 路徑 | 大小 (bytes) | SHA-256 |
|---|---:|---|
| `client/src/assets/libie-meow1.mp3` | 7568 | `46f0cdf2a1391eb902a98c94599577e0bc7683eda2bf8cbceac51651ed7b59aa` |
| `client/src/assets/libie-meow2.mp3` | 12270 | `7e77a0509b0d6a64c57acea374fe380f41d76e8ed7b24e6536342446c64ff861` |
| `client/src/assets/libie-meow3.mp3` | 8822 | `30806019838e496beb3a83d231102aaef570150c025f6706bc0dde551376cfb2` |
| `icon.webp` | 36878 | `470d69f4640357b8a8a93b4bc36b5fb28884f0d273b4ea26c7003a87965256ab` |

說明：
- `client/src/assets/libie-meow{1,2,3}.mp3`：libie 的真實叫聲錄音，`client/src/sound.ts` 直接 import，缺失時前端構建失敗。
- `icon.webp`：Space 圖標，由平台管理。
- 構建產物裡的 mp3 副本（`client/dist/assets/`）屬 build 輸出，未列入、未打包。
