import type { PersonAction } from "./parts/characters/types";

/* ------------------------------------------------------------------ */
/* Where people stand to use a piece, and where the hand goes there.   */
/* Everything is in the piece's own space (front = +z), so it moves    */
/* along with the furniture.                                           */
/* ------------------------------------------------------------------ */

/** More places at a piece, beside its own anchors (or instead of one with the same name): x, z, the point looked at, and "crouch" for low things. */
export type MoreDef = readonly [x: number, z: number, lookX: number, lookZ: number, pose?: "crouch"];
export const MORE: Record<string, Record<string, MoreDef>> = {
  /* bedroom */
  bed: {
    "care-neck": [1.52, -0.36, 1.0, -0.36], "care-back": [1.52, -0.24, 1.0, -0.24], "care-waist": [1.52, -0.06, 1.0, -0.06], "care-leg": [1.52, 0.3, 1.0, 0.3],
  },
  "cupping-stand": { use: [0.62, 0, 0, 0] },
  "nightstand-l": { use: [0, 0.68, 0, 0] },
  "nightstand-r": { use: [0, 0.68, 0, 0] },
  "wardrobe-tuan": { use: [0.5, 0.68, 0.46, 0] }, // clear of the leaves when they swing open
  "wardrobe-shu": { use: [0.5, 0.68, 0.46, 0] },
  "bookshelf-master": { "use-right": [0.32, 0.56, 0.32, 0] },
  "round-sofa-table": { use: [0.05, 0.6, 0, 0] },
  /* bath */
  "toilet-tuan": { lid: [0, 0.62, 0, 0] },
  "toilet-shu": { lid: [0, 0.62, 0, 0] },
  vanity: { "use-tuan": [-0.62, 0.56, -0.62, 0], "use-shu": [0.62, 0.56, 0.62, 0] },
  "bath-cabinet": { use: [0.12, 0.56, 0.1, 0] },
  shower: { open: [0.24, 1.14, 0.12, 0.8] },
  "towel-ladder": { use: [0, 0.6, 0, 0], "use-side": [0.62, 0.56, 0.2, 0] },
  "towel-stand": { use: [0, 0.45, 0, 0] },
  /* living room */
  "coffee-table": { serve: [-0.4, 0.8, 0.12, 0.12], "serve-back": [-0.8, -0.35, 0.1, 0] },
  "floor-lamp": { use: [-0.5, 0.04, 0, 0] },
  "reading-lamp": { use: [0, 0.5, 0, 0] }, // the sofa stands in front of it
  "side-table": { use: [0.1, 0.56, 0.05, 0] },
  "foot-basin-tuan": { use: [0, 0.62, 0, 0, "crouch"] },
  "foot-basin-shu": { use: [0.12, 0.62, 0, 0, "crouch"] },
  /* kitchen */
  fridge: { use: [-0.2, 0.72, -0.08, 0] },
  island: { use: [-0.3, 0.7, -0.28, 0] }, // a step back: the doors open towards them
  "kitchen-run": { "sink-use": [0.3, 0.56, 0.34, 0] },
  "drinks-cart": {
    use: [0, 0.57, 0, 0], "use-coffee": [0, 0.57, 0, 0], "use-kettle": [-0.5, 0.57, -0.5, 0], "use-milktea": [0.5, 0.57, 0.5, 0],
    "wait-left": [-1.12, 0.92, -0.1, 0.62], "wait-right": [1.12, 0.92, 0.1, 0.62],
    "sip-left": [-0.44, 1.2, 0.5, 1.12], "sip-right": [0.44, 1.2, -0.5, 1.12],
  },
  "shoe-cabinet": { use: [0, 0.58, 0, 0] },
  "coat-rack": { use: [0.2, 0.74, 0.215, 0] }, // the bag; the bench stands under it
  /* leisure room */
  "leisure-shelf": { "use-right": [0.32, 0.56, 0.32, 0] },
  "low-unit-lamp": { food: [0.92, 0.6, 0.92, 0, "crouch"] },
  "cat-toys": { use: [0, 0.55, 0, 0, "crouch"] },
  "food-bowls": { pour: [0.12, 0.52, -0.16, 0.02, "crouch"], "watch-left": [-0.95, 1.3, -0.2, 0.5], "watch-right": [0.72, 1.22, -0.18, 0.5, "crouch"] },
  "cat-tunnel": { "watch-front": [0.86, 0.6, 0.1, 0.9], "watch-back": [0.78, -0.3, 0.1, -0.7, "crouch"] },
  "scratch-tree": { "watch-near": [-1.12, 0.92, -0.28, 0.74, "crouch"], "watch-far": [-0.46, 1.62, -0.28, 0.74] },
  "dumbbell-rack": { "use-left": [-0.52, 0.52, -0.2, 0] },
  /* guest room */
  "guest-wardrobe": { use: [-0.24, 0.64, -0.12, 0] },
  /* balcony */
  "tea-table-1": { serve: [0, 0.54, 0, 0] },
  "planter-1": { use: [0, 0.45, 0, 0] },
  "planter-2": { use: [0, 0.45, 0, 0] },
  "balcony-tree": { use: [0, 0.6, 0, 0] },
};

