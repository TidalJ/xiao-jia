CREATE TABLE calendar_events (
  id text PRIMARY KEY,
  person text NOT NULL,
  title text NOT NULL,
  start_at integer NOT NULL,
  end_at integer,
  all_day integer NOT NULL DEFAULT 0,
  location text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT 'manual',
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE sync_meta (
  key text PRIMARY KEY,
  status text NOT NULL DEFAULT 'never',
  message text NOT NULL DEFAULT '',
  synced_at integer
);
--> statement-breakpoint
CREATE TABLE weekly_recipes (
  day_index integer PRIMARY KEY,
  dish text NOT NULL DEFAULT '',
  detail text NOT NULL DEFAULT '',
  updated_by text NOT NULL DEFAULT '',
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE game_deals (
  app_id integer PRIMARY KEY,
  name text NOT NULL,
  discount_percent integer NOT NULL,
  original_price_cents integer NOT NULL,
  final_price_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'AUD',
  image_blob_key text,
  image_url text NOT NULL DEFAULT '',
  store_url text NOT NULL,
  discount_expiration integer,
  fetched_at integer NOT NULL
);
