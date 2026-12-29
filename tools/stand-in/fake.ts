import baseState from "./getState.response.json";
import baseSync from "./getSyncData.response.json";
const state: any = { ...structuredClone(baseState), vacuum: { mode: "docked", room: "hall", x: 922, y: 798 } };
const sync: any = structuredClone(baseSync);
const day = 86400000, now = Date.now();
sync.events = [
  { id: "e1", person: "tuan", title: "示例：團隊會議", startAt: now + 3 * 3600e3, endAt: now + 4 * 3600e3, allDay: false, location: "示例地點", source: "manual" },
  { id: "e2", person: "shu", title: "示例：和小團吃晚飯", startAt: now + day, endAt: null, allDay: false, location: "", source: "manual" },
];
const dishes = ["番茄炒蛋", "清蒸魚", "咖喱雞", "麻婆豆腐", "青椒肉絲", "火鍋", "餃子"];
sync.recipes = sync.recipes.map((r: any, i: number) => ({ ...r, dish: dishes[i], detail: "示例做法", updatedBy: "示例" }));
sync.meta = sync.meta.map((m: any) => ({ ...m, status: m.key === "games" ? "ok" : m.status, syncedAt: m.key === "games" ? now : m.syncedAt }));
const calls: any[] = [];
const log: any[] = ((globalThis as any).__CALLS__ = []);
export async function fakeCall(name: string, args: any): Promise<any> {
  log.push([name, args]);
  await new Promise((r) => setTimeout(r, 60));
  switch (name) {
    case "getState": return structuredClone(state);
    case "getSyncData": return structuredClone(sync);
    case "setActivity": state.activity = args.activity; return { activity: args.activity };
    case "setVacuum": state.vacuum = args; return { vacuum: args };
    case "setTvState": state.tv = args; return { tv: args };
    case "recordMissedCall": calls.unshift({ id: calls.length + 1, contact: args.contact, kind: args.kind, at: Date.now() }); return { ok: true };
    case "listMissedCalls": return { calls: calls.slice(0, 10) };
    case "recordWorkout": state.fitness.tuan += args.count; state.fitness.shu += args.count; return { fitness: state.fitness };
    case "setOutfit": state.outfits[args.person] = args.outfit; state.outfitSetAt[args.person] = Date.now(); return { outfits: state.outfits };
    case "changeDirtyCount": state.dirtyCount = Math.max(0, state.dirtyCount + args.delta); return { dirtyCount: state.dirtyCount };
    case "addCalendarEvent": sync.events.push({ id: "m" + Date.now(), person: args.person, title: args.title, startAt: Date.parse(args.start), endAt: null, allDay: false, location: args.location, source: "manual" }); return { ok: true };
    case "deleteCalendarEvent": sync.events = sync.events.filter((e: any) => e.id !== args.id); return { ok: true };
    case "setRecipeDay": Object.assign(sync.recipes[args.dayIndex], { dish: args.dish, detail: args.detail }); return { ok: true };
    case "markGameOwned": sync.ownedAppIds = args.owned ? [...sync.ownedAppIds, args.appId] : sync.ownedAppIds.filter((x: number) => x !== args.appId); return { ok: true, ownedAppIds: sync.ownedAppIds };
    case "refreshGameDeals": return { ok: true, count: 1, message: "試玩版：假資料" };
    default: return { started: true, ok: true, message: "試玩版：這裡用的是假資料，不會真的同步" };
  }
}
