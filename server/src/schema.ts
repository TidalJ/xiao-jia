import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const ACTIVITY_IDS = [
  "auto",
  "sleep",
  "cook",
  "eat",
  "work",
  "sofa",
  "balcony",
  "spa",
  "cat",
  "phone",
  "workout",
  "wellness",
] as const;

export const VACUUM_MODES = ["docked", "cleaning", "paused", "manual"] as const;
export const VACUUM_ROOMS = ["master", "living", "kitchen", "leisure", "guest", "hall"] as const;

export const homeState = sqliteTable("home_state", {
  id: integer("id").primaryKey(),
  activity: text("activity", { enum: ACTIVITY_IDS }).notNull().default("auto"),
  vacuumMode: text("vacuum_mode", { enum: VACUUM_MODES }).notNull().default("docked"),
  vacuumRoom: text("vacuum_room", { enum: VACUUM_ROOMS }).notNull().default("hall"),
  vacuumX: real("vacuum_x").notNull().default(858),
  vacuumY: real("vacuum_y").notNull().default(742),
  tuanFit: integer("tuan_fit").notNull().default(0),
  tuanOutfit: text("tuan_outfit").notNull().default("auto"),
  shuOutfit: text("shu_outfit").notNull().default("auto"),
  /* When each outfit was last picked by hand (epoch ms; 0 = never / legacy).
     A hand-picked outfit only holds for the day/night slot it was picked
     in; after that the auto time-slot outfit takes over, so last night's
     pajamas never carry into the morning. */
  tuanOutfitAt: integer("tuan_outfit_at").notNull().default(0),
  shuOutfitAt: integer("shu_outfit_at").notNull().default(0),
  shuFit: integer("shu_fit").notNull().default(0),
  /* Dirty clothes waiting in the basket. Persisted (not page state) so
     showers keep adding up across reopening the home and both people
     see the same basket. Starts at the 6 the basket always showed;
     8 is one washer load, not a cap — extra clothes stay for the
     next load. */
  dirtyCount: integer("dirty_count").notNull().default(6),
  /* The one living-room TV, shared: which channel, which daily episode
     (Adelaide date key the episode belongs to) and how far into the
     30-minute episode they watched, so both people resume together. */
  tvChannel: integer("tv_channel").notNull().default(0),
  tvDate: text("tv_date").notNull().default(""),
  tvSeconds: integer("tv_seconds").notNull().default(0),
  /* 小鼠's pregnancy and the baby, shared so both phones see the same
     test result, the same belly and the same baby at the same age.
     preg_updated_at (epoch ms) decides whose write is newer. */
  pregStage: text("preg_stage").notNull().default("none"),
  pregWeeks: integer("preg_weeks").notNull().default(0),
  pregGender: text("preg_gender").notNull().default("girl"),
  pregGenderRevealed: integer("preg_gender_revealed").notNull().default(0),
  pregPersonality: text("preg_personality").notNull().default(""),
  pregCheckups: integer("preg_checkups").notNull().default(0),
  pregUltrasoundDone: integer("preg_ultrasound_done").notNull().default(0),
  pregClassDone: integer("preg_class_done").notNull().default(0),
  pregBornAt: integer("preg_born_at").notNull().default(0),
  pregTestAttempts: integer("preg_test_attempts").notNull().default(0),
  pregLastTest: text("preg_last_test").notNull().default(""),
  pregLastTestAt: integer("preg_last_test_at").notNull().default(0),
  babyAgeMonths: real("baby_age_months").notNull().default(0),
  babyAgeAt: integer("baby_age_at").notNull().default(0),
  pregUpdatedAt: integer("preg_updated_at").notNull().default(0),
  /* 小小团's romance + grandchild, shared JSON so both phones agree. */
  romanceJson: text("romance_json").notNull().default(""),
  romanceUpdatedAt: integer("romance_updated_at").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/* ---- fridge calendar / kitchen weekly recipes / PC game deals sync ---- */

export const PERSON_IDS = ["tuan", "shu"] as const;
export type PersonId = (typeof PERSON_IDS)[number];

/** One real calendar event synced from 小團's or 小鼠's own calendar. */
export const calendarEvents = sqliteTable("calendar_events", {
  id: text("id").primaryKey(),
  person: text("person", { enum: PERSON_IDS }).notNull(),
  title: text("title").notNull(),
  startAt: integer("start_at").notNull(),
  endAt: integer("end_at"),
  allDay: integer("all_day").notNull().default(0),
  location: text("location").notNull().default(""),
  source: text("source").notNull().default("manual"),
  updatedAt: integer("updated_at").notNull(),
});

/** Last sync outcome per feed: calendar:tuan, calendar:shu, recipes, games. */
export const syncMeta = sqliteTable("sync_meta", {
  key: text("key").primaryKey(),
  status: text("status").notNull().default("never"),
  message: text("message").notNull().default(""),
  syncedAt: integer("synced_at"),
});

/** Charlie's one-week recipe board, day_index 0 = Monday .. 6 = Sunday. */
export const weeklyRecipes = sqliteTable("weekly_recipes", {
  dayIndex: integer("day_index").primaryKey(),
  dish: text("dish").notNull().default(""),
  detail: text("detail").notNull().default(""),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: integer("updated_at").notNull(),
});

/** This week's discounted games from the Steam store (AUD). */
export const gameDeals = sqliteTable("game_deals", {
  appId: integer("app_id").primaryKey(),
  name: text("name").notNull(),
  discountPercent: integer("discount_percent").notNull(),
  originalPriceCents: integer("original_price_cents").notNull(),
  finalPriceCents: integer("final_price_cents").notNull(),
  currency: text("currency").notNull().default("AUD"),
  imageBlobKey: text("image_blob_key"),
  imageUrl: text("image_url").notNull().default(""),
  storeUrl: text("store_url").notNull(),
  discountExpiration: integer("discount_expiration"),
  coop: integer("coop").notNull().default(0),
  multiplayer: integer("multiplayer").notNull().default(0),
  fetchedAt: integer("fetched_at").notNull(),
});

/** Games the couple already owns; excluded from the deals list. */
export const ownedGames = sqliteTable("owned_games", {
  appId: integer("app_id").primaryKey(),
  markedBy: text("marked_by").notNull().default(""),
  markedAt: integer("marked_at").notNull(),
});

/** How far into today's episode each channel was watched, per channel. */
export const tvProgress = sqliteTable("tv_progress", {
  channel: integer("channel").primaryKey(),
  date: text("date").notNull().default(""),
  seconds: integer("seconds").notNull().default(0),
});

/** Missed WeChat calls, shared so both 小團 and 小鼠 see the same record. */
export const missedCalls = sqliteTable("missed_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  contact: text("contact").notNull(),
  kind: text("kind").notNull().default("voice"),
  at: integer("at").notNull(),
  /* Whose phone missed it: "tuan" or "shu" — each has their own phone. */
  owner: text("owner").notNull().default(""),
});
