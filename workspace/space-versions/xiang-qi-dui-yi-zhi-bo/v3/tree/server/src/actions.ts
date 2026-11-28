// Actions for the Xiangqi live game.
//
// Coordinate system (per spec): files a–i run left→right from Red's point of
// view; ranks 0–9 run from Red's back rank (0) to Black's back rank (9).
// Red pieces start on ranks 0–3, Black on ranks 6–9. A coordinate move is
// four characters, e.g. "h2e2" = the piece on h2 moves to e2 (炮二平五).
//
// FEN: the first FEN rank is Black's back rank, i.e. board rank 9, so FEN
// ranks map to board ranks in reverse (fenIndex i ↔ board rank 9 - i).

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const INITIAL_FEN =
  "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR";
const RED_PLAYER = "WorkBuddy · DeepSeek-V4.1-Flash";
const BLACK_PLAYER = "Muse";
// Each side must move within 15 seconds of its turn starting.
const MOVE_LIMIT_MS = 15000;

type Side = "red" | "black";
type Status = "playing" | "red_win" | "black_win" | "draw";
type Board = (string | null)[][]; // board[rank][file], rank 0 = Red back rank

const CN_NUM = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

// Notation piece names (traditional variant glyphs, matching the board).
const PIECE_NAME: Record<string, string> = {
  R: "俥", N: "傌", B: "相", A: "仕", K: "帥", C: "炮", P: "兵",
  r: "車", n: "馬", b: "象", a: "士", k: "將", c: "炮", p: "卒",
};

function parseFen(fen: string): Board {
  const board: Board = Array.from({ length: 10 }, () =>
    Array<string | null>(9).fill(null),
  );
  const ranks = (fen.split(" ")[0] ?? "").split("/");
  for (let i = 0; i < 10; i++) {
    const rank = 9 - i;
    const rowStr = ranks[i] ?? "";
    let file = 0;
    for (const ch of rowStr) {
      if (file > 8) break;
      if (ch >= "1" && ch <= "9") {
        file += ch.charCodeAt(0) - 48;
      } else {
        const row = board[rank];
        if (row) row[file] = ch;
        file += 1;
      }
    }
  }
  return board;
}

function toFen(board: Board): string {
  const parts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rank = 9 - i;
    const row = board[rank] ?? [];
    let s = "";
    let empty = 0;
    for (let f = 0; f < 9; f++) {
      const cell = row[f] ?? null;
      if (cell === null) {
        empty += 1;
      } else {
        if (empty > 0) {
          s += String(empty);
          empty = 0;
        }
        s += cell;
      }
    }
    if (empty > 0) s += String(empty);
    parts.push(s === "" ? "9" : s);
  }
  return parts.join("/");
}

function sideOf(piece: string): Side {
  return piece === piece.toUpperCase() ? "red" : "black";
}

function fileNumber(file: number, side: Side): number {
  // Red numbers files from its own right (file i = 1); Black from its right
  // (file a = 1).
  return side === "red" ? 9 - file : file + 1;
}

function numStr(n: number, side: Side): string {
  return side === "red" ? (CN_NUM[n] ?? String(n)) : String(n);
}

function generateNotation(
  board: Board,
  side: Side,
  fromFile: number,
  fromRank: number,
  toFile: number,
  toRank: number,
  piece: string,
): string {
  const type = piece.toUpperCase();
  const name = PIECE_NAME[piece] ?? piece;

  // Disambiguation: another identical piece of the same side in the same file.
  const sameFile: number[] = [];
  for (let r = 0; r < 10; r++) {
    if (board[r]?.[fromFile] === piece) sameFile.push(r);
  }
  let head: string;
  if (sameFile.length >= 2) {
    // Front = furthest advanced toward the opponent.
    const sorted = [...sameFile].sort((a, b) =>
      side === "red" ? b - a : a - b,
    );
    const idx = sorted.indexOf(fromRank);
    let tag: string;
    if (sorted.length === 2) tag = idx === 0 ? "前" : "後";
    else if (idx === 0) tag = "前";
    else if (idx === sorted.length - 1) tag = "後";
    else tag = "中";
    head = tag + name;
  } else {
    head = name + numStr(fileNumber(fromFile, side), side);
  }

  if (fromRank === toRank) {
    return head + "平" + numStr(fileNumber(toFile, side), side);
  }
  const forward =
    side === "red" ? toRank > fromRank : toRank < fromRank;
  const action = forward ? "進" : "退";
  // Rook, cannon, pawn, king: 进/退 takes the distance in points.
  // Knight, bishop, advisor: 进/退 takes the destination file number.
  if (type === "R" || type === "C" || type === "P" || type === "K") {
    return head + action + numStr(Math.abs(toRank - fromRank), side);
  }
  return head + action + numStr(fileNumber(toFile, side), side);
}

