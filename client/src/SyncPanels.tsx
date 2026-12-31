/* ------------------------------------------------------------------ */
/* Barrel re-export for synced Fridge Calendar, Weekly Recipes &      */
/* Steam Game Deals panels (split into client/src/ui/sync/*).         */
/* actionFields macro stays in SyncPanels.tsx per build.mjs hook.     */
/* ------------------------------------------------------------------ */

import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { ApiResponse, api } from "./api";
import type { Actions } from "../../server/src/actions";
import { CalendarPanel as CalendarPanelView } from "./ui/sync/CalendarPanel";
import { RecipesPanel as RecipesPanelView } from "./ui/sync/RecipesPanel";
import { GameDealsPanel } from "./ui/sync/GameDealsPanel";

const FIELDS = actionFields<typeof Actions>();

export type SyncData = ApiResponse<typeof api, "getSyncData">;
export { GameDealsPanel };

export function CalendarPanel(p: Omit<Parameters<typeof CalendarPanelView>[0], "fields">) {
  return <CalendarPanelView {...p} fields={FIELDS.addCalendarEvent} />;
}

export function RecipesPanel(p: Omit<Parameters<typeof RecipesPanelView>[0], "fields">) {
  return <RecipesPanelView {...p} fields={FIELDS.setRecipeDay} />;
}
