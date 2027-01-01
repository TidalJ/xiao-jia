/* Interface of the character module: 小團 (tuan), 小鼠 (shu) and the cat libie.
   The game talks to characters only through this file's types and the functions in index.ts. */
import type * as THREE from "three";

export type PersonKind = "tuan" | "shu";
/** Same ids as OUTFITS in the game. */
export type OutfitId = "home" | "outing" | "sport" | "pajamas" | "formal";

/** Exact wardrobe pieces worn over a base outfit: colours, skirt/gown, outer layer, shoe style, jewellery. */
export interface Look {
  top?: string; bottom?: string; outer?: string;
  skirt?: { color: string; hem: number; flare?: number };
  nurse?: boolean;
  /** off-shoulder evening gown bodice + bare shoulders/arms */
  gown?: boolean;
  shoes?: { style: "heels" | "sandals" | "sneakers" | "slippers" | "dress"; color: string };
  jewelry?: { kind: string; color: string }[];
}


/** Body positions. The first five are the game's old Pose3D names, so old scenes keep working.
    stand   feet on the floor
    sit     hips on a seat, feet on the floor                     (chairs, toilet, desk, dining)
    lounge  sit, leaning back on a backrest                        (sofa, balcony chair)
    tuck    cross-legged on a deep seat                            (round sofa)
    floor   cross-legged on the floor or a rug
    crouch  squatting, for the cat, low drawers, washing machine
    sleep   on the back, blanket-friendly, eyes closed
    side    on the side, facing +X of the anchor, eyes closed
    spa     sitting low in water, arms on the rim
    prone   on the belly, head turned                              (cupping)
    swim    in the water: root = the point on the water surface over the hips, swimming towards the heading */
export type PersonPose = "stand" | "sit" | "lounge" | "tuck" | "floor" | "crouch" | "sleep" | "side" | "spa" | "prone" | "swim";
/** how somebody in the pose "swim" moves: crawl, breaststroke, on the back, upright on the spot */
export type Stroke = "free" | "breast" | "float" | "tread";

/** What the hands, head and face do on top of the pose. Props appear in the hand by themselves. */
export type PersonAction =
  | "phone" | "read" | "drink" | "eat" | "breakfast" | "type" | "gamepad" | "remote" | "talk" | "wave" | "cheer"
  | "chop" | "washVeg" | "stir" | "scoopRice" | "serve" | "dishes" | "carry"
  | "brushTeeth" | "washFace" | "toner" | "cream" | "mask" | "washHands"
  | "washHair" | "scrubBody" | "scrubBack" | "towelDry"
  | "hangLaundry" | "loadLaundry" | "openDoor" | "press" | "tissue"
  | "dumbbell" | "hoop" | "scale" | "stretch"
  | "petCat" | "feedCat" | "brushCat" | "wand" | "scoopLitter"
  | "applyCupping" | "footSoak" | "push"
  | "tvHug" | "tvCover" | "tvHands" | "tvLean" | "tvLaugh" | "tvTissue"
  | "callEar" | "callVideo" | "callRing" | "guasha" | "acupuncture" | "pulse" | "pulseArm"
  | "treadmill" | "spinBike" | "yoga"
  | "browseClothes" | "changeClothes" | "mirrorPose" | "tryShoe" | "shoeWalk" | "tryJewelry"
  | "pushDoor" | "slideDoor" | "openWindow" | "pickUp" | "putDown" | "wipe" | "waterPlant" | "mirror" | "writeNote" | "callCat"
  | "hug" | "holdHands" | "highFive" | "giveCup"
  | "cradleBelly" | "holdBaby" | "tuckIn" | "checkTemp" | "stethoscope" | "bandage" | "takePulse";

/** Carried in the hands while walking and standing. */
export type Held = "cup" | "plate" | "bowl" | "basket" | "laundry" | "towel" | "book" | "bag" | "phone" | "clipboard" | "medicine" | "catFood" | "catBrush" | "wateringCan";

/** Seconds from setAction() until the hand is on the object (standing at arm's length): a door may open, a lamp go on, a thing change hands. `touching` says the same live. */
export const CONTACT: Partial<Record<PersonAction, number>> = {
  pushDoor: 0.42, slideDoor: 0.42, openWindow: 0.5, openDoor: 0.45, press: 0.5, pickUp: 0.5, putDown: 0.55, wipe: 0.4, waterPlant: 0.9,
  highFive: 0.62, giveCup: 0.6, hug: 0.6, holdHands: 0.6, tuckIn: 0.55, checkTemp: 0.8, stethoscope: 0.7, bandage: 0.6, takePulse: 0.7,
  petCat: 0.95, brushCat: 0.95, feedCat: 1.0, scoopLitter: 0.9,
};

export type DrinkVariant = "coffee" | "latte" | "milktea" | "pearl" | "tea" | "wellness";

export interface ActionOptions {
  /** World point the working hand goes to: the chopping board, the button, the cat's back, the pot. Without it a good default in front of the body is used. */
  at?: THREE.Vector3 | null;
  /** 0.5 slow … 1 normal … 1.6 fast */
  intensity?: number;
  /** cup look for "drink" */
  drink?: DrinkVariant;
  /** seconds to blend in, default 0.35 */
  blend?: number;
  /** World points that hands and feet follow while the action lasts: machine grips and pedals ("pt-hand-l", "pt-foot-r" …).
      Hands close around the point, soles rest on it. An Object3D may move; its turn is used for the foot. l = the character's left (+X facing +Z). */
  targets?: LimbTargets | null;
}
export type LimbTarget = THREE.Object3D | THREE.Vector3;
export interface LimbTargets { handL?: LimbTarget; handR?: LimbTarget; footL?: LimbTarget; footR?: LimbTarget }

