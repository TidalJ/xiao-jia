# New clothes

Two different things: a **piece** in the wardrobe or the shop (a row in a table), and the **cut** it is shown with (3D). Most wishes are only the first.

## A piece: one row in `wardrobe.ts`
```ts from=wardrobe.ts
w({ id: "shop-skirt-pleat", name: "粉色百褶裙", person: "shu", slot: "bottom", category: "裙子", color: "#f2c9d4", outfit: "outing", price: 99, shop: "clothing" }),
```
- `BASE_WARDROBE`: they own it already. `CLOTHING_SHOP`, `JEWELRY_SHOP`: to buy, with `price` and `shop`. `DAILY_CLOTH_STYLES`, `DAILY_JEWEL_STYLES`: comes round as today's new piece in eight colours; append at the end only, the ids of bought pieces are counted from the order.
- `person`: `"tuan"`, `"shu"` or `"both"`. `slot`: `outer top bottom dress shoes jewelry under`.
- `outfit`: which of the five 3D outfits it is laid over: `home outing sport pajamas formal`.
- `category` decides the cut in `comboLook()`: 晚裝 = long gown, 連衣裙 = dress, 裙子 = skirt, 睡衣, 高跟鞋 / 涼鞋 / 波鞋 / 拖鞋 for shoes, 項鏈 / 耳環 / 手錶 … for jewellery. Another word there falls back to plain colours.
- The list in the shop, buying, wearing and trying on follow from the row. Nothing in App.tsx.

Never rename an `id`: what they own is saved by id on the phone.

## A new cut
1. `Look` in `parts/characters/types.ts`: the smallest new field (`skirt`, `gown`, `nurse` are the examples).
2. `comboLook()` in `wardrobe.ts`: which category sets it.
3. `applyLook()` in `parts/characters/outfits.ts`: draws it over the base outfit with the helpers there (`band`, `cord`, `sewn`, `drape`, `shirt`, `trousers`).

A sixth outfit (`OutfitId`) is not possible from here: the server only takes the five names. Make a cut.

## Check
`check`, then look: `node tools/xj.mjs look "出門>衣服店@10" "做事>照鏡看新裝@8" --out new.png`. To see your own piece, buy and wear it in `try` (衣服店, 購買, then 衣帽間). Both bodies, standing and sitting: a hem that is fine standing often cuts through the knees.
