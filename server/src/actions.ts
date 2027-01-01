import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import * as schema from "./schema";

/* Charlie Jiang （小團） is the one collaborator this home is shared with. */
const CHARLIE_MUSE_ID = "muse18gckaazrx33huwkkcpeyrh94dwegv3msw0qtwhrc57ky2hyxx23qe6mphx";

/**
 * Whose real calendar a caller may write: the owner is 小鼠， Charlie is 小團.
 * A task this Space spawned calls back with no viewer; it proves itself
 * with the one-time sync token from its brief (see issueSyncToken).
 */
function viewerPerson(ctx: Ctx): "tuan" | "shu" | null {
  const viewer = ctx.viewer;
  if (!viewer) return null;
  if (viewer.source === "peer") return viewer.museId === CHARLIE_MUSE_ID ? "tuan" : null;
  if (viewer.source === "local" && viewer.onBehalfOf) {
    return viewer.onBehalfOf.museId === CHARLIE_MUSE_ID ? "tuan" : null;
  }
  return viewer.isOwner ? "shu" : null;
}

function canWritePerson(ctx: Ctx, person: "tuan" | "shu"): boolean {
  // Strict identity match: Charlie (verified Muse ID) is only "tuan" and
  // can never write person="shu"; the owner is only "shu". No viewer
  // (background task) writes nothing without a valid sync token.
  const who = viewerPerson(ctx);
  return who !== null && who === person;
}

/** Shared-home writes are for 小鼠 (owner) and 小團 (Charlie) only. */
function requireHousehold(ctx: Ctx): void {
  const who = viewerPerson(ctx);
  if (who !== "tuan" && who !== "shu") throw new Error("只有小團和小鼠可以修改小家");
}

/**
 * A background sync task runs with no viewer, so its save callback proves
 * itself with a short-lived token the refresh action stored and put in
 * the task brief. No token, no write. A token expires an hour after it
 * is issued and is consumed once the sync it was issued for has reported
 * back: a recipe sync reports once, a calendar sync once per source, so
 * `pending` lists the sources still owed and the token row is deleted
 * when the last one lands. A retained token therefore cannot authorize
 * writes after its sync finished or its hour ran out. Tokens issued in
 * the old plain format carry no expiry and are no longer accepted; the
 * next refresh issues a fresh one.
 */
const SYNC_TOKEN_TTL_MS = 60 * 60 * 1000;
/** Sources each person's calendar sync reports, one save call each. */
const CALENDAR_SYNC_SOURCES: Record<"tuan" | "shu", string[]> = {
  shu: ["google_calendar", "device_calendar"],
  tuan: ["google_calendar", "device_calendar", "samsung_calendar"],
};

type SyncTokenRecord = { token: string; expiresAt: number; pending: string[] };

function parseSyncTokenRecord(message: string): SyncTokenRecord | null {
  try {
    const parsed = JSON.parse(message) as Partial<SyncTokenRecord>;
    if (
      typeof parsed.token !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      !Array.isArray(parsed.pending) ||
      !parsed.pending.every((entry) => typeof entry === "string")
    ) {
      return null;
    }
    return { token: parsed.token, expiresAt: parsed.expiresAt, pending: parsed.pending };
  } catch {
    return null;
  }
}

async function issueSyncToken(
  ctx: Ctx,
  key: string,
  pending: string[] = [],
): Promise<string> {
  const token = crypto.randomUUID();
  const record: SyncTokenRecord = {
    token,
    expiresAt: Date.now() + SYNC_TOKEN_TTL_MS,
    pending,
  };
  await setSyncMeta(ctx, `token:${key}`, "issued", JSON.stringify(record));
  return token;
}

async function readSyncToken(
  ctx: Ctx,
  key: string,
  token: string | undefined,
): Promise<SyncTokenRecord | null> {
  if (!token) return null;
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.syncMeta)
    .where(eq(schema.syncMeta.key, `token:${key}`))
    .limit(1);
  if (!row) return null;
  const record = parseSyncTokenRecord(row.message);
  if (!record || record.token !== token || record.expiresAt <= Date.now()) return null;
  return record;
}

async function checkSyncToken(
  ctx: Ctx,
  key: string,
  token: string | undefined,
): Promise<boolean> {
  return (await readSyncToken(ctx, key, token)) !== null;
}

/**
 * Marks one report of a sync done after its save succeeded. `done` is
 * the calendar source that just reported; when every owed source has
 * reported (or the sync owed none, like recipes) the token is deleted,
 * so it cannot be replayed. A duplicate or extra source inside the
 * token's hour leaves the owed list untouched.
 */
async function consumeSyncToken(
  ctx: Ctx,
  key: string,
  token: string | undefined,
  done?: string,
): Promise<void> {
  const record = await readSyncToken(ctx, key, token);
  if (!record) return;
  const db = ctx.db<typeof schema>();
  const remaining = done
    ? record.pending.filter((source) => source !== done)
    : [];
  if (remaining.length === 0) {
    await db
      .delete(schema.syncMeta)
      .where(eq(schema.syncMeta.key, `token:${key}`));
    return;
  }
  if (remaining.length !== record.pending.length) {
    await setSyncMeta(
      ctx,
      `token:${key}`,
      "issued",
      JSON.stringify({ ...record, pending: remaining }),
    );
  }
}

async function setSyncMeta(
  ctx: Ctx,
  key: string,
  status: string,
  message: string,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  await db
    .insert(schema.syncMeta)
    .values({ key, status, message, syncedAt: now })
    .onConflictDoUpdate({
      target: schema.syncMeta.key,
      set: { status, message, syncedAt: now },
    });
}

/**
 * One overall status per person, derived from the per-source rows so the
 * panel never contradicts itself: if any source synced, the person counts
 * as synced (the sources that still need authorization keep their own
 * per-source rows); only when nothing synced does the overall row report
 * the authorization problem.
 */
async function recomputeCalendarOverall(
  ctx: Ctx,
  person: "tuan" | "shu",
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.syncMeta);
  const prefix = `calendar:${person}:`;
  const sources = rows.filter((row) => row.key.startsWith(prefix));
  const okSources = sources.filter((row) => row.status === "ok");
  if (okSources.length > 0) {
    const eventRows = await db
      .select()
      .from(schema.calendarEvents)
      .where(eq(schema.calendarEvents.person, person));
    /* Count exactly what the fridge calendar shows: the same recent
       window getSyncData reads, minus 小鼠's hidden copy of Charlie's
       EXAMPLEFLIGHT flight. Counting every stored row said 已同步 4 件 while
       the panel listed 3. */
    const since = Date.now() - 36 * 60 * 60 * 1000;
    const visibleCount = eventRows.filter(
      (row) =>
        row.startAt >= since &&
        !isCharlieOnlyFlight(row.person, row.title, row.startAt),
    ).length;
    const pending = sources.filter((row) => row.status === "not_connected").length;
    await setSyncMeta(
      ctx,
      `calendar:${person}`,
      "ok",
      `已同步 ${visibleCount} 件事項${pending > 0 ? `，另有 ${pending} 個來源需要授權` : ""}`,
    );
    return;
  }
  const blocked = sources.find(
    (row) => row.status === "not_connected" || row.status === "error",
  );
  if (blocked) {
    await setSyncMeta(ctx, `calendar:${person}`, blocked.status, blocked.message);
  }
}

/* ---- outfit slot clock (Australia/Adelaide, mirrors the client) ---- */

const HOME_TIME_ZONE = "Australia/Adelaide";
const DAY_OUTFITS = ["home", "outing", "sport", "formal"] as const;

