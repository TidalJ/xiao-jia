# A new movement of the body (`PersonAction`)

First look through the list in `parts/characters/types.ts`: there are about 85, and most wishes are two of them one after the other with a `hand` and a `look`. A new one costs an hour of looking at pictures.

1. `parts/characters/types.ts`: the name in `PersonAction`; if the hand touches something, the second at which it does in `CONTACT`.
2. `parts/characters/acts.ts`: the name in `LATER`, and a `case` in `laterAct`. It is called every frame and only fills in what the body should do; no `new` in it.
```ts from=parts/characters/acts.ts
case "callCat": {
  // down low, hand held out, fingers wriggle, "libie~"
```
   - `u` = seconds since it began, `t` = time, `I` = intensity, `R` = the point to touch in body space (only when `at` is true).
   - `ad[…]` leans and turns the trunk and head, `A.w[0|1]` how much the left or right hand takes part, `A.hand(side, space, x, y, z, …)` where the hand goes and how it is turned. `side` 1 = left, -1 = right, x is given outward.
   - Come in softly: `sm(0, 0.4, u)`; do one thing and hold: `hold(u, a, b, c, d)`. Copy the case that is nearest to yours and change numbers.
3. A thing in the hand: `MOUNTS` in `parts/characters/motion.ts` (`PropId` from `props.ts`). If it can also be carried around: `CARRY` there.
4. If the hand must be at something: the name in `TOUCHES` of `actors.ts` (nobody does it in the air then) and its seconds in `VISIT_FOR`.
5. Done with the other one: `JOINT` in `actors.ts` and `PAIR` in `motion.ts`.
6. Use it: a deed in a script ([add-act-outside.md](add-act-outside.md)) or a lane ([add-act-home.md](add-act-home.md)).

Traps: hands go through the belly unless z stays above about 0.2 at chest height. It must look right standing and sitting (`seated`), for both bodies (`M.kind`). The first and the last frame are the relaxed pose.

## Check
`act` for the reach, then three pictures at different seconds: `look "…@10"`, `"…@11"`, `"…@12"`. Look at the hands.
