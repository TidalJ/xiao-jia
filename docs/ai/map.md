# Every file in one line

All under `client/src/`. The second half is written by `node tools/xj.mjs guide --write` from the first comment of each file.

## The app
| File | What it does |
|---|---|
| `main.tsx` | start |
| `App.tsx` | the state of the game, timetable, sheets, `RUN`, `goOut`, `doThere`, money |
| `HomeUI.tsx` | bars, sheets, buttons, bubble, rows; `HOME_VERSION` |
| `theme.css` | colours, letters, spacing |
| `buttonIcons.ts` | which icon belongs to which label |
| `interact.ts` | what a tap offers; deeds, visits, the 做事 sheet |
| `api.ts` | calls to the server. Don't edit |
| `globals.d.ts` | types of what is imported as a file |
| `perf.ts` | times of the first loading |
| `capture.ts` | stands still for screenshot tools (`?inspect=1`) |
| `sound.ts` | ringing, voices, sounds of the TV |

## Phone, shops, stories
| File | What it does |
|---|---|
| `WeChat.tsx` | the phone: chats, calls, moments |
| `social.ts` | family, friends and staff, and what they say |
| `SyncPanels.tsx` | calendar, recipes, game deals: what comes from the server |
| `photos.tsx` | albums and photos drawn in code |
| `xhs.ts` | the 小紅書 account |
| `wardrobe.ts` | clothes and jewellery: owned, in the shops, how a combination looks |
| `wallet.ts` | income and expenses |
| `estate.ts` | houses for sale |
| `vehicles.ts` | cars and e-bikes of the 車行 |
| `garden.ts` | 後花園: seeds, how plants grow, harvest, chickens |
| `travel.ts` | trips: what to do, food, souvenirs |
| `babyshop.ts` | 母嬰店: pregnancy clothes, baby things |
| `rental.ts` | 二樓出租: rooms, who applies, lease, rent, tenants |
| `yuesao.ts` | the 月嫂: who applies, the questions, what she does |
| `tcm.ts` | patients of 中醫院 and how their treatment goes on |
| `pregnancy.ts` | the pregnancy story |
| `romance.ts` | loves of the grown child |
| `tv.ts` | channels and their pictures |
| `screens.ts` | what computers, scales, menus and labels show |

## Who is where and does what
| File | What it does |
|---|---|
| `sceneTypes.ts` | names shared by all: places, spots, what a scene is |
| `scenes.ts` | situation → scene: who is at which spot, what is fetched; timetable, cooking, care, solo acts |
| `once.ts` | how long each thing lasts, who is done with what |
| `app/useOnce.ts`, `app/useOnceFlow.ts` | what `App.tsx` does when something is over |
| `actors.ts` | the two persons and the cat in 3D: spots → numbers, walking, doors, arriving, acting |
| `catActor.ts` | libie by herself |
| `mover.ts` | one body on its way: speed, turning, making room for others |
| `nav.ts` | the grid of free floor and the shortest way on it |
| `live.ts` | points that move: beside the cat, in front of the other one, half way |
| `robot.ts` | the robot vacuum |

## The 3D view
| File | What it does |
|---|---|
| `House3D.tsx` | puts it all on the canvas: loading in stages, the loop, taps, changing the place |
| `stage.ts` | renderer, sun, sky, shadow, steps of quality |
| `camera.ts` | the only thing that moves the camera |
| `viewpoint.ts` | finds the best direction to look from |
| `clearing.ts` | walls and furniture in front of people melt away |
| `gestures.ts` | finger and mouse: tap or camera |
| `taps.ts` | what is under the finger |
| `labels.ts` | names over heads and at things |
| `lamps.ts` | lamps of the home |
| `surfaces.ts` | patterns, textures, soft shadows on the floor |

## The home
| File | What it does |
|---|---|
| `plan.ts` | floor plan: rooms, walls, doors, windows |
| `shell.ts`, `shellFloors.ts`, `shellMesh.ts`, `shellGarden.ts` | walls and doors, floors, their meshes, the garden |
| `furnishTable.ts` | which piece stands where |
| `furnishHands.ts` | where people stand to use a piece and where the hand goes |
| `furnish.ts` | builds all pieces from the table |
| `furnishWalls.ts` | wall panels and what hangs there |
| `furnishMerge.ts` | joins a room into few meshes |
| `furnishMoves.ts` | made by a program: what moves in each piece. Not by hand |
| `homeState.ts` | opens, lights, runs, fills and empties the things in the home |
| `towelStand.ts` | example |

