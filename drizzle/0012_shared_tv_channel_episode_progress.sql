ALTER TABLE home_state ADD COLUMN tv_channel INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN tv_date TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN tv_seconds INTEGER NOT NULL DEFAULT 0;
