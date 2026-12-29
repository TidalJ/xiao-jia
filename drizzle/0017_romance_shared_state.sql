ALTER TABLE home_state ADD COLUMN romance_json TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN romance_updated_at INTEGER NOT NULL DEFAULT 0;
