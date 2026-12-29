# How the app should feel

Natural, like Animal Crossing and The Sims, on a phone in one hand. When a wish leaves something open, decide by this page.

## Doing things
| Rule | Good | Bad |
|---|---|---|
| Every act happens at its real object. | 量血壓: sits down at the desk, the cuff is on the arm, the doctor presses the button of the monitor | stands in the room and moves an arm in the air |
| They walk there. Nobody is put somewhere at once. | gets up, walks round the table, sits down on the sofa | tap, and they are on the sofa |
| An act is done once and ends. Hands are empty then, they look at each other, something quiet follows. | brushes teeth for 14 s, rinses, puts the brush back | brushes for ever until the next tap |
| What is used is fetched first and put away after. | takes the cup from the shelf, pours, drinks, puts it down | a cup appears in the hand |
| Two people do things with each other. | one talks, the other looks at the speaker and nods; then the other way round | both talk at the same time into the room |
| One can do it alone. | the partner's part is left out (`when: () => !alone(i)`) | waves at somebody who is at work |
| There is one 小團, one 小鼠, one libie. | he is at the office, so his side of the bed is empty | a second one stays at home |
| Hands reach the thing: closer than 18 cm at the moment of touching. | a spot 0.4 in front of the shelf | a spot in the middle of the aisle and `hand` 1.2 m away |
| Clothes fit the act. | pyjamas in bed, swimwear only at the pool and the beach | swimwear in the clothes shop |

## Tapping
| Rule | Good | Bad |
|---|---|---|
| Tap the thing itself: people, the cat, doors, furniture. | tap the washing machine, she loads it | a button 洗衣服 in a list and nothing at the machine |
| One sensible use: do it at once. Two to four: a small bubble at the thing. | cat: 摸摸、梳毛、逗貓棒 | a full page opens for one choice |
| Three buttons at the bottom, never a fourth. | a new act goes on its thing and into one page of 做事 | a fourth button 運動 |
| Nothing nested: one sheet, then it happens. | 出門 → 公園 | 出門 → 戶外 → 公園 → 確定 |
| At most eight choices on a page, each with its own icon and 2 to 5 characters. | 盪鞦韆 with a swing | 「一起去盪鞦韆玩一下」 with a star |
| A tap is answered within the same moment: they turn, a line shows. | "去盪鞦韆啦" and they start walking | nothing visible until they arrive |
| Thumb size: 44 px high at least, nothing under the bottom edge of the phone. | `Pick`, `ListRow`, `MainButton` from `HomeUI.tsx` | an own button of 28 px |

## Words
| Rule | Good | Bad |
|---|---|---|
| Traditional Chinese, warm and short, as the two would say it. | 坐在大樹下乘涼 | 系統正在執行休息動作 |
| Say what happens, not how the app works. | 今天沒有新的菜譜 | 資料載入失敗 (404) |
| Only the names 小團, 小鼠, libie. | 小鼠去做瑜伽 | a real name |

## Looks
| Rule | Good | Bad |
|---|---|---|
| One style for all generated models: rounded, soft, warm light colours, the face of 小鼠 as the measure. | 小團 generated with the same software and the same style words as 小鼠 | one figure like a film, the other like a wooden toy |
| Generated for this home, never from a model library. | a sofa made from our own description | a sofa from a free collection |
| Small things make a room lived in; nothing stands in the way. | a book on the arm of the chair | a plant in the door |
| Faces are to be seen. | seat turned a little to the viewer | both sit with their backs to the camera |
| Quiet: at most one thing in the picture that calls for attention. | steam over one cup | everything sparkles |

## Changing it
| Rule | Good | Bad |
|---|---|---|
| Change the rule, not each case. | one entry in a table that all acts read | the same number in forty acts |
| Use what is there. | a third row in `CLOTHING_SHOP` | a copy of the shop panel with other words |
| Keep to the wish. | the swing, and only the swing | "while I was there I also rebuilt the slide" |
| A phone draws it. | joined shapes, 60 draw calls for a place | 300 single meshes, real lamps with shadows |