## The places outside
| File | What it does |
|---|---|
| `journey.ts` | the way out and home: doors, pavement, whose floor |
| `town/` | streets, closed houses, doors; `plan.ts` |
| `placeActs.ts` | what there is to do, for all places |
| `places.ts` | builds a place, first view, its people; keeps a few in memory |
| `placesTypes.ts` | the types: place, script, stop, deed |
| `placesRounds.ts` | plays a script |
| `placesLive.ts` | which file gives life to which place; the newer places |
| `placesKit.ts` | small helpers for scripts and machines |
| `placesPeople.ts` | staff and guests: full or light, what they do |
| `placesJoin.ts` | joins a place into few meshes |
| `placesNight.ts` | lamps in the evening |
| `placesGym.ts`, `placesPark.ts`, `placesPool.ts`, `placesMarket.ts` | scripts, machines and taps of 健身房, 公園, 游泳, 超市 |
| `placesBeach.ts`, `placesBeachActs.ts` | 海灘: taps and moving things, scripts |
| `placesClinic.ts`, `placesClinicActs.ts` | 醫務所: building and staff, scripts |
| `placesOffice.ts`, `placesOfficeActs.ts` | 上班: machines and colleagues, scripts |

## Parts: shapes, one folder per room or place
<!-- written by the tool: start -->
### `parts/babyshop/`
- `place.ts`: 母嬰店 — maternity clothes on rails (wide-belly dresses), tiny baby onesies, milk bottles with teats, formula cans with labels, …

### `parts/beach/`
- `bake.ts`: Fewer draw calls
- `campfire.ts`: Beach place
- `clouds.ts`: Puffy toy clouds for the sky over the sea
- `gear.ts`: Beach gear for 小團 & 小鼠's beach place
- `handy.ts`: The small things of the beach that go from hand to hand
- `life.ts`: The living and moving things of the beach
- `lighthouse.ts`: The landmark of the beach
- `palms.ts`: Palms, young palms and dune grass for the beach place
- `photo.ts`: Beach place
- `place.ts`: The travel spot
- `sea.ts`: The ground of the beach
- `stall.ts`: Beach stall, surf rack, signpost and entrance gate

### `parts/car/`
- `carModel.ts`: Vehicle models

### `parts/carshop/`
- `place.ts`: 車行 — a bright showroom

### `parts/characters/`
- `acts.ts`: The later actions
- `baby.ts`: The newborn baby, one model everywhere
- `body.ts`: The bare body in its resting pose
- `extras.ts`: Background people for the outing places and the park, on the same skeleton, poses and actions as 小團 and 小鼠
- `figure.ts`: Generated people
- `figureFace.ts`: What the painted face of a generated figure can do
- `figureWear.ts`: The drawn clothes, hats and effects on a generated figure
- `head.ts`: Heads
- `idle.ts`: What somebody does with nothing to do, and the small life under anything that takes long
- `index.ts`: Everything the game needs from the characters
- `libie.ts`: libie
- `light.ts`: Light background people
- `motion.ts`: How a person moves
- `near.ts`: Who is near whom
- `outfits.ts`: Clothes
- `people.ts`: 小團 and 小鼠 (and anyone else on the same skeleton)
- `props.ts`: Things people hold
- `sdf.ts`: Soft shapes from code
- `skeleton.ts`: One jointed skeleton per person
- `types.ts`: Interface of the character module

### `parts/clinic/`
- `ambulance.ts`: Clinic
- `bake.ts`: Fewer draw calls
- `consult.ts`: Consultation room 問診房
- `extras.ts`: What makes the big rooms feel lived in without standing in the way
- `fit.ts`: As many steps as a round edge needs and no more
- `people.ts`: The clinic's staff and visitors on the skeleton of the characters module
- `peoplewear.ts`: Faces, hair and clothes of the clinic's people
- `place.ts`: The finished clinic
- `plan.ts`: The clinic's floor plan as numbers
- `reception.ts`: Clinic reception
- `rest.ts`: Clinic, water and rest corner 飲水休息區
- `script.ts`: What the people and vehicles of the clinic do, as pure functions of time
- `shell.ts`: The clinic building without furniture
- `street.ts`: Clinic, outside
- `thin.ts`: Takes points out of a shape where nobody can tell
- `waiting.ts`: Clinic, lobby pieces
- `ward.ts`: Ward 病床房
- `wardextras.ts`: 病床房 extras
- `washroom.ts`: Clinic toilets 廁所