/** Plants and lamps: where one stands to water them or to switch them on (x, z), looking at the middle. */
export const BESIDE: Record<string, readonly [x: number, z: number]> = {
  "bed-lamp-l": [0.1, 0.6], "bed-lamp-r": [0.1, 0.6], "plant-master": [0.06, 0.7], "round-sofa-lamp": [0.14, -0.48], "plant-master-2": [-0.51, -0.35], "plant-stand": [0, -0.5], "plant-wardrobe": [0.45, 0.09],
  "plant-bath-3": [0.49, 0.1], "plant-bath": [-0.07, -0.66], "plant-bath-2": [-0.02, 0.7],
  "plant-living": [-0.3, 0.45], "plant-living-3": [-0.43, 0.17], "side-table-lamp": [0, 0.5], "plant-reading": [-0.47, -0.27], "sideboard-lamp": [0.46, 0], "plant-living-2": [0.41, 0.08],
  "buffet-lamp": [0, -0.54], "plant-kitchen": [-0.01, 0.54], "plant-kitchen-2": [-0.29, 0.41], "plant-hall": [-0.53, -0.11],
  "leisure-lamp": [0, -0.42], "plant-leisure": [0, 0.5], "plant-leisure-2": [0.49, 0.1],
  "plant-guest": [0, 0.54], "guest-lamp": [0, 0.42], "plant-guest-2": [0.49, 0.1], "plant-guest-bath": [0, 0.62], "plant-guest-bath-2": [0, -0.58], "guest-plant-stand": [0.53, 0.11],
  "planter-3": [0, 0.45], "planter-4": [0, 0.45], "plant-balcony-1": [0, 0.54], "plant-balcony-2": [0, 0.58], "plant-balcony-3": [0, 0.62], "plant-balcony-4": [0, 0.54],
};

/** What a hand does at `item:<id>.use`, for whoever is sent there by a tap. (Chairs and beds need none.) */
export const ACTS: Record<string, PersonAction> = {
  "nightstand-l": "openDoor", "nightstand-r": "openDoor", "dresser-master": "openDoor", "guest-dresser": "openDoor", "dressing-island": "openDoor",
  "wardrobe-tuan": "openDoor", "wardrobe-shu": "openDoor", "guest-wardrobe": "openDoor", "shoe-cabinet": "openDoor",
  "bath-cabinet": "openDoor", "linen-cabinet": "openDoor", "guest-cabinet": "openDoor", fridge: "openDoor", microwave: "openDoor", "kitchen-run": "openDoor", buffet: "openDoor",
  island: "openDoor", "tv-stand": "openDoor", "cat-fountain": "callCat", "drying-rack": "hangLaundry", washer: "openDoor", "dirty-basket": "loadLaundry",
  vanity: "washHands", "guest-vanity": "washHands", "vanity-mirror": "mirror", "standing-mirror": "mirror", "mirror-hall": "mirror",
  "bookshelf-master": "read", bookshelf: "read", "leisure-shelf": "read", "towel-stand": "wipe", seasoning: "wipe",
  "drinks-cart": "press", "rice-cooker": "press", "cat-bed": "callCat", "cat-tunnel": "callCat", "scratch-tree": "callCat", "food-bowls": "feedCat", "litter-box": "scoopLitter",
};

export type HandDef = readonly [item: string, x: number, y: number, z: number];
type ByAction = Partial<Record<PersonAction | "*", HandDef>>;
/** The same for his place and hers. */
const both = (place: string, tuan: ByAction, shu: ByAction = tuan): Record<string, ByAction> => ({ [`${place}.tuan`]: tuan, [`${place}.shu`]: shu });
const item = (id: string, places: Record<string, ByAction>): Record<string, ByAction> =>
  Object.fromEntries(Object.entries(places).map(([name, by]) => [`item:${id}.${name}`, by]));
const any = (...at: HandDef): ByAction => ({ "*": at });

const POUR: HandDef = ["food-bowls", -0.15, 0.17, 0.1];
const CUPS: ByAction = { press: ["drinks-cart", 0, 1.05, 0.22], "*": ["drinks-cart", 0, 0.86, 0.26] };
const fridge = (side: number): ByAction => ({ openDoor: ["fridge", side * 0.36, 0.85, 0.35], "*": ["fridge", side * 0.16, 0.92, 0.31] });
const care = (z: number): ByAction => any("bed", 1.04, 0.73, z);
const books = (id: string, x = -0.62): ByAction => any(id, x, 0.82, 0.14);

