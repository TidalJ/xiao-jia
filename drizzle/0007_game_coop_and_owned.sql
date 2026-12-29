ALTER TABLE game_deals ADD COLUMN coop integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE game_deals ADD COLUMN multiplayer integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE owned_games (
  app_id integer PRIMARY KEY,
  marked_by text NOT NULL DEFAULT '',
  marked_at integer NOT NULL
);
