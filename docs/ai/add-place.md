# A new place to go out to

Building and furniture are generated ([add-model.md](add-model.md)); the code gives them floor, spots, people and things to do. The biggest of the usual wishes: a building, its people, five to eight things to do. Copy the shape of `parts/shops/place.ts` (one file, simple) and not of the clinic.

`node tools/xj.mjs types` is your list: after step 1 it names every table that still misses the place.

1. `sceneTypes.ts`: the id in `PlaceId`.
2. `parts/<id>/place.ts`: a generator that `yield`s every few milliseconds, so that the street doesn't stop while it is built, and returns a `RawPlace` (`placesTypes.ts`): `group`, `size`, `obstacles` (centre x, z, width, depth), `spots`, `people`, `update?`. Own axes, origin in the middle of the floor, entrance towards +z, walls low in front (`SIZE.wallCutH`) and full only at the back. Join what stands still. No real lights.
3. `scenes.ts`, `OUTINGS`: button and "在…". `buttonIcons.ts`, `USED_FOR`: its icon.
4. `placeActs.ts`, `ROWS`: what there is to do. The first row is what happens on arrival, the last one is `entry`. See [add-act-outside.md](add-act-outside.md).
5. `town/plan.ts`, `PLACE_ORIGIN`: where it stands. In the town: `TownPlace`, `ENTRY` (the door: middle, width, wall line, first free floor inside and outside), `FOOT` (its plot), all doors to the south, plots don't touch, the pavement in front belongs to one of `STREETS`, and its closed outside in `town/outsides.ts`: a line with `plainHouse` in `town/outside/plain.ts` (name, size, colours) is enough. Behind the home: `BACK_WAY` leads there. They walk there by themselves then. Without a street: a corner beyond x = 1000, the picture fades over.
   `places.ts`: `SOURCE`, `VIEW` (first view), `CAST` (who stands where, by number in `people`), maybe `LOOK`.
6. `placesNight.ts`, `EVENING`: how bright its lamps are.
7. `placesLive.ts`: `taps`, `scripts`, `tick` in `newPlaceExtras`, or an own `places<Name>.ts` and a line in `LIFE`.
8. `app/homeConstants.ts`: `PLACE_TINT`; `app/hooks/outingHelpers.ts` & `app/hooks/useOuting.ts`: the line said and the money in `goOut`, the panel that opens; `app/checkinSpots.ts`: a name for the photo in `CHECKIN`.
9. `social.ts`: everybody in `CAST` can be talked to; the contact is `npc("<id>", …, number in CAST, …)`.

Budget: about 60 draw calls and 150,000 triangles for the whole place with its people; background people from `buildLight` (`placesPeople.ts` does that).

Traps: spots closer than 0.6 to each other; an approach inside a wall; a sign or roof that hides the people from the usual camera (from the south, above); a door narrower than 1.0.

## Check
```
node tools/xj.mjs types                          # no table forgotten
node tools/xj.mjs map <id>                       # the entrance is open, spots are on free floor
node tools/xj.mjs walk <id>                      # there and home again, through both doors
node tools/xj.mjs act <id>/<step>                # every step
node tools/xj.mjs look "出門><label>@10" --out new.png        and once more with --at "sat 20:00"
```