export const HANDS: Record<string, ByAction> = {
  /* bedroom, wardrobe */
  ...both("cupping", {}, care(-0.24)),
  ...item("bed", { "care-neck": care(-0.46), "care-back": care(-0.27), "care-waist": care(-0.08), "care-leg": care(0.32) }),
  ...item("cupping-stand", { use: any("cupping-tray", 0, 0.12, 0.08) }),
  ...item("bookshelf-master", { use: books("bookshelf-master"), "use-right": books("bookshelf-master", 0.32) }),
  ...item("round-sofa-table", { use: any("round-sofa-table", 0, 0.5, 0.18) }),
  ...both("wardrobe", any("wardrobe-tuan", 0.6, 0.9, 0.27), any("wardrobe-shu", 0.6, 0.9, 0.27)),
  ...item("wardrobe-tuan", { use: any("wardrobe-tuan", 0.6, 0.9, 0.27) }),
  ...item("wardrobe-shu", { use: any("wardrobe-shu", 0.6, 0.9, 0.27) }),
  ...item("nightstand-l", { use: any("nightstand-l", 0, 0.35, 0.27) }),
  ...item("nightstand-r", { use: any("nightstand-r", 0, 0.35, 0.27) }),
  ...item("dresser-master", { use: any("dresser-master", -0.32, 0.6, 0.21) }),
  ...item("dressing-island", { use: any("dressing-island", -0.07, 0.7, -0.33) }),
  ...item("dirty-basket", { use: any("dirty-basket", 0, 0.56, 0.2) }),
  ...item("standing-mirror", { use: any("standing-mirror", 0.12, 1.0, 0.3) }),
  /* bath */
  ...both("vanity",
    { washHands: ["vanity", -0.62, 0.86, 0.14], washFace: ["vanity", -0.62, 0.84, 0.16], "*": ["vanity", -0.5, 0.89, 0.2] },
    { washHands: ["vanity", 0.62, 0.86, 0.14], washFace: ["vanity", 0.62, 0.84, 0.16], "*": ["vanity", 0.74, 0.89, 0.2] }),
  ...both("flush", any("toilet-tuan", 0, 0.45, 0.33), any("toilet-shu", 0, 0.45, 0.33)),
  ...item("linen-cabinet", { use: any("linen-cabinet", 0.08, 0.8, 0.19) }),
  ...item("bath-cabinet", { use: any("bath-cabinet", 0.1, 0.65, 0.18) }),
  ...item("shower", { open: any("shower", 0.1, 0.95, 0.84) }),
  ...item("towel-ladder", { use: any("towel-ladder", 0, 0.98, 0.16), "use-side": any("towel-ladder", 0.3, 0.9, 0.18) }),
  ...item("towel-stand", { use: any("towel-stand", 0, 0.98, 0.07) }),
  ...item("washer", { use: any("washer", 0, 0.55, 0.25) }),
  ...both("laundry",
    { press: ["washer", 0.2, 0.77, 0.35], loadLaundry: ["washer", 0, 0.44, 0.34], openDoor: ["washer", 0, 0.55, 0.25], "*": ["washer", 0, 0.46, 0.33] },
    { "*": ["washer", -0.3, 0.85, 0.28] }),
  ...both("hang", any("drying-rack", -0.36, 1.1, 0.2), any("drying-rack", 0.36, 1.1, 0.2)),
  /* living room */
  ...item("coffee-table", { serve: any("coffee-table", -0.15, 0.36, 0.46), "serve-back": any("coffee-table", -0.42, 0.41, -0.15) }),
  ...item("side-table", { use: any("side-table", 0.06, 0.45, 0.15) }),
  ...item("bookshelf", { use: any("bookshelf", 0, 0.87, 0.12) }),
  ...item("tv-stand", { use: any("tv-stand", 0, 0.4, 0.22) }),
  ...item("foot-basin-tuan", { use: any("foot-basin-tuan", 0, 0.26, 0.24) }),
  ...item("foot-basin-shu", { use: any("foot-basin-shu", 0.04, 0.26, 0.24) }),
  ...item("floor-lamp", { use: any("floor-lamp", -0.09, 0.85, 0.01) }),
  ...item("reading-lamp", { use: any("reading-lamp", 0, 1.1, 0.2) }),
  ...item("shoe-cabinet", { use: any("shoe-cabinet", 0, 0.9, 0.19) }),
  ...item("coat-rack", { use: any("coat-rack", 0.215, -0.16, 0.08) }),
  ...item("round-sofa-lamp", { use: any("round-sofa-lamp", 0.1, 1.1, -0.11) }),
  ...item("leisure-lamp", { use: any("leisure-lamp", 0.06, 1.1, -0.06) }),
  ...item("guest-lamp", { use: any("guest-lamp", 0.06, 1.1, 0.06) }),
  /* kitchen */
  ...item("island", { use: any("island", -0.3, 0.6, 0.29), "use-tuan": { wipe: ["island", -0.29, 0.8, 0.22], "*": ["island", -0.29, 0.6, 0.29] }, "use-shu": { wipe: ["island", 0.29, 0.8, 0.22], "*": ["island", 0.29, 0.6, 0.29] } }),
  ...both("sink",
    { washVeg: ["kitchen-run", 0.34, 0.76, 0.07], dishes: ["kitchen-run", 0.34, 0.76, 0.07], washHands: ["kitchen-run", 0.34, 0.76, 0.1], "*": ["kitchen-run", 0.34, 0.78, 0.29] },
    any("kitchen-run", 0.97, 0.79, 0.29)),
  ...both("board", { chop: ["chopping-board", 0, 0.05, 0.05], "*": ["chopping-board", 0.1, 0.06, 0.12] }, any("chopping-board", 0.25, 0.06, 0.23)),
  ...both("stove", { pickUp: ["pan", 0, 0.08, 0.1] }, any("rice-cooker", 0, 0.22, 0.14)),
  ...both("rice", { scoopRice: ["rice-cooker", 0, 0.22, 0], "*": ["rice-cooker", 0, 0.22, 0.14] }, any("rice-cooker", -0.2, 0.1, 0.2)),
  ...both("serve", any("dining-set", 0.38, 0.63, -0.4), any("dining-set", 0.38, 0.63, 0.4)),
  ...both("fridge", fridge(-1), fridge(1)),
  ...item("fridge", { use: fridge(-1) }),
  ...item("microwave", { use: any("microwave", 0.15, 0.15, 0.23) }),
  ...both("microwave", any("microwave", 0.15, 0.15, 0.23), any("microwave", 0.5, -0.03, 0.25)),
  ...both("drinks", any("drinks-cart", -0.33, 0.6, 0.26), any("drinks-cart", 0.33, 0.6, 0.26)),
  ...item("drinks-cart", {
    use: CUPS,
    "use-coffee": CUPS,
    "use-kettle": { press: ["drinks-cart", -0.5, 0.98, 0.14], "*": ["drinks-cart", -0.32, 0.86, 0.24] },
    "use-milktea": { press: ["drinks-cart", 0.42, 0.98, 0.12], "*": ["drinks-cart", 0.6, 0.86, 0.24] },
  }),
  ...item("rice-cooker", { use: { scoopRice: ["rice-cooker", 0, 0.22, 0], "*": ["rice-cooker", 0, 0.22, 0.14] } }),
  ...item("buffet", { "doors-use": { pickUp: ["buffet", -0.6, 0.55, 0.22], "*": ["buffet", -0.6, 0.6, 0.29] }, "drawers-use": any("buffet", 0, 0.6, 0.32) }),
  /* leisure room */
  ...item("leisure-shelf", { use: books("leisure-shelf"), "use-right": books("leisure-shelf", 0.32) }),
  ...item("low-unit-lamp", { food: any("low-unit-lamp", 0.88, 0.36, 0.22) }),
  ...item("cat-toys", { use: any("cat-toys", 0, 0.1, 0.1) }),
  ...item("food-bowls", { pour: any(...POUR) }),
  ...both("catScoop", any("litter-box", 0.32, 0.2, 0.05), {}),
  ...item("dumbbell-rack", { use: any("dumbbell-rack", 0.08, 0.52, 0.14), "use-left": any("dumbbell-rack", -0.3, 0.52, 0.18) }),
  ...item("hoop-stand", { use: any("hoop-stand", 0, 0.62, 0.16) }),
  /* guest room */
  ...both("desk", { type: ["desk", -0.725, 0.75, 0.13] }, { type: ["desk", 0.635, 0.75, 0.13] }),
  ...item("guest-wardrobe", { use: any("guest-wardrobe", -0.05, 0.9, 0.27) }),
  ...item("guest-dresser", { use: any("guest-dresser", -0.32, 0.6, 0.21) }),
  ...item("guest-cabinet", { use: any("guest-cabinet", 0.08, 0.8, 0.19) }),
  ...item("guest-vanity", { use: any("guest-vanity", 0, 0.84, 0.06) }),
  /* balcony */
  ...item("tea-table-1", { serve: any("tea-table-1", 0.04, 0.48, 0.13) }),
  ...item("planter-1", { use: any("planter-1", 0, 0.72, 0.12) }),
  ...item("planter-2", { use: any("planter-2", 0, 0.72, 0.12) }),
  ...item("balcony-tree", { use: any("balcony-tree", 0, 0.62, 0.16) }),
};