### `parts/doors-windows/`
- `doors.ts`: Every door of the home
- `index.ts`: index
- `windows.ts`: Windows, curtains, the glass wall to the balcony, skirting, wall caps and the balcony railing

### `parts/effects/`
- `effects.ts`: Small effects for the whole home

### `parts/estate/`
- `place.ts`: 地產商 — a real-estate office with a real show home beside it
- `styles.ts`: Decoration styles for the estate show home

### `parts/garden/`
- `ground.ts`: The ground around the house
- `place.ts`: 後花園 — behind the house
- `plants.ts`: Garden plants round the house

### `parts/gym/`
- `dumbbells.ts`: Free weights
- `extras.ts`: Supporting pieces of the gym
- `merge.ts`: Final merge of a finished place, in small slices so that a phone never freezes
- `mirror.ts`: The mirror wall
- `motions.ts`: How a body moves on each gym machine
- `place.ts`: The finished gym
- `shell.ts`: The gym's building
- `spinbike.ts`: The gym's spin bike ("動感單車")
- `treadmill.ts`: Treadmill, 跑步機
- `yoga.ts`: The yoga corner of the gym

### `parts/hospital/`
- `place.ts`: 醫院 — a real hospital for 小鼠's pregnancy journey

### `parts/icons/`
- `icons.ts`: Line icons of the home, drawn from scratch for this game

### `parts/living-kitchen/`
- `appliances.ts`: Kitchen appliances
- `bake.ts`: Fewer draw calls
- `contact.ts`: Soft dark patches on the floor under furniture
- `counters.ts`: Kitchen cabinetry
- `dining.ts`: Dining
- `food.ts`: Food and cookware for the seven cooking steps
- `fx.ts`: Small moving effects
- `index.ts`: Living room and kitchen
- `lite.ts`: The kit's shapes with as many segments as their size deserves
- `living.ts`: 客廳
- `sofa.ts`: 大沙發
- `soft.ts`: Soft shapes shared by the living-room and kitchen pieces

### `parts/market/`
- `bake.ts`: Draw-call saver for a finished place
- `bakery.ts`: Bakery corner of the supermarket
- `bits.ts`: Small helpers every supermarket file shares
- `cart.ts`: Shopping trolley, nested trolley row and hand baskets for the supermarket
- `checkout.ts`: Checkout with a running belt, till, lane lamp and packing shelf, the shop's paper bags and the coin for its sign
- `chilled.ts`: Chilled meat and seafood
- `nav.ts`: Walking in the shop
- `place.ts`: The finished supermarket
- `produce.ts`: Fruit and vegetables
- `seen.ts`: Made by dev/seen.mjs
- `shell.ts`: The supermarket's building shell
- `snacks.ts`: Packaged goods, the snack island and the drinks fridge

### `parts/master-suite/`
- `bath.ts`: Master bath, wet pieces
- `bedroom.ts`: Master bedroom
- `dressing.ts`: What turns three big floors into rooms
- `index.ts`: index
- `shapes.ts`: Soft shapes for the master suite
- `vanity.ts`: Washing corner of the master bathroom
- `wardrobe.ts`: Walk-in wardrobe

### `parts/night/`
- `lights.ts`: Small night lights in the home's toy style
- `night.ts`: Night light for the home and all outing places, made for a phone

### `parts/office/`
- `bins.ts`: 回收桶
- `chair.ts`: Office chair on castors
- `coffee.ts`: Espresso machine with a built-in grinder, for the pantry counter
- `colleagues.ts`: The twelve colleagues
- `counter-bits.ts`: Shapes shared by the built-in part of the office pantry (counter, sink, microwave)
- `counter.ts`: Office pantry
- `decor.ts`: Wall and floor dressing of the office
- `desk.ts`: Desks where people write code
- `fridge.ts`: 公司冰箱
- `fuse.ts`: Few draws for a full office
- `kettle.ts`: Electric gooseneck kettle on its base, for the pantry counter
- `lod.ts`: The shared kit with one difference
- `lunch-shapes.ts`: Shapes shared by the pantry's eating corner (lunch.ts, water.ts, bins.ts)
- `lunch.ts`: The eating corner of the office pantry
- `meeting.ts`: Glass-walled meeting room
- `microwave.ts`: Pantry microwave with a lunch box on its turntable
- `place.ts`: 小團's IT company, laid out
- `plants.ts`: Office plants
- `shell.ts`: The building of the office
- `sink.ts`: Pantry sink, dropped into the hole of counter.ts
- `snacks.ts`: 公司零食櫃
- `tallkit.ts`: Shapes shared by the two tall pantry pieces (fridge.ts, snacks.ts)
- `tea.ts`: Tea chest with four sorts of sachets and a glass of tea in front of it
- `util.ts`: Helpers of the office part, on top of ../shared/kit
- `vapor.ts`: Soft steam
- `water.ts`: 飲水機
- `whiteboard.ts`: Back wall of the meeting room

