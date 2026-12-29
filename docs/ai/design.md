# Designs that work here

Look here before you invent something. One entry: the problem, how it is solved, where, when to use it.
**Keep it at one page.** A round that adds an entry takes out one that is out of date or was never used.

## Speed
- **Join what stands still.** Every single mesh costs the phone a draw call. A finished piece becomes one mesh, its colours move into the vertices; only children named `mv-…` stay separate. `mergeStatic` (a piece), `joinStill` in `placesJoin.ts` (a whole place). *Always, last line of every builder.*
- **Build in slices.** A place takes a second to build. Builders are generators that `yield`; `prepareAhead` in `places.ts` runs a few milliseconds a frame while they are still on the way; at most `KEEP` places stay in memory. *For anything that takes over 10 ms.*
- **Fewer corners for small things.** `sph`, `cyl` with as many segments as the size deserves: `parts/living-kitchen/lite.ts`, `parts/office/lod.ts`, `parts/clinic/fit.ts`. *Anything smaller than a hand.*
- **Light guests.** The two and staff you talk to are full bodies; everybody else is one mesh of 1,500 triangles: `buildLight`, chosen by `Crowd` in `placesPeople.ts`. *More than three people in a place.*
- **Steps of quality.** The picture watches its own frame time and goes down or up one step (shadow size, sharpness): `steps` in `stage.ts`. *Don't add a switch in the settings.*
- **Lamps without lights.** Glowing material and a soft patch on the floor in place of real lights: `HomeLamps` in `lamps.ts`, `EVENING` in `placesNight.ts`. *Every lamp.*
- **Work it out before, not on the phone.** `furnishMoves.ts` is a table a program made, with a fingerprint per piece; if the piece changed, the home works it out itself. *Slow sums whose result fits in a table.*
- **Draw only what is in view, plus a margin.** Of all houses only the one somebody is watched in stands open; the others are closed outsides of one mesh each. The home is neither drawn nor worked out while they are out: `showArea` in `House3D.tsx`.

## Building
- **Models come from generator software, code does the rest.** A generated person of 200,000 triangles walks, sits and sleeps in our home with 12,000 and 0.4 MB after one command: `node tools/xj.mjs bind`. Never fit a model by hand: improve the general rule in `tools/lib/figure/`, the next figure profits. *Every person, animal, piece of furniture, car, building.*
- **One kit for small props.** `mat`, `rbox`, `cyl`, `sph`, `put` and the palette `C` in `parts/shared/kit.ts`. *A cup, a sign, a towel.*
- **Furniture brings its own places.** `anchors` of a `Piece` say where to sit, stand and lie. Move the sofa in `furnishTable.ts` and everybody follows. *Every piece somebody uses.*
- **Tables in place of special cases.** `PIECES`, `ROWS`, `USED_FOR`, `VISIT`, `BASE_WARDROBE`: a new thing is a new row. *If you are about to write `if (id === …)`, look for the table.*
- **Types as a to-do list.** Tables are `Record<PlaceId, …>` or `Record<DeedId, …>`: add the id and `types` names every table that misses it. *New tables too.*

## Behaviour
- **Names travel, numbers stay.** App says "`shu` reads at `roundSofa`", `World.resolve` in `actors.ts` knows where that is now. *Never pass coordinates from App.*
- **One body each.** `PersonActor` is created once per person and only gets new goals: `Actors.setScene`. *Never build a second figure, also not for a photo or a shop.*
- **Fetch, use, put away.** Errands before the act: `first`, `take`, `brew` in `scenes.ts`; outside `first` of a `Script`. *Whenever something is in a hand.*
- **Hands ask for the real point.** `hand` or the piece's `HANDS` give the target, `CONTACT` the second of touching, so that the door opens when the hand is there. *Doors, buttons, taps.*
- **Both in time.** `until` with `together` in `placesGym.ts` waits for the other one instead of guessing seconds. *High five, toast, photo.*
- **An act has an end.** One table `LASTS` in `once.ts` says how long; then the hands are empty and something quiet follows. *Never a loop, never a timer of your own.*
- **A way is a list of legs.** Indoors, door, street, door, indoors; each leg has its own floor to walk on, nobody is moved between them: `journey.ts`; the streets and doors as numbers: `town/plan.ts`. *Never set a position; check with `walk`.*

## Seeing it
- **Try directions, take the best.** `bestYaw` in `viewpoint.ts` gives points for faces, for what is in the way and for staying near the present view. *Never set a fixed camera for an act.*
- **Make room.** `Clearing` in `clearing.ts` lets walls and furniture in front of the people melt; mark single things with `melts` or `stays`. *When something hides them.*
- **Generous taps.** `createTaps` in `taps.ts` gives small things a bigger box and takes the nearest sensible one. *Everything tappable under 0.3 in size.*
- **Same icon, same word everywhere.** `iconPath` in `buttonIcons.ts` finds the icon by the label. *Every new label.*

## Checking
- **Read the act, don't film it.** `act` prints a timeline in ten seconds, a picture takes thirty and shows one moment. *First `act`, then one picture.*
- **The guide is checked like code.** `guide` fails if a name in these pages is gone. *Every round.*
