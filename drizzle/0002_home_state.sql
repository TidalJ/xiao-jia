DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE home_state (
  id INTEGER PRIMARY KEY,
  activity TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
