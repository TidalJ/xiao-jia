---
name: xiao-jia
description: Work on 小家 (xiao-jia), the 3D home for the phone made with React and three.js. Use for any question about or change to this repository - a new action, place, button, piece of clothing or furniture, a movement, a bug, speed, or finding out where something happens in the code.
---
Everything is in the repository, nothing is repeated here.

1. Read `AGENTS.md` in the main folder first: the rules, the commands, the way from a tap to the picture, the table "Where things are".
2. Open the one recipe that fits: `docs/ai/add-act-outside.md`, `docs/ai/add-act-home.md`, `docs/ai/add-movement.md`, `docs/ai/add-clothes.md`, `docs/ai/add-furniture.md`, `docs/ai/add-place.md`, `docs/ai/add-model.md`, and only the files it names. Follow "Spend little" in `AGENTS.md`: search in long files, never read them through, start no helpers that read the code again.
3. Open questions of taste: `docs/ai/style.md`. Before inventing a solution: `docs/ai/design.md`. An unknown word: `docs/ai/names.md`. A file that is not in the table: `docs/ai/map.md`.
4. Finish with `node tools/xj.mjs act <what changed>`, one picture with `look`, and `node tools/xj.mjs check`.
5. At the end of the round, write down what the next one should know, take out what is no longer true.
