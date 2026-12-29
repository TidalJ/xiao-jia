ALTER TABLE home_state ADD COLUMN preg_stage TEXT NOT NULL DEFAULT 'none';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_weeks INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_gender TEXT NOT NULL DEFAULT 'girl';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_gender_revealed INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_personality TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_checkups INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_ultrasound_done INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_class_done INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_born_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_test_attempts INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_last_test TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_last_test_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN baby_age_months REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN baby_age_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN preg_updated_at INTEGER NOT NULL DEFAULT 0;
