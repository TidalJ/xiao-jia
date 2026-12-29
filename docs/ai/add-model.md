# A generated model

People, animals, furniture, cars and buildings are made with generator software (Hunyuan 3D now), not written in code. Muse or the owner generates, Claude makes it small, binds and places it.

## What to generate
| | Must be so | Or else |
|---|---|---|
| Person | whole body with legs and shoes, standing straight, arms 45 degrees away from the body, legs apart, hands open and empty, calm face, mouth closed | crossed arms or half a body can't walk, sit or hold anything |
| libie | on four legs, tail away from the body | legs stick together when she walks |
| Clothes | grown onto the body: one model per person and outfit. First `home` and `outing` | the other three keep the old figure |
| Furniture | one file per piece, nothing on it, first pieces that don't open | doors and drawers are one lump and can't move |
| All | same software and same style words as 小鼠, even light, with textures, GLB, not reduced | two styles side by side |

## Make it small
```
node tools/xj.mjs model in.glb out.glb                                   # person, cat: 20,000 triangles, 0.1 to 0.4 MB
node tools/xj.mjs model sofa.glb out.glb --triangles 4000 --texture 512  # furniture
```
It says what is wrong with the file. Look at front, side and back before and after; below 10,000 triangles coats and hair get dents.

## Bind and place
**Not in the app yet.** The way for it, to be written here with real names once the first whole figure is in:
1. Bones: the names, rest pose and lengths in `parts/characters/skeleton.ts` (`JOINTS`, `DIMS`, `REST`) stay as they are, so that every movement in `motion.ts` and `acts.ts` goes on working. The model is fitted to the bones, not the other way round.
2. Face: one mesh, one texture. Blinking and a smile need extra textures for eyes and mouth.
3. The repository holds text only (`BINARY-FILES.md`); how GLB files reach the live app has to be agreed with the host before the first one goes in.

## Check
Triangles and size as above, the whole home still under 450,000 triangles, then walk, sit, lie, hold a cup: elbows, knees and shoulders without holes.
