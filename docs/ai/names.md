# What the words mean

## People and places
| Word | Means |
|---|---|
| `tuan`, `shu` | 小團 (he), 小鼠 (she). `Who` = one of the two. In lists he is 0, she is 1. |
| libie | the cat, always with a small l |
| `it` `clinic` `tcm` `market` | 上班 (IT office), 醫務所, 中醫院, 超市 |
| `pool` `gym` `travel` `play` | 游泳, 健身房, 海灘, 公園 |
| `clothing` `jewelry` `estate` `hospital` | 衣服店, 首飾店, 地產商, 醫院 (小鼠's pregnancy; not the clinic) |
| home rooms | `RoomId` in `plan.ts`; what they are called: `ROOM_LABEL` |
| the host | the service the live app runs in; its SDK is private, its server part is `server/` |

## Doing
| Word | Means | Where |
|---|---|---|
| target | what the finger hit: a person, the cat, a door, a piece, a step outside | `TapTarget` |
| deed | something that can be chosen by name at home, with label and icon | `DEEDS`, `DeedId` |
| visit | one person uses one piece for a moment | `Visit`, `VISIT` |
| wish | a line of the 做事 sheet | `WISHES` |
| activity | what the timetable has them do: sleep, work, eat … | `ActivityId` |
| `doing` | what was chosen for both, with its step | `Doing` in `scenes.ts` |
| solo | what was chosen for one of them | `SOLO` |
| `own` | the visit of one person that runs now, on top of everything else | `App.tsx` |
| step | outside: one row of things to do at a place. The game keeps its number. | `PLACE_ACTS` |
| action | one movement of the body: `read`, `wave`, `stir` | `PersonAction` |
| pose | how the body is held: stand, sit, lie … | `PersonPose` |
| script | outside: all that one person does for one step | `Script` |
| stop | a point of a script: walk there, then its deeds | `Stop` |
| deed (outside) | one action of a stop, with seconds, look, hand. Not the same as a deed at home. | `Deed` |
| errand | what is fetched or opened on the way to a spot | `first(…)` in `scenes.ts` |
| `alone` | the other one is not here; what takes two is left out | `alone` |

## Space
| Word | Means | Where |
|---|---|---|
| spot | a named point with a height, a facing and a way to get there. `"bed.tuan"`, `"item:sofa.use"`, `"place:gym.run-tuan"`. App and scenes only use names. | `SpotId`, `World.resolve` |
| anchor | the same, seen from the piece that owns it | `anchors` in `parts/shared/kit.ts` |
| piece, item | a piece of furniture and its id | `Piece`, `PLACES` |
| approach | where one stands before sitting or lying down | `approach` |
| facing, `ry` | direction in radians: 0 looks to +z (down the page, to the viewer), `PI / 2` to +x (right) | |
| area | where somebody is: home or one of the places | `AreaId` |
| units | a person is 1.41 high, so 1 is about 1.2 m; a hand reaches 0.6. What the tools call cm is 0.01 of these units. | `PERSON_H` |

## Picture
| Word | Means | Where |
|---|---|---|
| lane | the part of `sceneFor` that is responsible for one kind of situation | `scenes.ts` |
| scene | names only: who is at which spot and does what | `Scene3D` |
| `mv-…` | a child that moves; everything else of a piece is joined into one mesh | `mergeStatic` |
| to clear | walls and furniture between camera and people fade or go | `Clearing` |
| light people | guests of 1,500 triangles and one draw call | `buildLight` |
| freeze | stop updating what no longer moves | `freeze` in `placesKit.ts` |
| veil | the short white curtain: while loading, and on the way to places without a street (`isInTown` says no) | |
