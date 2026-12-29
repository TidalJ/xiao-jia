# 小家 (xiao-jia): read this first

These rules hold for everybody who writes code here: Muse, Claude, any other AI, any person.

A cut-away 3D house for a phone. Two people, 小團 (`tuan`) and 小鼠 (`shu`), and the cat libie live there, walk to things, use them, cook, go out to 22 places. React 19 and three.js. About 94,000 lines in `client/src`, most of them shapes in `parts/`.

## Spend little
1. Read this page, one recipe, the files it names.
2. Files over 400 lines: search for the name, read 80 lines around it. Never open `App.tsx` or `parts/` from top to bottom.
3. One wish, one session. No helpers that each read the code again; two at once: each its own files.
4. `act` before `look`, one picture, one `check` at the end.
5. Two failed tries: stop and ask.

## Never
1. `server/`, `drizzle/`, `fixtures/`, `package.json`, `client/src/api.ts`: don't edit. Names and arguments of server calls, names and shape of saved keys (`home-…` in localStorage): don't change. A wish that needs new shared data: say so, the host does that part.
2. No real data anywhere: no calendar entries, names, photos, IDs, tokens. The repository is public.
3. No new packages in the app. No new people, animals, furniture, cars or buildings modelled in code, and none from model libraries: they are generated as GLB files, see [add-model.md](docs/ai/add-model.md). Only small props (a cup, a sign) may use `parts/shared/kit.ts`.
4. Words on screen are Traditional Chinese. Code comments are short plain English and say why.
5. One 小團, one 小鼠, one libie, always. People walk; nobody is put somewhere at once. Every act happens at its real object and has an end.
6. No copies, no walls of code. Use what exists. A change may be as big as the wish needs, but a file stays under 400 lines, a function under 80, a line under 160 letters, and names say what they do. New features get their own files, `App.tsx` only calls them.
7. The phone sets the limits: at home at most about 250 draw calls and 450,000 triangles in one picture; no `new` in code that runs every frame.

How it should feel: [docs/ai/style.md](docs/ai/style.md).

## Commands (Node 20 or newer)
| | |
|---|---|
| `node tools/xj.mjs try` | the app at localhost with made-up data |
| `node tools/xj.mjs act play/swing` | plays one act without pictures in 10 s: second by second who does what, and `FAULT` lines |
| `node tools/xj.mjs walk clinic` | there and home on foot: who jumps, who never arrives (`all`, `minds`) |
| `node tools/xj.mjs map play` | the floor of a place or room as text: what is solid, what is free, all named spots with numbers |
| `node tools/xj.mjs look "出門>去玩@8" "做事>盪鞦韆@14" --out a.png` | presses buttons, takes a picture (30 s) |
| `node tools/xj.mjs check` and `rules` | guide, types, build; copies, shapes written in code, new packages. Red is not merged |

`bun run build` only works at the host.

## From a finger to the picture
```
finger            gestures.ts  a tap or a camera move?
what was hit      House3D.tsx tapTarget() + taps.ts           -> TapTarget {kind, id | label | step}
what it is for    App.tsx onTarget() asks interact.ts usesOf() -> one use: at once; several: a bubble
do it             App.tsx RUN[deed], goTo(visit), doThere(place, step); all end in begin() / goAlone() / sendTo()
state             App.tsx: doing, solo, own, walk, catCare … -> `situation`
who does what     scenes.ts sceneFor(situation)                -> Scene3D: a SpotId + pose + action per person, names only
walk, sit, act    actors.ts: World.resolve(SpotId) -> numbers; PersonActor plans the way, then acts
on the way        journey.ts knows the doors and pavements of town/plan.ts; actors.ts walks it
outside           places.ts builds the place; placesRounds.ts plays the Script of "step.who" from places<Name>.ts
the body          parts/characters: motion.ts, acts.ts (hands, back, face), outfits.ts (clothes)
when it is over   once.ts -> app/useOnceFlow.ts: hands empty, then what follows or is offered
the furniture     homeState.ts: opens, lights and runs what scene.things and the hands say
```
Only names travel from App to the 3D home, never coordinates.