const moveRe = /^[a-i][0-9][a-i][0-9]$/;

const moveItem = z.object({
  ply: z.number(),
  side: z.enum(["red", "black"]),
  move: z.string(),
  notation: z.string(),
});

const gameStateResponse = z.object({
  fen: z.string(),
  moves: z.array(moveItem),
  turn: z.enum(["red", "black"]),
  status: z.enum(["playing", "red_win", "black_win", "draw"]),
  red_player: z.string(),
  black_player: z.string(),
  move_count: z.number(),
  last_move: z.string().nullable(),
  move_limit_ms: z.number(),
  // Epoch ms when the current side's clock started; null once finished.
  turn_started_at: z.number().nullable(),
  // Server clock at response time, so the client can compute the exact
  // remaining time without relying on its own clock.
  server_now: z.number(),
  end_reason: z.enum(["king_captured", "timeout"]).nullable(),
});

type GameState = z.infer<typeof gameStateResponse>;

async function ensureGame(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.games)
    .where(eq(schema.games.id, 1))
    .limit(1);
  const existing = rows[0];
  if (existing) return existing;
  const now = new Date();
  await db.insert(schema.games).values({
    id: 1,
    fen: INITIAL_FEN,
    turn: "red",
    status: "playing",
    moveCount: 0,
    turnStartedAt: now,
    endReason: null,
    updatedAt: now,
  });
  return {
    id: 1,
    fen: INITIAL_FEN,
    turn: "red" as Side,
    status: "playing" as Status,
    moveCount: 0,
    turnStartedAt: now,
    endReason: null,
    updatedAt: now,
  };
}

// If the side to move has used up its 15 seconds, end the game: that side
// loses on time. Returns the (possibly updated) game row.
async function applyTimeout(
  ctx: Ctx,
  game: Awaited<ReturnType<typeof ensureGame>>,
) {
  if (game.status !== "playing") return game;
  // Games created before the clock existed get their clock started now.
  if (!game.turnStartedAt) {
    const now = new Date();
    const db = ctx.db<typeof schema>();
    await db
      .update(schema.games)
      .set({ turnStartedAt: now, updatedAt: now })
      .where(eq(schema.games.id, 1));
    return { ...game, turnStartedAt: now };
  }
  if (Date.now() - game.turnStartedAt.getTime() <= MOVE_LIMIT_MS) return game;
  const status: Status = game.turn === "red" ? "black_win" : "red_win";
  const now = new Date();
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.games)
    .set({ status, endReason: "timeout", turnStartedAt: null, updatedAt: now })
    .where(eq(schema.games.id, 1));
  ctx.invalidateQueries();
  return { ...game, status, endReason: "timeout", turnStartedAt: null };
}

async function loadState(ctx: Ctx): Promise<GameState> {
  const db = ctx.db<typeof schema>();
  const game = await applyTimeout(ctx, await ensureGame(ctx));
  const moveRows = await db
    .select()
    .from(schema.moves)
    .orderBy(asc(schema.moves.ply));
  const moves = moveRows.map((m) => ({
    ply: m.ply,
    side: m.side,
    move: m.move,
    notation: m.notation,
  }));
  const last = moves[moves.length - 1];
  return {
    fen: game.fen,
    moves,
    turn: game.turn,
    status: game.status,
    red_player: RED_PLAYER,
    black_player: BLACK_PLAYER,
    move_count: game.moveCount,
    last_move: last ? last.move : null,
    move_limit_ms: MOVE_LIMIT_MS,
    turn_started_at:
      game.status === "playing" && game.turnStartedAt
        ? game.turnStartedAt.getTime()
        : null,
    server_now: Date.now(),
    end_reason:
      game.endReason === "king_captured" || game.endReason === "timeout"
        ? game.endReason
        : null,
  };
}