### `parts/other-rooms/`
- `balcony.ts`: Balcony
- `cat.ts`: libie's corner
- `entrance.ts`: 玄關 entrance hall
- `fitness.ts`: Fitness corner of the leisure room
- `guest.ts`: 客房 guest room
- `guestBath.ts`: 客廁 guest bathroom
- `guestDesk.ts`: 書桌電腦
- `guestWardrobe.ts`: 客房衣櫃
- `index.ts`: Every piece of the "other rooms" part, in one import
- `laundry.ts`: Laundry corner
- `leisure.ts`: 休閒室 leisure room
- `roundSofa.ts`: 大圓真皮轉椅
- `sale.ts`: 休閒室 sale corner
- `soft.ts`: Re-exported from plants-decor/soft.ts to eliminate duplicate cloth geometry code
- `wellness.ts`: Wellness things

### `parts/park/`
- `cart.ts`: The snack cart
- `decor.ts`: Small architecture for outdoor places
- `film.ts`: 《紙船夜航》
- `ground.ts`: Ground for outdoor places
- `merge.ts`: Fewer, lighter meshes for a finished place
- `nature.ts`: Plants of the park
- `place.ts`: The park, laid out
- `round.ts`: Going down the slide, once each
- `screen.ts`: The open-air cinema
- `seats.ts`: Places to sit in the park
- `seesaw.ts`: The seesaw
- `slide.ts`: Slide with a small play tower
- `swing.ts`: The garden swing
- `types.ts`: Shared shapes for the park

### `parts/plants-decor/`
- `decor.ts`: Small decor and soft things for the bigger rooms
- `fillers-bath.ts`: Larger pieces for the guest bath
- `fillers-extra.ts`: Four more pieces
- `fillers-kit.ts`: Low-triangle shapes for the "fillers" pieces
- `fillers-leisure.ts`: Two long pieces for the leisure room wall
- `fillers-room.ts`: Larger pieces for the guest room, hall and other rooms
- `fillers.ts`: fillers
- `index.ts`: Plants, wall decor, small decor and extra furniture
- `plants.ts`: House plants with real leaf shapes, for the bigger rooms
- `soft.ts`: Extra shape helpers for the "other rooms" part
- `walls.ts`: Wall decor

### `parts/pool/`
- `deck.ts`: Everything that stands on the pool deck
- `dims.ts`: The pool's fixed measurements
- `facade.ts`: Swimming pool
- `guard.ts`: Swimming pool
- `people.ts`: The people of the pool
- `place.ts`: The swimming pool, finished and laid out
- `swim.ts`: How people move in the pool
- `water.ts`: The water

### `parts/shared/`
- `cc0.ts`: Public-domain (CC0) models by Kay Lousberg, KayKit Furniture Bits 1.0 and Restaurant Bits 1.0
- `kit.ts`: Shared kit for every furniture / object / character module of 小團 & 小鼠's home
- `signage.ts`: ------------------------------------------------------------------

### `parts/shops/`
- `place.ts`: 衣服店 and 首飾店 — two little shops, same shell

### `parts/tcm/`
- `place.ts`: 中醫院 — its own building, not a corner of the clinic

### `parts/travel/`
- `destinations.ts`: The six travel destinations beyond the beach — 山裡 / 溫泉 / 古鎮 / 城市 / 農場 / 島嶼 — each its own little scene
- `sceneKit.ts`: Shared dressing for the travel destinations, the car showroom and the back garden

### `parts/upstairs/`
- `place.ts`: 二樓出租層 — a whole furnished floor over the home
<!-- written by the tool: end -->
