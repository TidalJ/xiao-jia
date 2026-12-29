# Dependencies（v62）

包管理器：bun 1.3.10（`packageManager` 欄位）。`package.json` 已脫敏：
原本指向本機的 `file:` 路徑換成了下表版本號；`bun.lock` 因含本機路徑未包含，
首次安裝會重新生成。

## dependencies

| 包 | 版本 | 說明 |
|---|---|---|
| @hatch/space-sdk | 0.21.1 | Muse Space SDK（內部包，非 npm 公開包；線上由平台提供） |
| @tanstack/react-query | 5.100.10 | 數據查詢 |
| @types/three | 0.180.0 | three.js 類型 |
| drizzle-orm | 0.45.2 | 數據庫 ORM |
| react | 19.2.5 | UI |
| react-dom | 19.2.5 | UI |
| recharts | 2.15.3 | 圖表 |
| three | 0.180.0 | 3D 場景 |
| zod | 4.4.3 | schema 校驗 |

## devDependencies

| 包 | 版本 |
|---|---|
| @types/bun | 1.4.2 |
| @types/react | 19.2.14 |
| @types/react-dom | 19.2.3 |
| tailwindcss | 4.1.13 |
| tailwindcss-safe-area | 1.3.0 |
| typescript | 5.6.3 |

## overrides（three 的傳遞依賴釘版）

@dimforge/rapier3d-compat、@tweenjs/tween.js、@types/stats.js、@types/webxr、
@webgpu/types、fflate、meshoptimizer —— 版本見 `package.json` 的 `overrides`。
