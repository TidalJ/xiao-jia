import { beachLife } from "./placesBeach";
import { clinicLife, type ClinicRaw } from "./placesClinic";
import { gymLife } from "./placesGym";
import { marketLife } from "./placesMarket";
import { officeLife } from "./placesOffice";
import { parkLife } from "./placesPark";
import { poolLife } from "./placesPool";
import type { Extra, RawPlace } from "./placesTypes";
import type { PlaceId } from "./sceneTypes";

/* What single places can do: machines that start, doors that open, things that answer to a tap, people who go about their work. */

const LIFE: Record<PlaceId, (raw: RawPlace, ox: number, oz: number) => Extra> = {
  it: officeLife, clinic: (raw, ox, oz) => clinicLife(raw as ClinicRaw, ox, oz), market: marketLife, pool: poolLife, gym: gymLife, travel: beachLife, play: parkLife,
};
export const extras = (id: PlaceId, raw: RawPlace, ox: number, oz: number): Extra => LIFE[id](raw, ox, oz);