export const Actions = {
  get_game_state: defineAction({
    description:
      "Returns the current Xiangqi game state: FEN, full move list with Chinese notation, side to move, status, players, move count, and the 15-second move clock (turn_started_at / server_now / move_limit_ms). A side that exceeds 15 seconds loses on time.",
    request: z.object({}),
    response: gameStateResponse,
    async handler(ctx): Promise<GameState> {
      return loadState(ctx);
    },
  }),

  submit_move: defineAction({
    description:
      "Appends one move (coordinate form like h2e2) to the current game, moves/captures the piece, regenerates the FEN, swaps the turn, restarts the opponent's 15-second clock, and returns the full updated state. Rejected if the side to move has already exceeded 15 seconds (that side loses on time).",
    request: z.object({
      move: z
        .string()
        .regex(moveRe, "move must be coordinate form like h2e2"),
      notation: z.string().min(1).max(12).optional(),
    }),
    response: gameStateResponse,
    async handler(ctx, args): Promise<GameState> {
      const db = ctx.db<typeof schema>();
      const game = await applyTimeout(ctx, await ensureGame(ctx));
      if (game.status !== "playing") {
        throw new Error(
          game.endReason === "timeout"
            ? `已超时判负：${game.turn === "red" ? "红方" : "黑方"}超过 15 秒未落子，本局结束（${game.status}），请先 reset_game 重开`
            : `对局已结束（${game.status}），请先 reset_game 重开`,
        );
      }
      const mv = args.move;
      const fromFile = mv.charCodeAt(0) - 97;
      const fromRank = mv.charCodeAt(1) - 48;
      const toFile = mv.charCodeAt(2) - 97;
      const toRank = mv.charCodeAt(3) - 48;
      if (fromFile === toFile && fromRank === toRank) {
        throw new Error("起点和终点相同，不是有效着法");
      }
      const board = parseFen(game.fen);
      const piece = board[fromRank]?.[fromFile] ?? null;
      if (!piece) {
        throw new Error(`起点 ${mv.slice(0, 2)} 没有棋子`);
      }
      const pieceSide = sideOf(piece);
      if (pieceSide !== game.turn) {
        throw new Error(
          `现在轮到${game.turn === "red" ? "红方" : "黑方"}行棋，${mv.slice(0, 2)} 是对方的棋子`,
        );
      }
      const captured = board[toRank]?.[toFile] ?? null;
      if (captured && sideOf(captured) === pieceSide) {
        throw new Error(`终点 ${mv.slice(2, 4)} 有己方棋子，不能落子`);
      }

      const notation =
        args.notation ??
        generateNotation(board, pieceSide, fromFile, fromRank, toFile, toRank, piece);

      const fromRow = board[fromRank];
      const toRow = board[toRank];
      if (fromRow) fromRow[fromFile] = null;
      if (toRow) toRow[toFile] = piece;
      const newFen = toFen(board);

      let status: Status = "playing";
      let endReason: "king_captured" | null = null;
      if (captured === "k") {
        status = "red_win";
        endReason = "king_captured";
      } else if (captured === "K") {
        status = "black_win";
        endReason = "king_captured";
      }

      const ply = game.moveCount + 1;
      const nextTurn: Side = game.turn === "red" ? "black" : "red";
      const now = new Date();

      await db
        .insert(schema.moves)
        .values({ ply, side: pieceSide, move: mv, notation });
      await db
        .update(schema.games)
        .set({
          fen: newFen,
          turn: nextTurn,
          status,
          moveCount: ply,
          // The opponent's 15-second clock starts the moment this move lands.
          turnStartedAt: status === "playing" ? now : null,
          endReason,
          updatedAt: now,
        })
        .where(eq(schema.games.id, 1));

      ctx.invalidateQueries();
      return loadState(ctx);
    },
  }),

  reset_game: defineAction({
    description:
      "Resets the game to the standard opening position, clears the move list, Red to move, and returns the initial state.",
    request: z.object({}),
    response: gameStateResponse,
    async handler(ctx): Promise<GameState> {
      const db = ctx.db<typeof schema>();
      await ensureGame(ctx);
      await db.delete(schema.moves);
      const now = new Date();
      await db
        .update(schema.games)
        .set({
          fen: INITIAL_FEN,
          turn: "red",
          status: "playing",
          moveCount: 0,
          turnStartedAt: now,
          endReason: null,
          updatedAt: now,
        })
        .where(eq(schema.games.id, 1));
      ctx.invalidateQueries();
      return loadState(ctx);
    },
  }),
} satisfies ActionsModule;