## Where things are (all under `client/src/`)
| You want to change | Open |
|---|---|
| what one can do at a place: name, line, where they stand, pose | `placeActs.ts` `ROWS` |
| what they do there one after the other, machines, staff | `placesGym.ts`, `placesPark.ts`, `placesPool.ts`, `placesMarket.ts`, `placesBeachActs.ts`, `placesClinicActs.ts`, `placesOfficeActs.ts`; the newer places in `placesLive.ts` |
| where a place stands, its door; streets | `town/plan.ts`; its closed outside: `town/outside/<name>.ts` |
| the building of a place | `parts/<name>/place.ts` (`play` = park, `travel` = beach, `it` = office, `clothing` and `jewelry` = shops) |
| what happens at home: who is where, what is fetched first | `scenes.ts` (`activityLane`, `doingLane`, `soloLane`, `catLane`) |
| what a tap offers; the 做事 sheet | `interact.ts` `DEEDS`, `PIECES`, `WISHES` + `RUN` in `App.tsx` |
| how long something takes, what is offered next | `once.ts` `LASTS`; `interact.ts` `AFTER`, `AFTER_OUT` |
| pictures on buttons | `buttonIcons.ts` `USED_FOR` (label → icon), `parts/icons/icons.ts` |
| look and size of buttons, sheets, top and bottom bar | `HomeUI.tsx`, `theme.css` |
| where furniture stands | `furnishTable.ts` `PLACES`; where people stand to use it: `furnishHands.ts` |
| rooms, walls, doors | `plan.ts`, `shell.ts` |
| things in the house that move, light up, run | `homeState.ts` |
| clothes to own and buy; how they look | `wardrobe.ts`; `parts/characters/outfits.ts` `dress()` |
| a movement of the body | `parts/characters/acts.ts`, `motion.ts`, list in `types.ts` |
| cars, bikes; garden; the six trips; baby things; 月嫂; upstairs tenants | `vehicles.ts`; `garden.ts`; `travel.ts`; `babyshop.ts`; `yuesao.ts`; `rental.ts` |
| camera | `camera.ts` (nothing else moves it), `viewpoint.ts`, `clearing.ts` |
| money, stats, timetable, phone, TV | `App.tsx`; `WeChat.tsx`, `social.ts`; `tv.ts` |
| version shown top left | `HOME_VERSION` in `HomeUI.tsx` |

Solutions that exist: [design.md](docs/ai/design.md). Every file in one line: [map.md](docs/ai/map.md). What the words mean: [names.md](docs/ai/names.md).

## Recipes: exact files, a worked example, the traps, how to check
- [A new thing to do at a place](docs/ai/add-act-outside.md)
- [A new thing to do at home, or a new button](docs/ai/add-act-home.md)
- [A new movement of the body](docs/ai/add-movement.md)
- [New clothes](docs/ai/add-clothes.md)
- [A new piece of furniture](docs/ai/add-furniture.md)
- [A new place](docs/ai/add-place.md)
- [A generated model: what it must be like, how it is made small](docs/ai/add-model.md)

Shared blocks: `parts/shared/kit.ts` for small shapes, `placesKit.ts` for scripts, `placesJoin.ts` for joining, the parts of `HomeUI.tsx` for the interface.

## Working on it
- Who does what: Muse generates the models and looks after server and data; Claude (Duet) makes models small, binds and places them, does interaction, logic and this guide.
- Branches: `main` is what is live, `muse` is the host's, `duet` is Duet's; nobody changes the other's. Take the newest `main` before you start and again before you hand over. Hand over small parts, by pull request.
- Change the general rule, not every single act.
- Before you hand over: `check` and `rules` clean, `act` without `FAULT`, one picture.
- **The guide grows with the code.** Add what would have saved you time, take out what is out of date.
