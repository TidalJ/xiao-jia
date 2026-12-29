# A new piece of furniture

1. **Get the shape.** A real piece (sofa, bed, table, shelf) is generated: [add-model.md](add-model.md). It still becomes a `Piece` with `anchors` and `footprint`, as below. Only small props are built in code, in the folder of the room (`parts/living-kitchen/`, `parts/master-suite/`, `parts/other-rooms/`, decoration in `parts/plants-decor/`): a function that returns a `Piece`, made with `parts/shared/kit.ts`.
```ts from=towelStand.ts
export function buildTowelStand(): Piece {
```
   `towelStand.ts` is a complete small example. The rules of the kit:
   - a person is 1.41 tall; sizes in `SIZE`; origin on the floor in the middle, front towards +z
   - colours only from `C` through `mat(color, finish)`; no pictures, no wood grain; rounded edges (`rbox`), no plain boxes
   - `anchors` say where a person stands, sits or lies and from where they get there; `footprint` is the solid floor (`[0, 0]` for rugs and wall things)
   - what moves is a child named `mv-…` with its pivot on the hinge, driven by `animate(k, t)`; end with `mergeStatic(g)`
   - under 1,500 triangles, a main piece 4,000
2. **Place it**: a row in `PLACES` of `furnishTable.ts`.
```ts from=furnishTable.ts
{ id: "dirty-basket", room: "wardrobe", make: M.buildLaundryBasket, x: -5.0, z: -0.12, label: "髒衣籃", round: true },
```
   World numbers; `ry` turns the front (`EAST`, `WEST`, `NORTH`, 0 = south). `node tools/xj.mjs map wardrobe` shows free floor. Leave 1.2 for walking and 0.62 in front. `label` makes it tappable, `opens: [line, line]` makes it a cupboard, `wall` hangs it on a wall of `plan.ts`.
3. **Where hands and feet go**, if its own anchors are not enough: `MORE` in `furnishHands.ts`.
4. **What a tap does**: `PIECES` in `interact.ts` ([add-act-home.md](add-act-home.md), part A). Without an entry they walk up and use it: cupboards open, lamps switch, plants get water.
5. **If it runs, lights up or pours**: `homeState.ts`.

Traps: an `id` is used in many tables, don't rename one. `furnishMoves.ts` is made by a program; it may be out of date for a new piece, then the home works the numbers out while loading.

## Check
```
node tools/xj.mjs map wardrobe                 # it is there, nothing got shut in
node tools/xj.mjs act item/dirty-basket.use    # they get there and the hand reaches
node tools/xj.mjs check
```
