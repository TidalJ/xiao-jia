ALTER TABLE home_state ADD COLUMN vacuum_mode TEXT NOT NULL DEFAULT 'docked';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN vacuum_room TEXT NOT NULL DEFAULT 'hall';
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN vacuum_x REAL NOT NULL DEFAULT 858;
--> statement-breakpoint
ALTER TABLE home_state ADD COLUMN vacuum_y REAL NOT NULL DEFAULT 742;
