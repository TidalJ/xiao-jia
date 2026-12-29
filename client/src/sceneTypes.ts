import type {
  CatAction, CatPose, DrinkVariant, Effects, Held, PersonAction, PersonPose,
} from "./parts/characters/types";
import type { Point } from "./plan";

/* ------------------------------------------------------------------ */
/* What the interface tells the 3D home: who is where and doing what,  */
/* and which things in the house are on. Places are named, never given */
/* as numbers, so moving a piece of furniture moves everyone with it.  */
/* ------------------------------------------------------------------ */

export type Who = "tuan" | "shu";
export type CookStep = "wash" | "chop" | "stir" | "rice" | "serve" | "eat" | "dishes";
export type GroomMode = "brush" | "wash" | "toner" | "cream" | "mask" | "hands";
export type ToiletStage = "sit" | "wipe" | "flush" | "wash";
export type ShowerStage = "undress" | "scrub" | "dry";
export type CatCare = "feed" | "pet" | "wand" | "brush" | "scoop" | "come" | "meow" | "tunnel" | "scratch" | "knead";
export type LaundryStage = "open" | "washing" | "hanging";

/** Places in the home where two people do something together: each has a `.tuan` and a `.shu` spot. */
export const HOME_PEOPLE_SPOTS = [
  "bed", // lying in the big bed
  "bedside", // standing beside it, just up
  "cupping", // tuan prone on the bed, shu standing beside with the cups
  "roundSofa", // sharing the round leather chair in the bedroom
  "wardrobe", // in front of the wardrobes
  "vanity", // at the two basins: brushing, washing, skin care, washing hands
  "toilet", // sitting side by side
  "flush", // standing in front of the toilets
  "shower", // inside the shower
  "towel", // outside the shower, wrapped in towels
  "spa", // in the big tub
  "laundry", // at the washing machine
  "hang", // at the drying rack on the balcony
  "sofa", // living room sofa, facing the TV
  "footSoak", // the same seats, feet in the basins
  "balcony", // lounge chairs facing the view
  "sink", // washing vegetables or dishes: two places at the sink
  "board", // tuan at the chopping board on the island, shu beside
  "stove", // tuan at the burner, shu beside
  "rice", // tuan at the rice cooker, shu beside
  "serve", // both standing at the dining table
  "dining", // sitting at the dining table, facing each other
  "fridge", "microwave",
  "drinks", // at the coffee / milk tea / kettle corner
  "desk", // the two computers in the guest room
  "guestBed",
  "dumbbell", "hoop",
  "scale", // tuan on the scale, shu beside
  "catPlay", // on the floor cushions in the leisure room, libie between them
  "catFeed", "catScoop",
  "entry", // inside the front door
  "crib", // beside the baby's crib in the living room by day
  "cribNight", // beside the crib by the master bed at night
] as const;
export type HomePlace = (typeof HOME_PEOPLE_SPOTS)[number];

export const HOME_CAT_SPOTS = [
  "sofa", "roundSofa", "bed", "nest", "dining", "kitchen", "desk", "balcony",
  "catPlay", "catFeed", "catTunnel", "catTunnelEnd", "catScratch", "catCome",
] as const;
export type CatPlace = (typeof HOME_CAT_SPOTS)[number];

/** Going out. The names are the ones the focus and the outing buttons use. */
export type PlaceId = "it" | "clinic" | "tcm" | "market" | "pool" | "gym" | "travel" | "play" | "clothing" | "jewelry" | "estate" | "hospital" | "babyshop"
  | "upstairs" | "mountain" | "onsen" | "oldtown" | "city" | "farm" | "island" | "carshop" | "garden";

/** Beside libie, wherever she happens to be; "here.cat": she stays where she is. In front of the other one, an arm's length away. */
export type LiveSpot = `cat.${Who}` | "here.cat" | `mate.${Who}`;
/** In front of a door or window of the house, facing it (ids of plan.ts openings and shell.ts windows). */
export type OpeningSpot = `door:${string}` | `window:${string}`;

