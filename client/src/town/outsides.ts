import { outside as home } from "./outside/home";
import { outside as it } from "./outside/it";
import { outside as clinic } from "./outside/clinic";
import { outside as market } from "./outside/market";
import { outside as pool } from "./outside/pool";
import { outside as gym } from "./outside/gym";
import { outside as tcm } from "./outside/tcm";
import { outside as travel } from "./outside/travel";
import { outside as play } from "./outside/play";
import { outside as clothing } from "./outside/clothing";
import { outside as jewelry } from "./outside/jewelry";
import { outside as estate } from "./outside/estate";
import { outside as hospital } from "./outside/hospital";
import { babyshop, carshop } from "./outside/plain";
import { outside as garden } from "./outside/garden";
import type { TownId } from "./plan";
import type { Outside } from "./types";

/** Which outside belongs to which place. */
export const OUTSIDES: Record<TownId, Outside> = { home, it, clinic, market, pool, gym, tcm, travel, play, clothing, jewelry, estate, hospital,
  babyshop, carshop, garden };
