# A new thing to do at home, or a new button

First ask which of these it is. The first one that fits is the right one.

| The wish | Do this |
|---|---|
| Tap a piece of furniture and use it alone for a moment | one entry in `PIECES` of `interact.ts`: a `visit(…)`. Nothing else. |
| A named thing to do, for one or both, that lasts a while | a deed (below) with a lane in `scenes.ts` |
| Something only small changes (another line, another icon, other seconds) | the table that holds it, see "Where things are" in AGENTS.md |

There are three buttons at the bottom and there will not be a fourth. New things go on the thing itself (a tap) and into one page of the 做事 sheet (`WISHES`, eight at most on a page). A sheet never opens another sheet.

## A. A tap on a piece
```ts from=interact.ts
"yoga-mats": (m) => [visit(`item:yoga-mats.${m.me}`, "瑜伽", "yoga", "在瑜伽墊上伸展一下", { tint: "body" })],
```
`visit(id or "item:id.spot", label, icon, line said, { tint, scene: { action, pose, effects }, seconds })`. One entry: a tap does it at once. Two to four: they appear as a bubble at the thing.
- Ids of the pieces: `PLACES` in `furnishTable.ts`, or `node tools/xj.mjs map leisure`, which also lists the spots of each piece (`use`, `sit`, `use-left` …).
- Without `scene`, `VISIT` in `actors.ts` says what is done at that piece.

## B. A deed: a named thing with its own scene
1. `interact.ts`, `DEEDS`: `id: [label, icon, tint]`. By custom a name ending in One is for the person in focus only, `x` for both.
2. `interact.ts`: put it where it is found: `PIECES` (tap on the thing) and, if it is everyday, one page of `WISHES`.
3. `App.tsx`, `RUN`: what it does. TypeScript asks for it. Always through one of these, never with your own flag:
   - `goAlone(controlWho, soloId)`: one person; needs a row in `SOLO` and a case in `soloLane` (both `scenes.ts`)
   - `begin({ kind: … })`: both; needs a kind in `Doing`, a case in `doingLane`, a panel in `DOING_PANEL` (`null` is fine) and a line in `doingText`
   - `goTo(visit)`: one person at one piece
4. `scenes.ts`, the lane: who is at which spot, doing what, fetched from where.
```ts from=scenes.ts
case "book": return { actor: at("roundSofa", who, "read", first(NIGHT_BOOK[who])), things: { roundSofa: "slow" } };
```
   - `at(place, who, action, more)`, `pair(place, [his, hers], more, hersMore)`; places: `HOME_PEOPLE_SPOTS` in `sceneTypes.ts`. A single piece: `spot: "item:<id>.<spot>"`.
   - `first(take(…), brew(…), open(…), lay(…))`: what is fetched on the way, one or two errands, never a cup out of thin air.
   - `things`: what is on meanwhile (`HomeThings` in `sceneTypes.ts`); `homeState.ts` makes it move.
5. How long it lasts: one line in `LASTS` of `once.ts`, by the name of the activity or of the solo act: seconds, or `"stays"` until somebody ends it (TV, sleep). It counts from when they are there; then the hands are empty and what suits next is offered. For something in steps: the step's `after` in `nextStep` (`App.tsx`).
6. What suits next: one line in `AFTER` of `interact.ts`; what is said at the end: `DONE_LINE` in `scenes.ts`.

Traps: a flag of your own in App.tsx that nothing else resets is how people got stuck before; `begin()` resets everything. `talk`, `wave`, `cheer` are swapped for something else by `alone()` when the other one is elsewhere. Two people can't have the same spot.

## C. Only a new page in a sheet
`PanelId`, then `pages` in `App.tsx`: `{ title, note?, body }`, made of `Picks`/`Pick`, `Grid`/`Tile`, `ListRow`, `Section`, `Segments` from `HomeUI.tsx`. Buttons are at least 44 px high.

## Check
```
node tools/xj.mjs act item/yoga-mats.tuan        # a visit
node tools/xj.mjs act solo/book                  # one person's deed
node tools/xj.mjs act 'doing/{"kind":"tv"}'      # one for both
node tools/xj.mjs look "做事>放鬆>看書@20" --out new.png
node tools/xj.mjs check
```