/** "sofa.tuan" at home, "gym/跑步機.shu" when out ("main" when a place has no steps), "item:shoe-cabinet.use" for one piece. */
export type SpotId =
  | `${HomePlace}.${Who}` | `${CatPlace}.cat`
  | `${PlaceId}/${string}.${Who}`
  | `item:${string}` | LiveSpot | OpeningSpot
  /** In front of one of the other people outside (the ids of the "visitor" taps). Only for `walk`. */
  | `visitor:${string}`;

/** Something done on the way, before the scene's own spot: fetching the cup before sitting down with it. */
export interface Errand {
  spot: SpotId;
  pose?: PersonPose;
  action?: PersonAction | null;
  drink?: DrinkVariant;
  /** How long it takes once they stand there. */
  seconds: number;
  /** In the hands from here on, until the next errand says otherwise; null puts it down. */
  carry?: Held | null;
}
export interface ActorScene {
  /** Done once, in this order, when the scene sends them to a new spot. */
  first?: readonly Errand[];
  /** The action only runs while that one is within reach; until then they walk over, wait and look. */
  needs?: "cat" | "mate";

  spot: SpotId;
  /** Overrides the pose the spot asks for. */
  pose?: PersonPose;
  /** Starts when they have arrived. */
  action?: PersonAction | null;
  intensity?: number;
  drink?: DrinkVariant;
  effects?: Effects;
}
export interface CatScene {
  spot: SpotId;
  pose?: CatPose;
  action?: CatAction | null;
}

/** Cooked in the pot, not in the pan. */
export const isSoup = (dish: string | null): boolean => dish !== null && /noodle|soup|麵|面|湯|汤|粥|火鍋/i.test(dish);

/** Things in the house that are on. Everything has a value in every scene, so nothing stays on by accident. */
export interface HomeThings {
  cookStep: CookStep | null;
  /** Dish id ("tomato-egg") or its name. */
  dish: string | null;
  groom: GroomMode | null;
  toilet: ToiletStage | null;
  shower: ShowerStage | null;
  spa: boolean;
  sleeping: boolean;
  cupping: boolean;
  roundSofa: "slow" | "fast" | null;
  footSoak: boolean;
  /** Someone works or plays at the desk. */
  desk: boolean;
  /** Someone watches the TV. */
  tv: boolean;
  laundry: LaundryStage | null;
  dirtyCount: number;
  microwave: boolean;
  /** Someone looks into the fridge. */
  fridge: boolean;
  catCare: CatCare | null;
  litterClean: boolean;
}
export const QUIET_HOME: HomeThings = {
  cookStep: null, dish: null, groom: null, toilet: null, shower: null, spa: false, sleeping: false, cupping: false,
  roundSofa: null, footSoak: false, desk: false, tv: false, laundry: null, dirtyCount: 0, microwave: false, fridge: false,
  catCare: null, litterClean: true,
};

export interface Scene3D {
  tuan: ActorScene;
  shu: ActorScene;
  cat: CatScene;
  /** Where someone was sent by tapping the floor (world x, z) or a piece of furniture ("item:…"). Wins over the scene. */
  walk?: { tuan?: Point | SpotId; shu?: Point | SpotId };
  /** One more for every tap on the thing they stand at already: they do it again (lamp off again, door shut again). */
  again?: number;
  things: HomeThings;
}

/** A spot turned into world numbers. */
export interface WorldSpot {
  /** Point on the surface under the hips (sit, lie) or under the feet (stand). */
  x: number;
  y: number;
  z: number;
  /** Heading in radians, 0 looks along +z. */
  facing: number;
  pose: PersonPose;
  /** Free floor to walk to first; the same as x, z for standing spots. */
  approach: Point;
}

/** What someone does right now, errands included. The house follows this, so a door opens when the hand is there. */
export interface Using { key: SpotId; action: PersonAction | null; carry: Held | null }

/** What a finger landed on. */
export type TapTarget =
  | { kind: "person"; who: Who }
  | { kind: "cat" }
  | { kind: "baby" }
  | { kind: "visitor"; id: string }
  | { kind: "vacuum" }
  | { kind: "item"; id: string; label: string; line: string }
  | { kind: "door" | "window"; id: string; label: string }
  | { kind: "thing"; place: PlaceId; label: string; step?: string }
  | { kind: "floor"; x: number; z: number };
