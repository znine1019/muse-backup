DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE games (
  id INTEGER PRIMARY KEY,
  fen TEXT NOT NULL,
  turn TEXT NOT NULL,
  status TEXT NOT NULL,
  move_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ply INTEGER NOT NULL,
  side TEXT NOT NULL,
  move TEXT NOT NULL,
  notation TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
