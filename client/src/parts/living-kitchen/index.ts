/* Living room and kitchen: import from here. Every builder returns the finished piece with its draw calls already merged. */
import { baked } from "./bake";
import * as sofa from "./sofa";
import * as living from "./living";
import * as counters from "./counters";
import * as appliances from "./appliances";
import * as dining from "./dining";
import * as food from "./food";

// sofa
export const buildSofa = baked(sofa.buildSofa);

// living
export const buildTvStand = baked(living.buildTvStand);
export const buildCoffeeTable = baked(living.buildCoffeeTable);
export const buildRugRound = baked(living.buildRugRound);
export const buildRugRect = baked(living.buildRugRect);
export const buildPlantTall = baked(living.buildPlantTall);
export const buildPlantBushy = baked(living.buildPlantBushy);
export const buildPlantSmall = baked(living.buildPlantSmall);
export const buildFloorLamp = baked(living.buildFloorLamp);
export const buildTableLamp = baked(living.buildTableLamp);
export const buildBookshelf = baked(living.buildBookshelf);
export const buildSideTable = baked(living.buildSideTable);
export const buildFootBasin = baked(living.buildFootBasin);
export const buildCatNest = baked(living.buildCatNest);
export const buildArmchair = baked(living.buildArmchair);
export const buildWallFrames = baked(living.buildWallFrames);
export const buildFloorCushion = baked(living.buildFloorCushion);

// counters
export const buildBaseCabinet = baked(counters.buildBaseCabinet);
export const buildCornerCabinet = baked(counters.buildCornerCabinet);
export const buildStoveUnit = baked(counters.buildStoveUnit);
export const buildSinkUnit = baked(counters.buildSinkUnit);
export const buildDishRack = baked(counters.buildDishRack);
export const buildDishwasherUnit = baked(counters.buildDishwasherUnit);
export const buildRangeHood = baked(counters.buildRangeHood);
export const buildWallCabinet = baked(counters.buildWallCabinet);
export const buildWallShelf = baked(counters.buildWallShelf);
export const buildBacksplash = baked(counters.buildBacksplash);
export const buildIsland = baked(counters.buildIsland);
export const buildStool = baked(counters.buildStool);
export const buildKitchenRun = baked(counters.buildKitchenRun);

// appliances
export const buildFridge = baked(appliances.buildFridge);
export const buildMicrowave = baked(appliances.buildMicrowave);
export const buildRiceCooker = baked(appliances.buildRiceCooker);
export const buildCup = baked(appliances.buildCup);
export const buildCoffeeMachine = baked(appliances.buildCoffeeMachine);
export const buildKettle = baked(appliances.buildKettle);
export const buildMilkTeaPot = baked(appliances.buildMilkTeaPot);
export const buildDrinksStation = baked(appliances.buildDrinksStation);
export const buildDrinksCart = baked(appliances.buildDrinksCart);

// dining
export const buildDiningTable = baked(dining.buildDiningTable);
export const buildDiningChair = baked(dining.buildDiningChair);
export const buildDiningSet = baked(dining.buildDiningSet);
export const buildPlaceSetting = baked(dining.buildPlaceSetting);

// food
export const buildIngredient = baked(food.buildIngredient);
export const buildChoppingStation = baked(food.buildChoppingStation);
export const buildPan = baked(food.buildPan);
export const buildPot = baked(food.buildPot);
export const buildServedDish = baked(food.buildServedDish);
export const buildServedTable = baked(food.buildServedTable);
export const buildDirtyDishes = baked(food.buildDirtyDishes);
export const buildSeasoning = baked(food.buildSeasoning);

// rooms.ts imports this file: take buildLivingRoom and buildKitchen from "./rooms"
export { dishId } from "./food";
export { bake, baked, mergeStatic, bakedMaterial, occlude, AO } from "./bake";
export { contactShadows } from "./contact";
export { steam, stream, foam } from "./fx";
