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

## Make it small (furniture, or to look at a file)
```
node tools/xj.mjs model in.glb out.glb                                   # 20,000 triangles, 0.1 to 0.4 MB
node tools/xj.mjs model sofa.glb out.glb --triangles 4000 --texture 512  # furniture
```
It says what is wrong with the file. Look at front, side and back before and after; below 10,000 triangles coats and hair get dents.

## A person: one command
```
node tools/xj.mjs bind in.glb /tmp/tuan.glb --as tuan                 # try it: finds the joints, 10 s
node tools/xj.mjs poses /tmp/tuan.glb --as tuan --out sheet.png       # 30 poses on one picture: look at it
node tools/xj.mjs bind in.glb /tmp/tuan.glb --as tuan --use yes       # into the app: client/src/models/tuan.glb.txt
node tools/xj.mjs bind coat.glb /tmp/coat.glb --as shu --outfit outing --use yes   # the body of a second outfit
```
For a second outfit generate the same person in other clothes, without a hat: only the body is taken, the head stays that of the first file.
`in.glb` is the file from the generator or the one made small, both work (don't go below 60,000 triangles before binding). No code to write: the app takes the figure as soon as the file isn't empty. If it says a fault, generate again rather than repair:

| It says | Means |
|---|---|
| the legs are not apart, the arm lies on the body | generate again with the pose of the table above |
| one mesh with one colour texture | export as one GLB with texture, without its own skeleton |
| the hair is grown onto the shoulders | works, but hair at the back doesn't turn with the head |
| no open eyes found | `--marks marks.json` with `{"eyes":[{"x":0.07,"y":1.12,"w":0.034,"h":0.02},{"x":-0.07, …}],"mouth":{"x":0,"y":1.02}}`, metres in our home |

In the sheet look at: hands with the thumb in front, cuffs, armpits in `cheer`, knees in `sit side` and `crouch`, the neck, lids that cover the eyes in `asleep`, hats.

### How it works
1. `tools/lib/figure/marks.mjs` finds crotch, throat, shoulders, wrists and thumbs by cutting the body into slices.
2. `tools/lib/figure/fit.mjs` moves the shape limb by limb onto the bones of `parts/characters/skeleton.ts`, turns the palms to the body, then works out which bones move which point. The bones never change, so every movement fits.
3. `tools/lib/figure/face.mjs` finds eyes, mouth and skin colour in the picture and makes lids and a sheet mask. Corners of the mouth and brows may move.
4. `tools/lib/figure/mesh.mjs` thins out **after** binding and keeps points where it bends: thinned before, knees break. `tools/lib/figure/atlas.mjs` sorts the texture by colour: unsorted, light lines show in dark hair from afar.

### In the app (`parts/characters/`)
- `figure.ts` reads the file once. It is text (base64), so it travels with the code; no request, no decoder. Can't it be read, the drawn figure stays.
- `figureFace.ts` plays the face, `figureWear.ts` fits drawn hats, skin colour and effects to the new head.
- The whole generated body is worn as `home`, and as `outing` once that file isn't empty, as long as no exact wardrobe pieces (`look`) are chosen. All other clothes are the drawn bodies with the generated head. More outfits: `SEWN` in `figure.ts`.

### Not done
- libie: her bones are in `parts/characters/libie.ts`, `bind` only knows people.
- Shoes of a generated body stay on in bed and on the round sofa (in pajamas they come off as before).

## Furniture
Made small as above; how it stands in `furnishTable.ts` and brings its `anchors` is written here with the first piece.