function adelaideParts(epochMs: number): { dateKey: string; hour: number; dayIndex: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: HOME_TIME_ZONE,
    hour: "numeric",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(epochMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  return {
    dateKey: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")) % 24,
    dayIndex: Math.floor(Date.UTC(year, month - 1, day) / 86400000),
  };
}

/** Identity of the day/night outfit slot an Adelaide date+hour falls in. */
function outfitSlotKey(dateKey: string, hour: number): string {
  if (hour >= 22) return `${dateKey} night`;
  if (hour >= 7) return `${dateKey} day`;
  const [y = 1970, m = 1, d = 1] = dateKey.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const prevKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-${String(prev.getUTCDate()).padStart(2, "0")}`;
  return `${prevKey} night`;
}

function outfitSlotKeyAt(epochMs: number): string {
  const parts = adelaideParts(epochMs);
  return outfitSlotKey(parts.dateKey, parts.hour);
}

/** The auto day outfit for a person in the day slot (07:00-22:00). */
function autoDayOutfit(hour: number, dayIndex: number, offset: number): string {
  if (hour >= 17) return "home";
  return DAY_OUTFITS[(dayIndex + offset) % DAY_OUTFITS.length] ?? "home";
}

const personSchema = z.enum(schema.PERSON_IDS);
const calendarEventInput = z.object({
  externalId: z.string().trim().max(200).optional(),
  title: z.string().trim().min(1).max(200),
  /** ISO instant with offset, or a plain YYYY-MM-DD date when allDay. */
  start: z.string().trim().min(8).max(40),
  end: z.string().trim().max(40).optional(),
  allDay: z.boolean().default(false),
  location: z.string().trim().max(200).default(""),
});

/** Canonical calendar source ids; other Muses may report short aliases. */
function normalizeSource(source: string): string {
  const key = source.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["google", "google_calendar", "gcal", "gmail"].includes(key)) return "google_calendar";
  if (["device", "device_calendar", "phone", "phone_calendar", "mobile"].includes(key)) {
    return "device_calendar";
  }
  if (["samsung", "samsung_calendar"].includes(key)) return "samsung_calendar";
  if (["outlook", "outlook_calendar"].includes(key)) return "outlook_calendar";
  return key;
}
const SOURCE_ALIASES: Record<string, string[]> = {
  google_calendar: ["google_calendar", "google", "gcal", "gmail"],
  device_calendar: ["device_calendar", "device", "phone", "phone_calendar", "mobile"],
  samsung_calendar: ["samsung_calendar", "samsung"],
  outlook_calendar: ["outlook_calendar", "outlook"],
};

function parseEventTime(value: string, allDay: boolean): number | null {
  const ms = allDay && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T00:00:00Z`)
    : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/* EXAMPLE-DATE EXAMPLEFLIGHT Example Origin -> Example City is 小團 travelling
   alone (example exception). The flight also sits on 小鼠's
   calendar, so without this guard every sync re-labels it as hers too.
   The fridge calendar shows it under 小團 only: 小鼠's copy is dropped
   on save and hidden on read (the row already stored included). The
   window is that one Adelaide day (00:00 ACDT = 13:30Z the day
   before), so a future EXAMPLEFLIGHT either of them really takes is kept. */
const EXAMPLEFLIGHT_DAY_START = Date.parse("2000-01-01T00:00:00Z");
const EXAMPLEFLIGHT_DAY_END = Date.parse("2000-01-02T00:00:00Z");
function isCharlieOnlyFlight(person: string, title: string, startAt: number): boolean {
  return (
    person === "shu" &&
    title.toUpperCase().replace(/[\s-]/g, "").includes("EXAMPLEFLIGHT") &&
    startAt >= EXAMPLEFLIGHT_DAY_START &&
    startAt < EXAMPLEFLIGHT_DAY_END
  );
}

const activitySchema = z.enum(schema.ACTIVITY_IDS);
const vacuumSchema = z.object({
  mode: z.enum(schema.VACUUM_MODES),
  room: z.enum(schema.VACUUM_ROOMS),
  x: z.number().min(60).max(1180),
  y: z.number().min(90).max(800),
});
/** 小鼠's pregnancy and the baby's age, shared by both phones. */
const pregnancySchema = z.object({
  stage: z.enum(["none", "pregnant", "born"]),
  weeks: z.number().int().min(0).max(42),
  gender: z.enum(["boy", "girl"]),
  genderRevealed: z.boolean(),
  personality: z.string().max(40),
  checkups: z.number().int().min(0).max(99),
  ultrasoundDone: z.boolean(),
  classDone: z.boolean(),
  bornAt: z.number().min(0),
  testAttempts: z.number().int().min(0).max(9999),
  lastTest: z.enum(["", "positive", "negative"]),
  lastTestAt: z.number().min(0),
  babyAgeMonths: z.number().min(0).max(360),
  babyAgeAt: z.number().min(0),
  updatedAt: z.number().min(0),
});

function calendarSyncMessage(person: "tuan" | "shu", token: string): string {
  if (person === "shu") {
    return [
      "Refresh this Space's fridge-calendar feed for 小鼠 (the Space owner).",
      "Read the owner's next 14 days (Australia/Adelaide) from two sources: (1) the connected Google Calendar; (2) the phone/device calendar. If the same event appears in both, save it once (with the Google batch).",
      "For each event keep only title, start, end, all-day flag and location.",
      "Exception: the EXAMPLE-DATE EXAMPLEFLIGHT flight to Example City is 小團 travelling alone, even though it appears on the owner's calendar. Do not save it for 小鼠； the fridge calendar labels that flight 小團 only.",
      "Save each source separately with saveCalendarEvents: person=shu, source=google_calendar or device_calendar, status=ok (call it even when there are no events). Times as ISO with timezone; all-day as YYYY-MM-DD with allDay=true.",
      "If a source is not connected or cannot be read, still call saveCalendarEvents for that source with status=not_connected and events=[], and a short message saying authorization is needed. Do not stop at the first failed source.",
      `Include syncToken="${token}" in every saveCalendarEvents call.`,
    ].join("\n");
  }
  return [
    "Refresh this Space's fridge-calendar feed for 小團 (Charlie Jiang, the collaborator). His calendars live on his side, so ask Charlie's Muse to do the reading and saving.",
    "Charlie has three calendar sources to sync: (1) Google Calendar; (2) his phone's built-in calendar; (3) Samsung Calendar. Next 14 days, Australia/Adelaide. For each event keep only title, start, end, all-day flag and location; if the same event appears in several sources, save it once.",
    "Ask Charlie's Muse to call this Space's saveCalendarEvents once per source: person=tuan, source=google_calendar / device_calendar / samsung_calendar, status=ok. Times as ISO with timezone; all-day as YYYY-MM-DD with allDay=true.",
    "For any source that cannot be read (not authorized / not connected), it should call saveCalendarEvents for that source with status=not_connected and events=[], with a short message saying authorization is needed. If Charlie's Muse cannot be reached, report all three sources that way yourself.",
    `Include syncToken="${token}" in every saveCalendarEvents call.`,
  ].join("\n");
}

function recipesSyncMessage(token: string): string {
  return [
    "Refresh this Space's kitchen weekly-recipe board from Charlie's shared recipe Space \u300c雙人遊戲與一周餐食\u300d (slug shuang-ren-you-xi-yu-yi-zhou-can-shi).",
    "First try reading that Space's weekly meal plan directly; if that is not possible, ask Charlie's Muse to send the week through this Space's saveWeeklyRecipes action.",
    "Format: recipes array, dayIndex 0=Monday .. 6=Sunday, dish = dish name, detail = ingredients / method / notes as available. Leave dish empty for days with nothing planned. status=ok, message naming the source. Do not invent dishes.",
    "If the recipe content cannot be obtained at all, call saveWeeklyRecipes with status=not_connected, recipes=[], and a short message explaining why.",
    `Include syncToken="${token}" in every saveWeeklyRecipes call.`,
  ].join("\n");
}

export const Actions = {
  getState: defineAction({
    description: "Reads the couple's current shared activity in the dollhouse home.",
    request: z.object({}),
    response: z.object({
      activity: activitySchema,
      vacuum: vacuumSchema,
      fitness: z.object({ tuan: z.number(), shu: z.number() }),
      outfits: z.object({ tuan: z.string(), shu: z.string() }),
      outfitSetAt: z.object({ tuan: z.number(), shu: z.number() }),
      dirtyCount: z.number(),
      pregnancy: pregnancySchema,
      romance: z.object({ json: z.string(), updatedAt: z.number() }),
      tv: z.object({
        channel: z.number(), date: z.string(), seconds: z.number(),
        progress: z.array(z.object({ channel: z.number(), date: z.string(), seconds: z.number() })),
      }),
      updated_at: z.string().nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.homeState)
        .where(eq(schema.homeState.id, 1))
        .limit(1);
      const outfits = {
        tuan: row?.tuanOutfit ?? "auto",
        shu: row?.shuOutfit ?? "auto",
      };
      const outfitSetAt = {
        tuan: row?.tuanOutfitAt ?? 0,
        shu: row?.shuOutfitAt ?? 0,
      };
      /* Morning/day-slot self-heal: a stored outfit that is "auto"
         (including legacy pajamas migrated to auto) or was picked in an
         earlier slot (last night's pajamas) resolves to the effective
         day outfit, with outfitSetAt stamped now. Only the owner's own
         getState persists that resolution; a peer (Charlie's page or
         his Muse) is strictly read-only here and just receives the
         computed outfits, so a read-only peer call can never fail on
         a blocked write (409). A fresh hand-pick from this same day
         slot (even pajamas for a daytime nap) is left untouched. The
         night slot never writes here: the client already renders pajamas
         from the slot logic, and the stored value stays non-pajamas
         until someone explicitly picks pajamas. */
      const now = Date.now();
      const clock = adelaideParts(now);
      /* Manual sleep expires by itself in the morning: outside the
         23:00-07:00 sleep window a stored "sleep" is already "auto"
         here on the server, so activity, the awake breakfast scene,
         clothes and copy all read the same source on both phones —
         nobody has to tap anything to rescue it. */
      let activity = row?.activity ?? "auto";
      const sleepExpired = activity === "sleep" && clock.hour >= 7 && clock.hour < 23;
      if (sleepExpired) activity = "auto";
      /* Working hours own the day the same way: Mon-Fri 09:00-17:00 a
         stored non-work activity (last hour's breakfast "eat") is
         already "auto" here, so activity, office/clinic location,
         work clothes and the 上班中 copy share one source. */
      const weekday = (clock.dayIndex + 4) % 7; // 0 = Sunday
      const workExpired = activity !== "auto" && activity !== "work"
        && weekday >= 1 && weekday <= 5 && clock.hour >= 9 && clock.hour < 17;
      if (workExpired) activity = "auto";
      let updatedAt = row?.updatedAt ?? null;
      if (clock.hour >= 7 && clock.hour < 22) {
        const currentSlot = outfitSlotKey(clock.dateKey, clock.hour);
        let changed = false;
        for (const [person, offset] of [["tuan", 0], ["shu", 2]] as const) {
          const stored = outfits[person];
          const setAt = outfitSetAt[person];
          const freshThisSlot =
            stored !== "auto" && setAt > 0 && outfitSlotKeyAt(setAt) === currentSlot;
          if (freshThisSlot) continue;
          outfits[person] = autoDayOutfit(clock.hour, clock.dayIndex, offset);
          outfitSetAt[person] = now;
          changed = true;
        }
        if ((changed || sleepExpired || workExpired) && ctx.viewer?.isOwner === true) {
          updatedAt = new Date(now);
          const values = {
            id: 1,
            activity,
            vacuumMode: row?.vacuumMode ?? "docked",
            vacuumRoom: row?.vacuumRoom ?? "hall",
            vacuumX: row?.vacuumX ?? 858,
            vacuumY: row?.vacuumY ?? 742,
            tuanFit: row?.tuanFit ?? 0,
            shuFit: row?.shuFit ?? 0,
            tuanOutfit: outfits.tuan,
            shuOutfit: outfits.shu,
            tuanOutfitAt: outfitSetAt.tuan,
            shuOutfitAt: outfitSetAt.shu,
            updatedAt,
          };
          await db
            .insert(schema.homeState)
            .values(values)
            .onConflictDoUpdate({
              target: schema.homeState.id,
              set: {
                activity: values.activity,
                tuanOutfit: values.tuanOutfit,
                shuOutfit: values.shuOutfit,
                tuanOutfitAt: values.tuanOutfitAt,
                shuOutfitAt: values.shuOutfitAt,
                updatedAt: values.updatedAt,
              },
            });
          ctx.invalidateQueries();
        }
      }
      /* Single source for 小小團's age: the backend derives current
         months from the stored baby_age_months + baby_age_at
         (1 real hour = 1 month) and writes the derived value back
         into the same fields, so every client reads one number. */
      const babyAgeAtNow = Date.now();
      const babyMonthsNow = row?.pregStage === "born"
        ? Math.min(360, (row.babyAgeMonths ?? 0) + Math.max(0, babyAgeAtNow - (row.babyAgeAt || babyAgeAtNow)) / 3600000)
        : (row?.babyAgeMonths ?? 0);
      if (row?.pregStage === "born" && ctx.viewer?.isOwner === true) {
        await db.insert(schema.homeState)
          .values({ id: 1, babyAgeMonths: babyMonthsNow, babyAgeAt: babyAgeAtNow, updatedAt: new Date(babyAgeAtNow) })
          .onConflictDoUpdate({ target: schema.homeState.id, set: { babyAgeMonths: babyMonthsNow, babyAgeAt: babyAgeAtNow } });
      }
      return {
        activity,
        vacuum: {
          mode: row?.vacuumMode ?? "docked",
          room: row?.vacuumRoom ?? "hall",
          x: row?.vacuumX ?? 858,
          y: row?.vacuumY ?? 742,
        },
        fitness: { tuan: row?.tuanFit ?? 0, shu: row?.shuFit ?? 0 },
        outfits,
        outfitSetAt,
        dirtyCount: row?.dirtyCount ?? 6,
        pregnancy: {
          stage: (["pregnant", "born"].includes(row?.pregStage ?? "") ? row!.pregStage : "none") as "none" | "pregnant" | "born",
          weeks: row?.pregWeeks ?? 0,
          gender: (row?.pregGender === "boy" ? "boy" : "girl") as "boy" | "girl",
          genderRevealed: (row?.pregGenderRevealed ?? 0) === 1,
          personality: row?.pregPersonality ?? "",
          checkups: row?.pregCheckups ?? 0,
          ultrasoundDone: (row?.pregUltrasoundDone ?? 0) === 1,
          classDone: (row?.pregClassDone ?? 0) === 1,
          bornAt: row?.pregBornAt ?? 0,
          testAttempts: row?.pregTestAttempts ?? 0,
          lastTest: (["positive", "negative"].includes(row?.pregLastTest ?? "") ? row!.pregLastTest : "") as "" | "positive" | "negative",
          lastTestAt: row?.pregLastTestAt ?? 0,
          babyAgeMonths: babyMonthsNow,
          babyAgeAt: babyAgeAtNow,
          updatedAt: row?.pregUpdatedAt ?? 0,
        },
        romance: { json: row?.romanceJson ?? "", updatedAt: row?.romanceUpdatedAt ?? 0 },
        tv: {
          channel: row?.tvChannel ?? 0, date: row?.tvDate ?? "", seconds: row?.tvSeconds ?? 0,
          progress: await db.select().from(schema.tvProgress),
        },
        updated_at: updatedAt ? updatedAt.toISOString() : null,
      };
    },
  }),

  setActivity: defineAction({
    description: "Sets what 小团 and 小鼠 are doing together right now in the home.",
    request: z.object({ activity: activitySchema }),
    response: z.object({ activity: activitySchema }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.homeState)
        .values({ id: 1, activity: args.activity, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: { activity: args.activity, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { activity: args.activity };
    },
  }),
  setRomanceState: defineAction({
    description:
      "Saves 小小团's shared romance and grandchild state so 小團 and 小鼠 see the same girlfriend, affection, marriage and grandchild; a stale write never overwrites a newer one.",
    request: z.object({ json: z.string().max(4000), updatedAt: z.number().min(0) }),
    response: z.object({ json: z.string(), updatedAt: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.homeState).where(eq(schema.homeState.id, 1)).limit(1);
      // Non-household viewers cannot write; return current state quietly
      // instead of erroring the page (no 500, no flash).
      if (viewerPerson(ctx) !== "tuan" && viewerPerson(ctx) !== "shu") {
        return { json: row?.romanceJson ?? "", updatedAt: row?.romanceUpdatedAt ?? 0 };
      }
      const stamp = Math.min(args.updatedAt, Date.now());
      if ((row?.romanceUpdatedAt ?? 0) > stamp) {
        return { json: row?.romanceJson ?? "", updatedAt: row?.romanceUpdatedAt ?? 0 };
      }
      await db.insert(schema.homeState)
        .values({ id: 1, romanceJson: args.json, romanceUpdatedAt: stamp, updatedAt: new Date() })
        .onConflictDoUpdate({ target: schema.homeState.id,
          set: { romanceJson: args.json, romanceUpdatedAt: stamp, updatedAt: new Date() } });
      ctx.invalidateQueries();
      return { json: args.json, updatedAt: stamp };
    },
  }),
  setPregnancyState: defineAction({
    description:
      "Saves 小鼠's shared pregnancy and baby state (test result, weeks, baby age) so 小團 and 小鼠 see the same belly and the same baby at the same age; a stale write from the other phone never overwrites a newer one.",
    request: z.object({ pregnancy: pregnancySchema }),
    response: z.object({ pregnancy: pregnancySchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.homeState).where(eq(schema.homeState.id, 1)).limit(1);
      const p = { ...args.pregnancy, updatedAt: Math.min(args.pregnancy.updatedAt, Date.now()) };
      // Non-household viewers cannot write; quietly keep current state
      // instead of erroring the page (no 500, no flash/reload).
      if (viewerPerson(ctx) !== "tuan" && viewerPerson(ctx) !== "shu") {
        return { pregnancy: p };
      }
      if ((row?.pregUpdatedAt ?? 0) > p.updatedAt) {
        // The other phone already wrote something newer; keep it.
        return {
          pregnancy: {
            stage: (["pregnant", "born"].includes(row!.pregStage) ? row!.pregStage : "none") as "none" | "pregnant" | "born",
            weeks: row!.pregWeeks,
            gender: (row!.pregGender === "boy" ? "boy" : "girl") as "boy" | "girl",
            genderRevealed: row!.pregGenderRevealed === 1,
            personality: row!.pregPersonality,
            checkups: row!.pregCheckups,
            ultrasoundDone: row!.pregUltrasoundDone === 1,
            classDone: row!.pregClassDone === 1,
            bornAt: row!.pregBornAt,
            testAttempts: row!.pregTestAttempts,
            lastTest: (["positive", "negative"].includes(row!.pregLastTest) ? row!.pregLastTest : "") as "" | "positive" | "negative",
            lastTestAt: row!.pregLastTestAt,
            babyAgeMonths: row!.babyAgeMonths,
            babyAgeAt: row!.babyAgeAt,
            updatedAt: row!.pregUpdatedAt,
          },
        };
      }
      const values = {
        pregStage: p.stage, pregWeeks: p.weeks, pregGender: p.gender,
        pregGenderRevealed: p.genderRevealed ? 1 : 0, pregPersonality: p.personality,
        pregCheckups: p.checkups, pregUltrasoundDone: p.ultrasoundDone ? 1 : 0,
        pregClassDone: p.classDone ? 1 : 0, pregBornAt: p.bornAt,
        pregTestAttempts: p.testAttempts, pregLastTest: p.lastTest, pregLastTestAt: p.lastTestAt,
        babyAgeMonths: p.babyAgeMonths, babyAgeAt: p.babyAgeAt, pregUpdatedAt: p.updatedAt,
      };
      await db
        .insert(schema.homeState)
        .values({ id: 1, ...values, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: { ...values, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { pregnancy: p };
    },
  }),
  setTvState: defineAction({
    description:
      "Saves the shared living-room TV state: channel, the daily episode's date and how far into the 30-minute episode they watched, so 小團 and 小鼠 resume the same episode together.",
    request: z.object({
      channel: z.number().int().min(0).max(17),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      seconds: z.number().int().min(0).max(1800),
    }),
    response: z.object({
      tv: z.object({ channel: z.number(), date: z.string(), seconds: z.number() }),
    }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.homeState)
        .values({
          id: 1,
          tvChannel: args.channel,
          tvDate: args.date,
          tvSeconds: args.seconds,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: {
            tvChannel: args.channel,
            tvDate: args.date,
            tvSeconds: args.seconds,
            updatedAt: new Date(),
          },
        });
      await db
        .insert(schema.tvProgress)
        .values({ channel: args.channel, date: args.date, seconds: args.seconds })
        .onConflictDoUpdate({
          target: schema.tvProgress.channel,
          set: { date: args.date, seconds: args.seconds },
        });
      ctx.invalidateQueries();
      return { tv: args };
    },
  }),
  wechatReply: defineAction({
    description: "Writes the WeChat reply the other person (小團, 小鼠 or a friend) sends back, answering what was actually typed — questions, plans, feelings — in Traditional Chinese, different every time.",
    request: z.object({
      fromName: z.string().trim().min(1).max(20),
      toName: z.string().trim().min(1).max(20),
      toRole: z.string().max(60),
      text: z.string().trim().min(1).max(500),
      history: z.array(z.object({ who: z.string().max(20), text: z.string().max(300) })).max(10),
    }),
    response: z.object({ reply: z.string() }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const history = args.history.map((m) => `${m.who}：${m.text}`).join("\n");
      const reply = await ctx.inference.complete(
        `你是${args.toName}（${args.toRole}），正在微信上和${args.fromName}聊天。你們住在阿德萊德的小家，有一隻英長金漸層貓 libie。\n` +
        (history ? `最近的聊天記錄：\n${history}\n` : "") +
        `${args.fromName}剛剛說：「${args.text}」\n` +
        `請以${args.toName}的身份回覆：認真回答對方問的、約的時間地點要回應並定下來、對方開心就一起開心、傷心就安慰陪伴。` +
        `像真人微信聊天一樣自然，一到三句，繁體書面中文，不要廣東話，不要加引號或名字前綴，每次說法都不同。`,
        { schema: z.string(), timeout_secs: 30 },
      );
      return { reply: reply.trim().slice(0, 300) };
    },
  }),
  recordMissedCall: defineAction({
    description: "Records a missed WeChat call on the phone that missed it (小團 and 小鼠 each have their own phone).",
    request: z.object({ contact: z.string().trim().min(1).max(40), kind: z.enum(["voice", "video"]), owner: z.enum(["tuan", "shu"]) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      /* The missed call belongs to the callee's phone (args.owner):
         whoever dialled, the record lands on the phone that rang. */
      requireHousehold(ctx);
      /* Only the phone's owner records its missed calls; when the other
         person dialled, the contact is derived from the verified viewer
         so nobody can plant calls impersonating someone else. */
      const me = viewerPerson(ctx);
      if (!me) return { ok: false };
      const owner = args.owner === me ? me : args.owner;
      const contact = owner === me ? args.contact : me === "tuan" ? "小團" : "小鼠";
      const db = ctx.db<typeof schema>();
      await db.insert(schema.missedCalls).values({ contact, kind: args.kind, at: Date.now(), owner });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  listMissedCalls: defineAction({
    description: "Lists recent missed WeChat calls for one phone (小團 or 小鼠).",
    request: z.object({ owner: z.enum(["tuan", "shu"]) }),
    response: z.object({ calls: z.array(z.object({ id: z.number(), contact: z.string(), kind: z.string(), at: z.number() })) }),
    async handler(ctx, args) {
      if (viewerPerson(ctx) !== args.owner) throw new Error("只能看自己手機的未接來電");
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.missedCalls).where(eq(schema.missedCalls.owner, args.owner)).orderBy(desc(schema.missedCalls.at)).limit(10);
      return { calls: rows.map((r) => ({ id: r.id, contact: r.contact, kind: r.kind, at: r.at })) };
    },
  }),
  setVacuum: defineAction({
    description: "Saves the robot vacuum remote state: mode, room and position in the home.",
    request: vacuumSchema,
    response: z.object({ vacuum: vacuumSchema }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.homeState)
        .values({
          id: 1,
          activity: "auto",
          vacuumMode: args.mode,
          vacuumRoom: args.room,
          vacuumX: args.x,
          vacuumY: args.y,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: {
            vacuumMode: args.mode,
            vacuumRoom: args.room,
            vacuumX: args.x,
            vacuumY: args.y,
            updatedAt: new Date(),
          },
        });
      ctx.invalidateQueries();
      return { vacuum: args };
    },
  }),
  recordWorkout: defineAction({
    description: "Records one shared workout for 小团 and 小鼠; their fitness levels rise and bodies get fitter.",
    request: z.object({ count: z.number().int().min(1).max(3).default(1) }),
    response: z.object({ fitness: z.object({ tuan: z.number(), shu: z.number() }) }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.homeState)
        .where(eq(schema.homeState.id, 1))
        .limit(1);
      const tuan = Math.min((row?.tuanFit ?? 0) + args.count, 999);
      const shu = Math.min((row?.shuFit ?? 0) + args.count, 999);
      await db
        .insert(schema.homeState)
        .values({ id: 1, activity: "workout", tuanFit: tuan, shuFit: shu, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: { tuanFit: tuan, shuFit: shu, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { fitness: { tuan, shu } };
    },
  }),
  setOutfit: defineAction({
    description: "Saves 小团 or 小鼠's chosen outfit from the wardrobe with the time it was picked, or 'auto' to follow the time-of-day outfit (day clothes by day, pajamas at night).",
    request: z.object({
      person: z.enum(["tuan", "shu"]),
      outfit: z.enum(["auto", "home", "outing", "sport", "pajamas", "formal"]),
    }),
    response: z.object({ outfits: z.object({ tuan: z.string(), shu: z.string() }) }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.homeState)
        .where(eq(schema.homeState.id, 1))
        .limit(1);
      const outfits = {
        tuan: args.person === "tuan" ? args.outfit : (row?.tuanOutfit ?? "auto"),
        shu: args.person === "shu" ? args.outfit : (row?.shuOutfit ?? "auto"),
      };
      /* Stamp when this person's outfit was picked: a hand-picked outfit
         holds only for its current day/night slot, then the auto
         time-slot outfit overrides the retained one. */
      const outfitSetAt = {
        tuan: args.person === "tuan" ? Date.now() : (row?.tuanOutfitAt ?? 0),
        shu: args.person === "shu" ? Date.now() : (row?.shuOutfitAt ?? 0),
      };
      await db
        .insert(schema.homeState)
        .values({
          id: 1, activity: "auto",
          tuanOutfit: outfits.tuan, shuOutfit: outfits.shu,
          tuanOutfitAt: outfitSetAt.tuan, shuOutfitAt: outfitSetAt.shu,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: {
            tuanOutfit: outfits.tuan, shuOutfit: outfits.shu,
            tuanOutfitAt: outfitSetAt.tuan, shuOutfitAt: outfitSetAt.shu,
            updatedAt: new Date(),
          },
        });
      ctx.invalidateQueries();
      return { outfits };
    },
  }),
  changeDirtyCount: defineAction({
    description: "Adds to the shared dirty-laundry basket (a bath for two adds 2 dirty clothes on undressing and 2 used towels after drying off, one outfit change adds 1) or takes one washer load of 8 out of it; the count persists so showers keep adding up.",
    request: z.object({
      delta: z.number().int().min(-8).max(2).refine((d) => d !== 0),
    }),
    response: z.object({ dirtyCount: z.number() }),
    async handler(ctx, args) {
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.homeState)
        .where(eq(schema.homeState.id, 1))
        .limit(1);
      /* 8 is one washer load, not a basket cap: clothes beyond a load
         stay in the basket for the next wash instead of vanishing. */
      const dirtyCount = Math.max(0, Math.min(99, (row?.dirtyCount ?? 6) + args.delta));
      await db
        .insert(schema.homeState)
        .values({ id: 1, dirtyCount, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.homeState.id,
          set: { dirtyCount, updatedAt: new Date() },
        });
      ctx.invalidateQueries();
      return { dirtyCount };
    },
  }),

  getSyncData: defineAction({
    description:
      "Reads the fridge calendar （小團+小鼠 synced real events), Charlie's weekly recipes, this week's discounted games and each feed's sync status.",
    request: z.object({}),
    response: z.object({
      events: z.array(z.object({
        id: z.string(),
        person: personSchema,
        title: z.string(),
        startAt: z.number(),
        endAt: z.number().nullable(),
        allDay: z.boolean(),
        location: z.string(),
        source: z.string(),
      })),
      recipes: z.array(z.object({
        dayIndex: z.number(),
        dish: z.string(),
        detail: z.string(),
        updatedBy: z.string(),
      })),
      deals: z.array(z.object({
        appId: z.number(),
        name: z.string(),
        discountPercent: z.number(),
        originalPriceCents: z.number(),
        finalPriceCents: z.number(),
        currency: z.string(),
        image: z.string().nullable(),
        imageUrl: z.string(),
        storeUrl: z.string(),
        discountExpiration: z.number().nullable(),
        coop: z.boolean(),
        multiplayer: z.boolean(),
      })),
      ownedAppIds: z.array(z.number()),
      meta: z.array(z.object({
        key: z.string(),
        status: z.string(),
        message: z.string(),
        syncedAt: z.number().nullable(),
      })),
      viewerPerson: z.enum(["tuan", "shu"]).nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const since = Date.now() - 36 * 60 * 60 * 1000;
      const eventRows = await db
        .select()
        .from(schema.calendarEvents)
        .where(gte(schema.calendarEvents.startAt, since))
        .orderBy(asc(schema.calendarEvents.startAt))
        .limit(120);
      const recipeRows = await db
        .select()
        .from(schema.weeklyRecipes)
        .orderBy(asc(schema.weeklyRecipes.dayIndex));
      const dealRows = await db
        .select()
        .from(schema.gameDeals)
        .orderBy(desc(schema.gameDeals.discountPercent));
      const metaRows = await db.select().from(schema.syncMeta);
      const ownedRows = await db.select().from(schema.ownedGames);
      const ownedIds = new Set(ownedRows.map((row) => row.appId));
      const visibleDeals = dealRows
        .filter((row) => !ownedIds.has(row.appId))
        .sort((a, b) =>
          b.coop - a.coop ||
          b.multiplayer - a.multiplayer ||
          b.discountPercent - a.discountPercent,
        );
      const deals = await Promise.all(visibleDeals.map(async (row) => ({
        appId: row.appId,
        name: row.name,
        discountPercent: row.discountPercent,
        originalPriceCents: row.originalPriceCents,
        finalPriceCents: row.finalPriceCents,
        currency: row.currency,
        // No capsule art is stored as a blob (a stored cover once
        // blocked sharing the home); imageUrl is Steam's own capsule
        // address from the store API, which the client renders with a
        // constructed-address fallback for older rows.
        image: null,
        imageUrl: row.imageUrl,
        storeUrl: row.storeUrl,
        discountExpiration: row.discountExpiration,
        coop: row.coop === 1,
        multiplayer: row.multiplayer === 1,
      })));
      const who = viewerPerson(ctx);
      const trusted = who === "tuan" || who === "shu";
      const visibleRows = trusted
        ? eventRows.filter((row) => !isCharlieOnlyFlight(row.person, row.title, row.startAt))
        : [];
      /* The stored sync message can carry a stale count (it once said
         已同步 4 件 while the panel listed 小鼠's 3, because the hidden
         EXAMPLEFLIGHT copy was counted). Rewrite the count from the rows
         actually returned here, overall and per source, so the meta
         line and the list can never disagree. */
      const correctedMessage = (key: string, status: string, message: string): string => {
        if (status !== "ok" || !message.includes("件事項")) return message;
        const parts = key.split(":");
        if (parts[0] !== "calendar" || (parts[1] !== "tuan" && parts[1] !== "shu")) {
          return message;
        }
        const count = visibleRows.filter(
          (row) =>
            row.person === parts[1] &&
            (parts.length < 3 || normalizeSource(row.source) === parts[2]),
        ).length;
        return message.replace(/已同步 \d+ 件事項/, `已同步 ${count} 件事項`);
      };
      return {
        events: visibleRows.map((row) => ({
          id: row.id,
          person: row.person,
          title: row.title,
          startAt: row.startAt,
          endAt: row.endAt,
          allDay: row.allDay === 1,
          location: row.location,
          source: row.source,
        })),
        recipes: Array.from({ length: 7 }, (_, dayIndex) => {
          if (!trusted) return { dayIndex, dish: "", detail: "", updatedBy: "" };
          const row = recipeRows.find((r) => r.dayIndex === dayIndex);
          return {
            dayIndex,
            dish: row?.dish ?? "",
            detail: row?.detail ?? "",
            updatedBy: row?.updatedBy ?? "",
          };
        }),
        deals,
        ownedAppIds: [...ownedIds],
        meta: metaRows
          .filter((row) => !row.key.startsWith("token:") && (trusted || row.key === "games"))
          .map((row) => ({
          key: row.key,
          // A sync that never reported back must not wedge the panel in
          // "syncing" forever: after five minutes it reads as unfinished
          // and the refresh button comes back.
          status:
            row.status === "syncing" &&
            row.syncedAt !== null &&
            Date.now() - row.syncedAt > 5 * 60 * 1000
              ? "stale"
              : row.status,
          message: correctedMessage(row.key, row.status, row.message),
          syncedAt: row.syncedAt,
        })),
        viewerPerson: who === "tuan" || who === "shu" ? who : null,
      };
    },
  }),

  saveCalendarEvents: defineAction({
    description:
      "Saves one person's real calendar events into the fridge calendar, replacing that person's previous events from the same source. 小鼠 is the owner (Pinky), 小團 is Charlie; each side syncs only its own calendar.",
    request: z.object({
      person: personSchema,
      source: z.string().trim().min(1).max(60),
      status: z.enum(["ok", "not_connected", "error"]).default("ok"),
      message: z.string().trim().max(300).default(""),
      events: z.array(calendarEventInput).max(120).default([]),
      syncToken: z.string().trim().max(80).optional(),
    }),
    response: z.object({ saved: z.number(), person: personSchema }),
    async handler(ctx, args) {
      const viaToken = await checkSyncToken(
        ctx,
        `calendar:${args.person}`,
        args.syncToken,
      );
      if (!canWritePerson(ctx, args.person) && !viaToken) {
        throw new Error("只能同步自己的日曆");
      }
      const db = ctx.db<typeof schema>();
      const now = Date.now();
      const source = normalizeSource(args.source);
      if (args.status === "ok") {
        for (const alias of SOURCE_ALIASES[source] ?? [source]) {
          await db
            .delete(schema.calendarEvents)
            .where(and(
              eq(schema.calendarEvents.person, args.person),
              eq(schema.calendarEvents.source, alias),
            ));
        }
        const rows = args.events.flatMap((event, index) => {
          const startAt = parseEventTime(event.start, event.allDay);
          if (startAt === null) return [];
          if (isCharlieOnlyFlight(args.person, event.title, startAt)) return [];
          return [{
            id: `${args.person}:${source}:${event.externalId ?? `${startAt}-${index}`}`,
            person: args.person,
            title: event.title,
            startAt,
            endAt: event.end ? parseEventTime(event.end, event.allDay) : null,
            allDay: event.allDay ? 1 : 0,
            location: event.location,
            source,
            updatedAt: now,
          }];
        });
        const uniqueRows = [...new Map(rows.map((row) => [row.id, row])).values()];
        if (uniqueRows.length > 0) {
          await db.insert(schema.calendarEvents).values(uniqueRows);
        }
        await setSyncMeta(
          ctx,
          `calendar:${args.person}:${source}`,
          "ok",
          `已同步 ${uniqueRows.length} 件事項`,
        );
        await recomputeCalendarOverall(ctx, args.person);
        if (viaToken) {
          await consumeSyncToken(ctx, `calendar:${args.person}`, args.syncToken, source);
        }
        ctx.invalidateQueries();
        return { saved: uniqueRows.length, person: args.person };
      }
      if (source !== "none") {
        await setSyncMeta(
          ctx,
          `calendar:${args.person}:${source}`,
          args.status,
          args.message,
        );
      }
      await recomputeCalendarOverall(ctx, args.person);
      if (viaToken) {
        await consumeSyncToken(ctx, `calendar:${args.person}`, args.syncToken, source);
      }
      ctx.invalidateQueries();
      return { saved: 0, person: args.person };
    },
  }),

  refreshCalendar: defineAction({
    description:
      "Starts a background sync of one person's real calendar (Google Calendar / phone calendar, next 14 days) into the fridge calendar. 小團 (Charlie) can only start his own sync; 小鼠 (the owner) can start either person's, which is also how the daily scheduled syncs run.",
    request: z.object({ person: personSchema }),
    response: z.object({ started: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const who = viewerPerson(ctx);
      if (who === null) return { started: false, message: "沒有權限同步日曆" };
      /* Starting 小鼠's sync drives the owner's agent to read her
         connected Google and phone calendars, so only 小鼠 herself
         may start it; 小團 starting his own (or 小鼠 starting his,
         asking his side to read his calendars) stays as before. */
      if (who === "tuan" && args.person === "shu") {
        return { started: false, message: "小鼠的日曆由小鼠自己同步" };
      }
      const token = await issueSyncToken(
        ctx,
        `calendar:${args.person}`,
        CALENDAR_SYNC_SOURCES[args.person],
      );
      const message = calendarSyncMessage(args.person, token);
      const result = await ctx.agent.spawnTask(message, {
        expectsAction: "saveCalendarEvents",
        dedupeKey: `calendar-sync-${args.person}`,
      });
      if (!result.ok) {
        return { started: false, message: "同步尚未開始，無需刷新，稍後再按一次。" };
      }
      await setSyncMeta(
        ctx,
        `calendar:${args.person}`,
        "syncing",
        args.person === "shu" ? "正在同步小鼠日曆…" : "等待小團那邊同步日曆…",
      );
      ctx.invalidateQueries();
      return {
        started: true,
        message: args.person === "shu"
          ? "正在同步小鼠的真實日曆，稍後冰箱日曆會更新"
          : "已請小團同步他的日曆，稍後會更新",
      };
    },
  }),

  addCalendarEvent: defineAction({
    description: "Adds one event by hand to your own side of the fridge calendar.",
    request: z.object({
      person: personSchema,
      title: z.string().trim().min(1).max(200),
      start: z.string().trim().min(8).max(40),
      end: z.string().trim().max(40).optional(),
      allDay: z.boolean().default(false),
      location: z.string().trim().max(200).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      if (viewerPerson(ctx) !== args.person) throw new Error("只能新增自己的事項");
      const startAt = parseEventTime(args.start, args.allDay);
      if (startAt === null) throw new Error("日期時間不正確");
      const db = ctx.db<typeof schema>();
      await db.insert(schema.calendarEvents).values({
        id: `${args.person}:manual:${Date.now()}`,
        person: args.person,
        title: args.title,
        startAt,
        endAt: args.end ? parseEventTime(args.end, args.allDay) : null,
        allDay: args.allDay ? 1 : 0,
        location: args.location,
        source: "manual",
        updatedAt: Date.now(),
      });
      await recomputeCalendarOverall(ctx, args.person);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCalendarEvent: defineAction({
    description: "Removes one hand-added event from your own side of the fridge calendar.",
    request: z.object({ id: z.string().trim().min(1).max(300) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.calendarEvents)
        .where(eq(schema.calendarEvents.id, args.id))
        .limit(1);
      if (!row) return { ok: true };
      if (viewerPerson(ctx) !== row.person) throw new Error("只能刪除自己的事項");
      await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, args.id));
      await recomputeCalendarOverall(ctx, row.person);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveWeeklyRecipes: defineAction({
    description:
      "Saves Charlie's one-week recipe board into the kitchen (7 days, Monday first), replacing the previous week. Used to sync from Charlie's 一周菜譜 space.",
    request: z.object({
      status: z.enum(["ok", "not_connected", "error"]).default("ok"),
      message: z.string().trim().max(300).default(""),
      recipes: z.array(z.object({
        dayIndex: z.number().int().min(0).max(6),
        dish: z.string().trim().max(120),
        detail: z.string().trim().max(1000).default(""),
      })).max(7).default([]),
      syncToken: z.string().trim().max(80).optional(),
    }),
    response: z.object({ saved: z.number() }),
    async handler(ctx, args) {
      const who = viewerPerson(ctx);
      const viaToken = await checkSyncToken(ctx, "recipes", args.syncToken);
      if (who === null && !viaToken) {
        throw new Error("沒有權限同步菜譜");
      }
      if (args.status !== "ok") {
        await setSyncMeta(ctx, "recipes", args.status, args.message);
        if (viaToken) await consumeSyncToken(ctx, "recipes", args.syncToken);
        ctx.invalidateQueries();
        return { saved: 0 };
      }
      const db = ctx.db<typeof schema>();
      const now = Date.now();
      const updatedBy = who === "tuan" ? "小團" : who === "shu" ? "小鼠" : "同步";
      for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
        const recipe = args.recipes.find((r) => r.dayIndex === dayIndex);
        await db
          .insert(schema.weeklyRecipes)
          .values({
            dayIndex,
            dish: recipe?.dish ?? "",
            detail: recipe?.detail ?? "",
            updatedBy,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: schema.weeklyRecipes.dayIndex,
            set: {
              dish: recipe?.dish ?? "",
              detail: recipe?.detail ?? "",
              updatedBy,
              updatedAt: now,
            },
          });
      }
      await setSyncMeta(
        ctx,
        "recipes",
        "ok",
        args.message || "已同步一周菜譜",
      );
      if (viaToken) await consumeSyncToken(ctx, "recipes", args.syncToken);
      ctx.invalidateQueries();
      return { saved: args.recipes.filter((r) => r.dish).length };
    },
  }),

  setRecipeDay: defineAction({
    description: "Sets one day's dish on the shared weekly recipe board in the kitchen.",
    request: z.object({
      dayIndex: z.number().int().min(0).max(6),
      dish: z.string().trim().max(120),
      detail: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const who = viewerPerson(ctx);
      if (who !== "tuan" && who !== "shu") throw new Error("沒有權限修改菜譜");
      const db = ctx.db<typeof schema>();
      const updatedBy = who === "tuan" ? "小團" : who === "shu" ? "小鼠" : "同步";
      await db
        .insert(schema.weeklyRecipes)
        .values({
          dayIndex: args.dayIndex,
          dish: args.dish,
          detail: args.detail,
          updatedBy,
          updatedAt: Date.now(),
        })
        .onConflictDoUpdate({
          target: schema.weeklyRecipes.dayIndex,
          set: { dish: args.dish, detail: args.detail, updatedBy, updatedAt: Date.now() },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  refreshRecipes: defineAction({
    description:
      "Starts a background sync of Charlie's one-week recipe space （雙人遊戲與一周餐食） into the kitchen recipe board.",
    request: z.object({}),
    response: z.object({ started: z.boolean(), message: z.string() }),
    async handler(ctx) {
      const who = viewerPerson(ctx);
      if (who === null) return { started: false, message: "沒有權限同步菜譜" };
      const token = await issueSyncToken(ctx, "recipes");
      const result = await ctx.agent.spawnTask(
        recipesSyncMessage(token),
        { expectsAction: "saveWeeklyRecipes", dedupeKey: "recipes-sync" },
      );
      if (!result.ok) return { started: false, message: "同步尚未開始，無需刷新，稍後再按一次。" };
      await setSyncMeta(ctx, "recipes", "syncing", "正在同步 Charlie 一周菜譜…");
      ctx.invalidateQueries();
      return { started: true, message: "正在同步 Charlie 的一周菜譜，稍後廚房會更新" };
    },
  }),

  refreshGameDeals: defineAction({
    description:
      "Fetches this week's discounted games from the Steam store (Australian prices) for the desk computer, co-op and multiplayer first, released games only.",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), count: z.number(), message: z.string() }),
    async handler(ctx) {
      // Deprecated capsule art goes first, whoever asks: one stored cover
      // blocked sharing the home, and removing it needs no household check.
      try {
        for (const blob of await ctx.blobs.list("game-deals/")) {
          await ctx.blobs.delete(blob.key);
        }
      } catch {
        // the fetch below still replaces the rows that referenced them
      }
      requireHousehold(ctx);
      const db = ctx.db<typeof schema>();
      try {
        // Candidate pool: the featured specials (they carry the real
        // discount end time) plus a co-op specials search, so the board
        // is not stuck with whatever single-player titles headline.
        const featured = await fetch(
          "https://store.steampowered.com/api/featuredcategories?cc=au&l=zh-tw",
          { headers: { accept: "application/json" } },
        );
        if (!featured.ok) throw new Error(`Steam 回應 ${featured.status}`);
        const featuredData = (await featured.json()) as {
          specials?: {
            items?: {
              id?: number;
              discount_expiration?: number;
            }[];
          };
        };
        const expirationById = new Map<number, number>();
        const candidateIds: number[] = [];
        for (const item of featuredData.specials?.items ?? []) {
          if (typeof item.id !== "number") continue;
          candidateIds.push(item.id);
          if (item.discount_expiration) {
            expirationById.set(item.id, item.discount_expiration * 1000);
          }
        }
        const searchCandidates = async (start: number): Promise<number[]> => {
          try {
            const search = await fetch(
              `https://store.steampowered.com/search/results/?query&start=${start}&count=30&specials=1&cc=au&l=zh-tw&infinite=1&category3=9`,
              { headers: { accept: "application/json", "user-agent": "Mozilla/5.0" } },
            );
            if (!search.ok) return [];
            const searchData = (await search.json()) as { results_html?: string };
            const ids: number[] = [];
            for (const match of (searchData.results_html ?? "").matchAll(
              /data-ds-appid="(\d+)"/g,
            )) {
              const appId = Number(match[1]);
              if (Number.isFinite(appId) && !ids.includes(appId)) ids.push(appId);
            }
            return ids;
          } catch {
            return []; // featured specials alone still make a valid board
          }
        };
        for (const appId of await searchCandidates(0)) {
          if (!candidateIds.includes(appId)) candidateIds.push(appId);
        }
        if (candidateIds.length === 0) throw new Error("Steam 暫時沒有打折遊戲資料");

        /* The store browse API carries what appdetails does not: the
           real discount end date for every special (featured or not),
           the capsule art address (newer games live under a hashed
           folder, so an address built from the appId alone 404s), and
           the release date — a pre-purchase title like Forza Horizon 6
           reports coming_soon=false in appdetails, but its release
           date is still in the future with no early-access period. */
        interface BrowseInfo {
          discountEnd: number | null;
          coverUrl: string;
          unreleased: boolean;
        }
        const browseById = new Map<number, BrowseInfo>();
        const fetchBrowse = async (ids: number[]): Promise<void> => {
          try {
            const input = {
              ids: ids.map((appid) => ({ appid })),
              context: { language: "english", country_code: "AU", steam_realm: 1 },
              data_request: { include_assets: true, include_release: true },
            };
            const response = await fetch(
              `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`,
              { headers: { accept: "application/json" } },
            );
            if (!response.ok) return;
            const data = (await response.json()) as {
              response?: {
                store_items?: {
                  appid?: number;
                  assets?: { asset_url_format?: string; main_capsule?: string };
                  release?: {
                    steam_release_date?: number;
                    release_from_early_access_date?: number;
                  };
                  best_purchase_option?: {
                    active_discounts?: { discount_end_date?: number }[];
                  };
                }[];
              };
            };
            for (const item of data.response?.store_items ?? []) {
              if (typeof item.appid !== "number") continue;
              const ends = (item.best_purchase_option?.active_discounts ?? [])
                .map((d) => d.discount_end_date ?? 0)
                .filter((end) => end > 0);
              const format = item.assets?.asset_url_format ?? "";
              const capsule = item.assets?.main_capsule ?? "";
              const coverUrl =
                format.startsWith("steam/apps/") && capsule
                  ? `https://shared.akamai.steamstatic.com/store_item_assets/${format.replace("${FILENAME}", capsule)}`
                  : "";
              const release = item.release;
              browseById.set(item.appid, {
                discountEnd: ends.length ? Math.min(...ends) * 1000 : null,
                coverUrl,
                unreleased:
                  typeof release?.steam_release_date === "number" &&
                  release.steam_release_date * 1000 > Date.now() &&
                  !release.release_from_early_access_date,
              });
            }
          } catch {
            // appdetails alone still makes a valid board; deadlines and
            // covers fall back to the featured data and built addresses
          }
        };
        await fetchBrowse(candidateIds);

        type DealRow = typeof schema.gameDeals.$inferInsert;
        const fetchDeal = async (appId: number): Promise<DealRow | null> => {
          try {
            const detailResponse = await fetch(
              `https://store.steampowered.com/api/appdetails?appids=${appId}&cc=au&l=zh-tw&filters=basic,price_overview,categories,release_date`,
              { headers: { accept: "application/json" } },
            );
            if (!detailResponse.ok) return null;
            const detail = (await detailResponse.json()) as Record<
              string,
              {
                success?: boolean;
                data?: {
                  name?: string;
                  type?: string;
                  price_overview?: {
                    currency?: string;
                    initial?: number;
                    final?: number;
                    discount_percent?: number;
                  };
                  categories?: { id?: number }[];
                  release_date?: { coming_soon?: boolean };
                };
              }
            >;
            const data = detail[String(appId)]?.data;
            const price = data?.price_overview;
            const browse = browseById.get(appId);
            // Released games only (pre-purchase titles included in the
            // exclusion), really discounted, priced in AUD. Known
            // unreleased titles are named outright as well as caught
            // by their future release date, so they never take one of
            // the twelve slots the board then has to hide.
            if (
              !data?.name ||
              data.type !== "game" ||
              data.release_date?.coming_soon ||
              browse?.unreleased ||
              appId === 2483190 || // Forza Horizon 6, not out yet
              appId === 2288340 || // ACE COMBAT 8, not out yet
              /Forza Horizon 6|FC\s*27|ACE COMBAT 8/i.test(data.name) ||
              !price ||
              (price.discount_percent ?? 0) <= 0 ||
              typeof price.initial !== "number" ||
              typeof price.final !== "number"
            ) {
              return null;
            }
            const categoryIds = new Set((data.categories ?? []).map((c) => c.id));
            // Capsule art is linked from Steam, never stored as a blob.
            const imageBlobKey: string | null = null;
            return {
              appId,
              name: data.name,
              discountPercent: price.discount_percent as number,
              originalPriceCents: price.initial,
              finalPriceCents: price.final,
              currency: price.currency ?? "AUD",
              imageBlobKey,
              imageUrl: browse?.coverUrl ?? "",
              storeUrl: `https://store.steampowered.com/app/${appId}`,
              discountExpiration:
                expirationById.get(appId) ?? browse?.discountEnd ?? null,
              coop: [9, 38, 39, 48].some((id) => categoryIds.has(id)) ? 1 : 0,
              multiplayer: [1, 27, 36, 49].some((id) => categoryIds.has(id)) ? 1 : 0,
              fetchedAt: Date.now(),
            };
          } catch {
            return null;
          }
        };
        // Small batches so Steam does not rate-limit the detail calls.
        const deals: DealRow[] = [];
        const collect = async (ids: number[]): Promise<void> => {
          for (let i = 0; i < ids.length; i += 4) {
            const batch = await Promise.all(ids.slice(i, i + 4).map(fetchDeal));
            for (const deal of batch) if (deal) deals.push(deal);
          }
        };
        await collect(candidateIds);
        if (deals.length < 12) {
          // Unreleased and non-game candidates ate into the pool:
          // one more co-op specials page so the board keeps twelve.
          const more = (await searchCandidates(30)).filter(
            (appId) => !candidateIds.includes(appId),
          );
          if (more.length) {
            await fetchBrowse(more);
            await collect(more);
          }
        }
        if (deals.length === 0) throw new Error("Steam 暫時沒有打折遊戲資料");
        deals.sort(
          (a, b) =>
            (b.coop ?? 0) - (a.coop ?? 0) ||
            (b.multiplayer ?? 0) - (a.multiplayer ?? 0) ||
            // Prefer games whose real discount end time Steam publishes.
            Number(b.discountExpiration != null) -
              Number(a.discountExpiration != null) ||
            b.discountPercent - a.discountPercent,
        );
        const rows = deals.slice(0, 12);
        await db.delete(schema.gameDeals);
        await db.insert(schema.gameDeals).values(rows);
        const coopCount = rows.filter((row) => row.coop === 1).length;
        await setSyncMeta(
          ctx,
          "games",
          "ok",
          `Steam 本週打折 ${rows.length} 款（澳元，雙人合作 ${coopCount} 款優先）`,
        );
        ctx.invalidateQueries();
        return { ok: true, count: rows.length, message: `已更新 ${rows.length} 款打折遊戲` };
      } catch (error) {
        const message = error instanceof Error ? error.message : "無法取得打折遊戲";
        await setSyncMeta(ctx, "games", "error", message);
        ctx.invalidateQueries();
        return { ok: false, count: 0, message };
      }
    },
  }),
  markGameOwned: defineAction({
    description:
      "Marks a discounted game as already owned (or restores it), so owned games stop showing in the deals list.",
    request: z.object({
      appId: z.number().int().positive(),
      owned: z.boolean(),
    }),
    response: z.object({ ok: z.boolean(), ownedAppIds: z.array(z.number()) }),
    async handler(ctx, args) {
      const who = viewerPerson(ctx);
      if (who !== "tuan" && who !== "shu") throw new Error("沒有權限標記已擁有遊戲");
      const db = ctx.db<typeof schema>();
      if (args.owned) {
        await db
          .insert(schema.ownedGames)
          .values({
            appId: args.appId,
            markedBy: who === "tuan" ? "小團" : who === "shu" ? "小鼠" : "同步",
            markedAt: Date.now(),
          })
          .onConflictDoNothing();
      } else {
        await db
          .delete(schema.ownedGames)
          .where(eq(schema.ownedGames.appId, args.appId));
      }
      const ownedRows = await db.select().from(schema.ownedGames);
      ctx.invalidateQueries();
      return { ok: true, ownedAppIds: ownedRows.map((row) => row.appId) };
    },
  }),

  refreshAllSync: defineAction({
    description:
      "Starts a full background sync of the shared boards: Charlie's weekly recipes and the caller's own real calendar, plus 小鼠's calendar when 小鼠 (the owner) is the caller. 小團 (Charlie) calling this never starts a read of 小鼠's calendars.",
    request: z.object({}),
    response: z.object({ started: z.boolean(), message: z.string() }),
    async handler(ctx) {
      const who = viewerPerson(ctx);
      if (who === null) return { started: false, message: "沒有權限同步" };
      /* Same rule as refreshCalendar: only 小鼠 starts the sync that
         reads her connected calendars. 小團's full sync covers his
         own calendar and the shared recipes. */
      const includeShu = who === "shu";
      const [tuanToken, recipesToken, shuToken] = await Promise.all([
        issueSyncToken(ctx, "calendar:tuan", CALENDAR_SYNC_SOURCES.tuan),
        issueSyncToken(ctx, "recipes"),
        includeShu
          ? issueSyncToken(ctx, "calendar:shu", CALENDAR_SYNC_SOURCES.shu)
          : Promise.resolve(null),
      ]);
      const [tuan, recipes, shu] = await Promise.all([
        ctx.agent.spawnTask(calendarSyncMessage("tuan", tuanToken), {
          expectsAction: "saveCalendarEvents",
          dedupeKey: "calendar-sync-tuan",
        }),
        ctx.agent.spawnTask(recipesSyncMessage(recipesToken), {
          expectsAction: "saveWeeklyRecipes",
          dedupeKey: "recipes-sync",
        }),
        shuToken
          ? ctx.agent.spawnTask(calendarSyncMessage("shu", shuToken), {
              expectsAction: "saveCalendarEvents",
              dedupeKey: "calendar-sync-shu",
            })
          : Promise.resolve(null),
      ]);
      if (includeShu) {
        await setSyncMeta(ctx, "calendar:shu", "syncing", "正在同步小鼠日曆…");
      }
      await setSyncMeta(ctx, "calendar:tuan", "syncing", "等待小團那邊同步日曆…");
      await setSyncMeta(ctx, "recipes", "syncing", "正在同步 Charlie 一周菜譜…");
      ctx.invalidateQueries();
      const started = [shu, tuan, recipes].filter((r) => r?.ok).length;
      return {
        started: started > 0,
        message: includeShu
          ? `已開始 ${started} 項同步（兩人日曆 + 一周菜譜），稍後會更新`
          : `已開始 ${started} 項同步（小團日曆 + 一周菜譜），稍後會更新`,
      };
    },
  }),
} satisfies ActionsModule;
