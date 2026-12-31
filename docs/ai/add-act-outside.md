# A new thing to do at a place

Files: `placeActs.ts` (always), the script file of the place (nearly always), `buttonIcons.ts` (the picture). The button in the 做事 sheet of that place comes by itself. All paths under `client/src/`.

## 1. Find the floor
`node tools/xj.mjs map play` prints the floor with every named spot. Pick two free points, 0.6 or more apart, in the place's own axes. Facing: 0 looks down the page (towards +z, the viewer), `PI / 2` right, `PI` up.

## 2. One row in `placeActs.ts`, in `ROWS[place]`, just before `entry`
```ts from=placeActs.ts
row("snack", "買爆米花", "小攤買爆米花和飲料", at(3.02, -5.04, 2.6), at(3.74, -4.94, -2.9), STAND),
row("bench", "樹下休息", "坐在大樹下乘涼", "bench-tuan", "bench-shu", does("sit")),
```
`row(step, label, line said, where 小團, where 小鼠, his pose, hers, floor to walk to first)`
- where: a name from `spots` of the part, `"piece:anchor"`, or `at(x, z, facing, seatHeight?, [walkToX, walkToZ]?)`.
- pose: `STAND`, or `does("sit" | "lounge" | "floor" | …, action?)`. With a script the script says the actions.
- label: 5 characters or fewer, or give it a short form in `SHORT` of `app/homeConstants.ts`.

Traps: the game stores the number of the row, so never insert above another one than `entry`. `market` only knows the rows that are also in `MARKET_STEPS` of `scenes.ts`; the first four of `gym` are `GYM_STEPS`.

## 3. The script: what they do, one thing after the other
| Place | Where its scripts are |
|---|---|
| `gym` `play` `pool` `market` | `const scripts` in `placesGym.ts`, `placesPark.ts`, `placesPool.ts`, `placesMarket.ts` |
| `travel` `clinic` `it` | `scripts` in `placesBeachActs.ts`, `placesClinicActs.ts`, `placesOfficeActs.ts` |
| `clothing` `jewelry` `estate` `hospital` | none yet: add `scripts: { … }` to what `newPlaceExtras` in `placesLive.ts` returns for it |
| `tcm` | none yet: in `life` at the end of `parts/tcm/place.ts` |

One script per person, key `"step.tuan"` / `"step.shu"`. Types and every field: `Deed`, `Stop`, `Script` in `placesTypes.ts`.
```ts from=placesGym.ts
"entry.tuan": { loop: 0, stops: [{ at: [-1.35, 5.0], facing: PI, do: [
  { id: "arrive", action: null, seconds: 2.2, look: runner },
  { id: "hi-coach", action: "wave", seconds: 3, look: coach, facing: 1.5 },
  { id: "talk", action: "talk", seconds: 4.4, look: "mate", facing: "mate" },
  { id: "stretch", action: "stretch", seconds: 4.6, facing: PI },
  { id: "listen", action: null, seconds: 4, look: "mate", facing: "mate" },
] }] },
```
- A stop with `at` is walked to; the row's pose must be `stand`. A stop without `at` happens where they are: a seat, a swing, a lounger.
- `hand: [x, y, z]` is where the hand goes: only for acts that touch something, at most 0.6 from the body. `look: "mate"` = at the other one.
- Fetch before you use: `first: [{ at, do: [… carry: "cup"] }]` is done once on the way to the seat.
- While one talks the other listens (`action: null, look: "mate"`) for the same seconds.
- `when: () => !alone(i)` (or what the file calls it) for everything that takes two: one of them can be there alone.
- To wait for the other one: `until`, see `together` in `placesGym.ts`.
- Actions: `PersonAction` in `parts/characters/types.ts`. A new one: [add-movement.md](add-movement.md).
- A script is done once and is over then: what is in the hands is put down, they look at each other, the machines rest (`rest(step)`), the next things to do are offered. Nothing to write for that.
- How long: as long as its deeds take. Only something that goes on for a while (running, sunbathing, swimming) gets one line in `LASTS` of `once.ts`: `"play/snack": 40`.
- `loop` is only for somebody who has finished while the other one still needs them (an arm held out, a listener): from which stop they go on meanwhile, counted from 0.
- No script at all: `plain()` in `once.ts` does what the row says once, as long as `LASTS` says for that movement.
- A small thing that is picked up (shell, leaf): `grab`, as in `placesBeachActs.ts`. Trees are not named by `map`; look in `parts/<place>/place.ts`.

## 4. The picture on the button
`USED_FOR` in `buttonIcons.ts`: append the label with `|` to a fitting icon. Without it the button shows a star. All icons: `ICONS` in `parts/icons/icons.ts` and `MORE` in `buttonIcons.ts`.

## 5. If there is a thing for it, a tap on that thing starts it too
A box with `step`: `PARK` in `placesPark.ts`, `BEACH` in `placesBeach.ts` (`thing(place, label, step, x, y, z, w, h, d)`), `taps` in the other files. Centre first, then sizes, in the place's axes.

## Only if the wish needs it
- Machines or things that move while it is done: `tick` of the same file; ask `rounds.doing(who)` or `rounds.by("deed-id")`.
- Staff that answer: `cast` in the same file. A better first view: `LOOK` in `places.ts`.
- Which two things are offered afterwards: `AFTER_OUT` in `interact.ts`; without a line the next ones of the place. Never offered: `STORY`.
- Money, mood, a next step by itself (`then(…)`, runs when this one is over): `doThere` in `App.tsx`. A name for the photo: `CHECKIN` there.

## Check
```
node tools/xj.mjs act play/<step>                                         # no FAULT, both arrive, both are "over", the times fit each other
node tools/xj.mjs look "出門>去玩@8" "做事><label>@12" --out new.png      # look at the picture
node tools/xj.mjs check
```