export interface PoseOptions {
  /** Height of the seat / mattress / tub floor above the floor the character stands on.
      Defaults: sit, lounge, tuck 0.40; sleep, side, prone 0.42; spa 0.12; the rest 0. */
  surface?: number;
  /** seconds, default 0.7. 0 snaps. */
  blend?: number;
  /** only for "swim", default "free" */
  stroke?: Stroke;
}

/** Where a character sits, stands or lies, in world units (a kit.ts Anchor after the piece's matrix). */
export interface WorldAnchor {
  /** point on the surface under the hips (sit), under the feet (stand) or under the hips on the mattress (lie). y = surface height */
  at: THREE.Vector3;
  /** heading in radians, 0 looks along +Z. Lying: the direction from feet to head is the opposite, see README */
  facing: number;
  pose: PersonPose;
  /** floor point the character walks to first */
  approach: THREE.Vector3;
}

export type Expression = "neutral" | "smile" | "happy" | "sleep" | "focus" | "surprised" | "chew"
  | "cry" | "laugh" | "scared" | "love" | "moved" | "excited";

/** Loose extras the game switches on and off (names from the old scene flags). */
export interface Effects {
  sweat?: boolean; zzz?: boolean; foam?: boolean; sparkles?: boolean; mask?: boolean;
  /** tears rolling down the cheeks; little hearts floating up */ tears?: boolean; hearts?: boolean;
  /** bath towel around the body; also hides hats */ towel?: boolean;
  /** swimwear and bare feet in every pose: walking round the pool, standing in the shallows, on a lounger, at the beach. Poses spa and swim do it by themselves */ swim?: boolean;
  /** folded towel on the head, SPA */ headTowel?: boolean;
  cupping?: boolean; cupMarks?: boolean; guasha?: boolean; shaMarks?: boolean; needles?: boolean; cupCount?: number; cupPart?: "back" | "neck" | "waist" | "leg";
}

export interface PersonCharacter {
  kind: PersonKind;
  /** Add this to the scene. The game owns position.x/z (and y for stairs); the character owns rotation.y. The origin is on the floor. */
  root: THREE.Group;
  setOutfit(id: OutfitId): void;
  setLook(look: Look | null): void;
  /** colour of the cloth over the belly while a generated body is worn */ readonly cloth?: string;
  /** weight in kg, as weightOf() in the game returns it. Slims or rounds the body smoothly. */
  setWeight(kg: number): void;
  setPose(pose: PersonPose, o?: PoseOptions): void;
  readonly pose: PersonPose;
  setAction(action: PersonAction | null, o?: ActionOptions): void;
  readonly action: PersonAction | null;
  clips?: { playOneShot(name: "warmWave" | "happySpin" | "stretch" | "cheer" | "dance" | "heartHug", fadeSec?: number): void };
  /** Something in the hands besides the action's own props; stays there while walking. */
  setCarry?(held: Held | null): void;
  /** True while the working hand really lies on the point given as `at` (or on the other one, for things done together). */
  readonly touching?: boolean;
  /** Walks on or off furniture: call when the character stands at `approach`. Moves root itself; `busy` is true meanwhile. */
  enter(a: WorldAnchor, blend?: number): void;
  retargetApproach(x: number, z: number): void;
  leave(blend?: number): void;
  readonly busy: boolean;
  /** world point to look at with head and eyes, null = look around by itself */
  setLookAt(p: THREE.Vector3 | null): void;
  setExpression(e: Expression | null): void;
  setEffects(e: Effects): void;
  /** little jump when tapped */
  hop(): void;
  /** Every frame. speed = floor speed in units per second (0 = standing), heading = walking or facing direction in radians, 0 = +Z. */
  update(dt: number, speed: number, heading: number): void;
  /** put the character at once: position, heading, pose settled, no blending */
  snap(x: number, z: number, heading: number): void;
  /** invisible, slightly larger than the body: raycast against these. userData.character = "tuan" | "shu" */
  pickTargets: THREE.Object3D[];
  /** world position just above the hair, for the name tag */
  headTop(out: THREE.Vector3): THREE.Vector3;
  /** the 小團 / 小鼠 plate, child of root; hide it with .visible */
  nameTag: THREE.Sprite;
  dispose(): void;
}

export type CatPose = "stand" | "sit" | "loaf" | "side" | "curl" | "crouch";
export type CatAction = "eat" | "pet" | "brush" | "wand" | "come" | "meow" | "tunnel" | "scratch" | "groom" | "stretch" | "watch" | "knead" | "rub";
export interface CatCharacter {
  kind: "libie";
  root: THREE.Group;
  setPose(pose: CatPose, blend?: number): void;
  readonly pose: CatPose;
  setAction(a: CatAction | null, o?: { at?: THREE.Vector3 | null }): void;
  readonly action: CatAction | null;
  setLookAt(p: THREE.Vector3 | null): void;
  /** jump in an arc to a point (sofa, bed, floor) */
  jumpTo(p: THREE.Vector3, heading?: number): void;
  readonly busy: boolean;
  hop(): void;
  update(dt: number, speed: number, heading: number): void;
  snap(x: number, y: number, z: number, heading: number): void;
  pickTargets: THREE.Object3D[];
  headTop(out: THREE.Vector3): THREE.Vector3;
  /** world point on the back / the head, for a petting or brushing hand */
  petPoint(out: THREE.Vector3, where?: "head" | "back"): THREE.Vector3;
  nameTag: THREE.Sprite;
  dispose(): void;
}
