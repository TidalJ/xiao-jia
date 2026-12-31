# 《小团 & 小鼠的小家》Google AI Pro 满血资产生产线

本作所有核心资产管线已支持 **零代码热替换（Hot-Swap）**，只需用你的 **Google AI Pro 会员（Google Flow + Colab L4/A100 GPU + 5TB Drive）** 按以下流程产出文件即可把全屋升级为电影级微缩世界。

---

## 1. 统一画风参考图（Google Flow Image / Imagen）

以现有小鼠原画作为 Style Reference，**固定以下画风后缀**，保证全屋像同一款大作：
> `cozy stylized 3D miniature dollhouse asset, Animal Crossing and Nintendo Switch art style, rounded soft silhouettes, warm cream pastel wood and matte fabric textures, studio soft diffused lighting, zero harsh shadows, pure solid white background, single isolated object, centered front 3/4 view`

### 首批最高性价比家具清单（替换后客厅质感直接起飞）
把生成好的白底单件图按以下文件名放入 Google Drive `MyDrive/AI_Creative_Vault/inputs/xiaojia/furniture/`：
- `sofa.png`（莫兰迪鼠尾草绿 L 型布艺沙发，带暖色抱枕）
- `coffee-table.png`（原木圆茶几，无杂物）
- `round-sofa.png`（奶油粉/暖白圆弧真皮单人转椅）
- `bed.png`（主卧特大双人床，温暖奶油棉麻床品）
- `floor-lamp.png`（原木三脚暖布罩落地灯）
- `fridge.png`（复古奶油白双门圆角大冰箱）
- `plant-master-2.png`（白瓷盆琴叶榕室内大绿植）
- `cat-tree.png`（原木剑麻多层猫爬架）

---

## 2. 一键批量 3D PBR 建模（Google Colab）

1. 在 Colab 打开 [`colab/xiaojia_asset_factory.ipynb`](../colab/xiaojia_asset_factory.ipynb)，选择 **L4 (24GB)** 或 **A100** GPU。
2. 一键运行全部单元格：自动 `rembg` 抠图 + **Hunyuan3D-2 几何与完整 PBR 贴图（BaseColor + Normal + MetallicRoughness）** 批量导出至 `MyDrive/AI_Creative_Vault/raw_glb/xiaojia/`。
3. **家具入库（2 条命令零代码热替换）**：
   ```bash
   node tools/xj.mjs model raw/sofa.glb client/public/models/sofa.glb --triangles 4000 --texture 512
   ```
   然后在 [`client/src/engine/assetManifest.ts`](../client/src/engine/assetManifest.ts) 登记一行：
   ```ts
   export const FURNITURE_MODELS = {
     sofa: { url: "/models/sofa.glb", yawDeg: 0 },
   };
   ```
   引擎会自动按原家具包围盒居中贴地缩放、隐藏旧手写网格，**并 100% 保留原有点击、坐姿与互动点**！
4. **角色入库（保留全部法线+金属粗糙度 PBR 贴图）**：
   ```bash
   node tools/xj.mjs bind raw/tuan.glb /tmp/tuan.glb --as tuan --use yes
   node tools/xj.mjs poses --as tuan --out /tmp/tuan_poses.png
   ```

---

## 3. 治愈系真实配乐（Google Flow Music — 10,000 积分/月）

用以下提示词生成 6 首无缝循环 `.mp3`，登记到 [`assetManifest.ts`](../client/src/engine/assetManifest.ts) 的 `BGM_TRACKS` 即可自动接管当前合成音效：
- `home`：`cozy warm morning acoustic piano and soft ukulele, Animal Crossing home vibe, gentle sunlight feel, 88 BPM, seamless loop, no vocals`
- `night`：`peaceful late night warm Rhodes electric piano and soft vinyl crackle, lo-fi chillhop lullaby, 74 BPM, seamless loop, no vocals`
- `rain`：`cozy rainy day lo-fi jazz piano with subtle window raindrop ambience, warm nostalgic indoor vibe, 78 BPM, seamless loop, no vocals`
- `park`：`cheerful afternoon acoustic guitar and glockenspiel park stroll, Studio Ghibli slice of life vibe, 96 BPM, seamless loop, no vocals`
- `beach`：`relaxing sunlit coastal bossa nova acoustic guitar with gentle ocean breeze feel, 92 BPM, seamless loop, no vocals`

---

## 4. 客厅电视 & 公园露天电影短片（Google Flow Video — 1,000 积分/月）

生成 5–8 秒无缝循环治愈短片（压成 480p ~300 KB `.mp4`），登记到 `VIDEO_CLIPS` 即可通过 [`videoScreen.ts`](../client/src/engine/videoScreen.ts) 实时投屏：
- `cinema`：`cozy miniature claymation stop-motion film of a tiny white paper boat carrying a warm glowing lantern sailing across a starry indigo sea, soft cinema lighting, seamless loop`
- `tv`：`cozy miniature stop-motion cooking show, warm golden soup simmering in a ceramic pot with rising soft steam, Studio Ghibli warm kitchen vibe, seamless loop`
