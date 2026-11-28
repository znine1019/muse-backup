// Drizzle schema for the Xiangqi live game.
//
// One singleton row in `games` (id = 1) holds the current position; `moves`
// is the append-only move list for that game. `reset_game` clears `moves`
// and restores the initial position.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const games = sqliteTable("games", {
  id: integer("id").primaryKey(),
  fen: text("fen").notNull(),
  turn: text("turn", { enum: ["red", "black"] }).notNull(),
  status: text("status", {
    enum: ["playing", "red_win", "black_win", "draw"],
  }).notNull(),
  moveCount: integer("move_count").notNull().default(0),
  // When the current side's 15-second move clock started (server instant).
  turnStartedAt: integer("turn_started_at", { mode: "timestamp_ms" }),
  // Why the game ended: "king_captured" | "timeout" | null while playing.
  endReason: text("end_reason"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const moves = sqliteTable("moves", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ply: integer("ply").notNull(),
  side: text("side", { enum: ["red", "black"] }).notNull(),
  move: text("move").notNull(),
  notation: text("notation").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
