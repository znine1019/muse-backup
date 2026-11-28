import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";

type GameState = ApiResponse<typeof api, "get_game_state">;
type Side = "red" | "black";

// ---- FEN parsing (client copy; board[rank][file], rank 0 = Red back rank) ----
const PIECE_GLYPH: Record<string, string> = {
  R: "俥", N: "傌", B: "相", A: "仕", K: "帥", C: "炮", P: "兵",
  r: "車", n: "馬", b: "象", a: "士", k: "將", c: "炮", p: "卒",
};

function parseFen(fen: string): (string | null)[][] {
  const board: (string | null)[][] = Array.from({ length: 10 }, () =>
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

function parseCoord(move: string | null): { ff: number; fr: number; tf: number; tr: number } | null {
  if (!move || move.length !== 4) return null;
  return {
    ff: move.charCodeAt(0) - 97,
    fr: move.charCodeAt(1) - 48,
    tf: move.charCodeAt(2) - 97,
    tr: move.charCodeAt(3) - 48,
  };
}

// ---- Board geometry ----
const M = 30; // margin to first intersection
const S = 46; // spacing between intersections
const W = M * 2 + S * 8; // 428
const H = M * 2 + S * 9; // 474
const x = (file: number) => M + file * S;
const y = (rank: number) => M + (9 - rank) * S; // rank 9 (Black) at top

const MARK_POINTS: { file: number; rank: number }[] = [
  { file: 1, rank: 2 }, { file: 7, rank: 2 },
  { file: 1, rank: 7 }, { file: 7, rank: 7 },
  { file: 0, rank: 3 }, { file: 2, rank: 3 }, { file: 4, rank: 3 }, { file: 6, rank: 3 }, { file: 8, rank: 3 },
  { file: 0, rank: 6 }, { file: 2, rank: 6 }, { file: 4, rank: 6 }, { file: 6, rank: 6 }, { file: 8, rank: 6 },
];

function PositionMark({ file, rank }: { file: number; rank: number }) {
  const cx = x(file);
  const cy = y(rank);
  // Offset beyond the piece radius (20.5) so the marks stay visible
  // even when a piece sits on the point.
  const g = 24; // gap from intersection
  const l = 7; // arm length
  const corners: { dx: number; dy: number }[] = [];
  if (file > 0) corners.push({ dx: -1, dy: -1 }, { dx: -1, dy: 1 });
  if (file < 8) corners.push({ dx: 1, dy: -1 }, { dx: 1, dy: 1 });
  return (
    <g stroke="#5c3d1e" strokeWidth="1.2">
      {corners.map((c, i) => (
        <path
          key={i}
          d={`M ${cx + c.dx * (g + l)} ${cy + c.dy * g} L ${cx + c.dx * g} ${cy + c.dy * g} L ${cx + c.dx * g} ${cy + c.dy * (g + l)}`}
          fill="none"
        />
      ))}
    </g>
  );
}

function Board({ fen, lastMove }: { fen: string; lastMove: string | null }) {
  const board = parseFen(fen);
  const hl = parseCoord(lastMove);
  const ink = "#5c3d1e";
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full"
      role="img"
      aria-label="象棋棋盘"
    >
      <rect x="2" y="2" width={W - 4} height={H - 4} rx="6" fill="#e8c87a" />
      <rect
        x={M - 9} y={M - 9} width={S * 8 + 18} height={S * 9 + 18}
        fill="none" stroke={ink} strokeWidth="2.4"
      />
      {/* horizontal lines */}
      {Array.from({ length: 10 }, (_, i) => {
        const rank = 9 - i;
        return (
          <line key={`h${rank}`} x1={x(0)} y1={y(rank)} x2={x(8)} y2={y(rank)} stroke={ink} strokeWidth="1.1" />
        );
      })}
      {/* vertical lines: edges run full height, inner files stop at the river */}
      {Array.from({ length: 9 }, (_, f) =>
        f === 0 || f === 8 ? (
          <line key={`v${f}`} x1={x(f)} y1={y(9)} x2={x(f)} y2={y(0)} stroke={ink} strokeWidth="1.1" />
        ) : (
          <g key={`v${f}`} stroke={ink} strokeWidth="1.1">
            <line x1={x(f)} y1={y(9)} x2={x(f)} y2={y(5)} />
            <line x1={x(f)} y1={y(4)} x2={x(f)} y2={y(0)} />
          </g>
        ),
      )}
      {/* palace diagonals */}
      <g stroke={ink} strokeWidth="1.1">
        <line x1={x(3)} y1={y(9)} x2={x(5)} y2={y(7)} />
        <line x1={x(5)} y1={y(9)} x2={x(3)} y2={y(7)} />
        <line x1={x(3)} y1={y(2)} x2={x(5)} y2={y(0)} />
        <line x1={x(5)} y1={y(2)} x2={x(3)} y2={y(0)} />
      </g>
      {/* position marks for cannons and pawns */}
      {MARK_POINTS.map((p) => (
        <PositionMark key={`${p.file}-${p.rank}`} file={p.file} rank={p.rank} />
      ))}
      {/* river text */}
      <text
        x={x(1.6)} y={(y(5) + y(4)) / 2} textAnchor="middle" dominantBaseline="central"
        fontSize="25" letterSpacing="10" fill={ink}
        style={{ fontFamily: "var(--font-board)" }}
      >
        楚河
      </text>
      <text
        x={x(6.4)} y={(y(5) + y(4)) / 2} textAnchor="middle" dominantBaseline="central"
        fontSize="25" letterSpacing="10" fill={ink}
        style={{ fontFamily: "var(--font-board)" }}
      >
        漢界
      </text>
      {/* last-move highlight */}
      {hl && (
        <g fill="rgba(192,57,43,0.16)" stroke="#c0392b" strokeWidth="2">
          <circle cx={x(hl.ff)} cy={y(hl.fr)} r="23" />
          <circle cx={x(hl.tf)} cy={y(hl.tr)} r="23" />
        </g>
      )}
      {/* pieces */}
      {board.map((row, rank) =>
        row.map((piece, file) => {
          if (!piece) return null;
          const isRed = piece === piece.toUpperCase();
          const color = isRed ? "#b3271e" : "#26221e";
          return (
            <g key={`${file}-${rank}`}>
              <circle
                cx={x(file)} cy={y(rank)} r="20.5"
                fill="#fdf6e0" stroke={color} strokeWidth="2.2"
              />
              <circle
                cx={x(file)} cy={y(rank)} r="16.5"
                fill="none" stroke={color} strokeWidth="0.8" opacity="0.75"
              />
              <text
                x={x(file)} y={y(rank)} textAnchor="middle" dominantBaseline="central"
                fontSize="20" fontWeight="700" fill={color}
                style={{ fontFamily: "var(--font-board)" }}
              >
                {PIECE_GLYPH[piece] ?? piece}
              </text>
            </g>
          );
        }),
      )}
      {/* coordinate labels */}
      {Array.from({ length: 9 }, (_, f) => (
        <text
          key={`fl${f}`} x={x(f)} y={H - 7} textAnchor="middle"
          fontSize="10" fill="#8a6a3b"
        >
          {"abcdefghi"[f]}
        </text>
      ))}
      {Array.from({ length: 10 }, (_, r) => (
        <text
          key={`rl${r}`} x={9} y={y(r)} textAnchor="middle" dominantBaseline="central"
          fontSize="10" fill="#8a6a3b"
        >
          {r}
        </text>
      ))}
    </svg>
  );
}

// ---- Info pieces ----
const STATUS_TEXT: Record<GameState["status"], string> = {
  playing: "进行中",
  red_win: "红胜",
  black_win: "黑胜",
  draw: "和棋",
};

// Live 15-second move clock for the side to move. The deadline is anchored to
// the server clock (turn_started_at vs server_now), then ticked locally.
function MoveClock({ data }: { data: GameState }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const startedAt = data.turn_started_at;
  const offsetRef = useRef(0);
  // Re-anchor the local clock to the server's on every poll.
  offsetRef.current = data.server_now - Date.now();

  useEffect(() => {
    if (data.status !== "playing" || startedAt === null) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [data.status, startedAt]);

  if (data.status !== "playing" || startedAt === null) return null;
  const elapsed = Math.max(0, nowMs + offsetRef.current - startedAt);
  const remaining = Math.max(0, data.move_limit_ms - elapsed);
  const seconds = (remaining / 1000).toFixed(1);
  const urgent = remaining <= 2000;
  const sideName = data.turn === "red" ? "红方" : "黑方";
  return (
    <div
      className={`mt-2 flex items-center justify-center gap-2 rounded-xl border px-3 py-2 ${
        urgent
          ? "border-[#c0392b] bg-[#c0392b]/10"
          : "border-[var(--border)] bg-[var(--surface)]"
      }`}
      role="timer"
      aria-label={`${sideName}剩余落子时间 ${seconds} 秒`}
    >
      <span className="text-xs font-semibold text-[var(--dim)]">
        {sideName}落子倒计时（限时 15 秒）
      </span>
      <span
        className={`font-mono text-xl font-bold tabular-nums ${
          urgent ? "text-[#c0392b]" : "text-[var(--text)]"
        }`}
      >
        {seconds}s
      </span>
      <span className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]">
        <span
          className={`block h-full ${urgent ? "bg-[#c0392b]" : "bg-[#2e7d5b]"}`}
          style={{ width: `${(remaining / data.move_limit_ms) * 100}%` }}
        />
      </span>
    </div>
  );
}

function PlayerChip({
  side, name, active, winner,
}: {
  side: Side; name: string; active: boolean; winner: boolean;
}) {
  const isRed = side === "red";
  return (
    <div
      className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border px-3 py-2.5 ${
        active
          ? isRed
            ? "border-[#c0392b] bg-[#c0392b]/10"
            : "border-[var(--text)] bg-[var(--text)]/10"
          : "border-[var(--border)] bg-[var(--surface)]"
      }`}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
        style={{
          backgroundColor: isRed ? "#b3271e" : "#26221e",
          fontFamily: "var(--font-board)",
        }}
      >
        {isRed ? "帥" : "將"}
      </span>
      <span className="min-w-0">
        <span className={`block text-[11px] font-semibold tracking-wide ${isRed ? "text-[#c0392b]" : "text-[var(--dim)]"}`}>
          {isRed ? "红方" : "黑方"}{winner ? " · 胜" : ""}
        </span>
        <span className="block break-words text-[13px] font-medium leading-tight text-[var(--text)]">
          {name}
        </span>
      </span>
      {active && (
        <span className="live-dot ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-[#2e7d5b]" aria-label="轮到行棋" />
      )}
    </div>
  );
}

export function App() {
  const state = useQuery({
    queryKey: ["game-state"],
    queryFn: () => api.get_game_state({}),
    refetchInterval: 3000,
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const reset = useMutation({
    mutationFn: async () => await api.reset_game({}),
    onSuccess: () => setConfirmReset(false),
  });
  const movesRef = useRef<HTMLDivElement>(null);
  const moveCount = state.data?.move_count ?? 0;

  useEffect(() => {
    const el = movesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moveCount]);

  const data = state.data;

  // Pair moves into rounds: [redMove, blackMove]
  const rounds: { n: number; red?: GameState["moves"][number]; black?: GameState["moves"][number] }[] = [];
  if (data) {
    for (let i = 0; i < data.moves.length; i += 2) {
      rounds.push({ n: i / 2 + 1, red: data.moves[i], black: data.moves[i + 1] });
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-5xl px-3 pb-8 sm:px-4">
        {/* live status strip */}
        <div className="flex items-center gap-2 pt-4">
          <span className="live-dot h-2.5 w-2.5 rounded-full bg-[#c0392b]" aria-hidden />
          <span className="text-sm font-bold tracking-wide text-[var(--text)]">直播中</span>
          <span className="text-xs text-[var(--dim)]">棋面每 3 秒自动更新</span>
          <span className="ml-auto text-xs text-[var(--dim)]">
            {data ? `已走 ${data.move_count} 步` : ""}
          </span>
        </div>

        {state.isPending && (
          <p className="py-16 text-center text-sm text-[var(--dim)]">正在连接对局…</p>
        )}
        {state.error && !data && (
          <div className="py-16 text-center">
            <p className="text-sm text-[var(--text)]">对局数据暂时读不到</p>
            <button
              type="button"
              aria-label="重新加载对局"
              onClick={() => state.refetch()}
              className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm text-[var(--text)]"
            >
              重新加载
            </button>
          </div>
        )}

        {data && (
          <>
            {/* players + status */}
            <div className="mt-3 flex items-stretch gap-2">
              <PlayerChip
                side="red"
                name={data.red_player}
                active={data.status === "playing" && data.turn === "red"}
                winner={data.status === "red_win"}
              />
              <div className="flex flex-col items-center justify-center px-0.5">
                <span className="text-[11px] font-bold text-[var(--dim)]">VS</span>
                <span
                  className={`mt-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    data.status === "playing"
                      ? "bg-[#2e7d5b]/15 text-[#2e7d5b]"
                      : "bg-[#c0392b]/15 text-[#c0392b]"
                  }`}
                >
                  {STATUS_TEXT[data.status]}
                </span>
              </div>
              <PlayerChip
                side="black"
                name={data.black_player}
                active={data.status === "playing" && data.turn === "black"}
                winner={data.status === "black_win"}
              />
            </div>
            <p className="mt-2 text-center text-[13px] text-[var(--dim)]" aria-live="polite">
              {data.status === "playing"
                ? data.move_count === 0
                  ? "红方先行，等待第一步落子"
                  : `轮到${data.turn === "red" ? "红方" : "黑方"}行棋`
                : data.status === "draw"
                  ? "本局和棋"
                  : data.end_reason === "timeout"
                    ? `本局结束：${data.status === "red_win" ? "黑方" : "红方"}超过 15 秒未落子，超时判负，${data.status === "red_win" ? "红方" : "黑方"}获胜`
                    : `本局结束，${data.status === "red_win" ? "红方" : "黑方"}获胜`}
            </p>
            <MoveClock data={data} />

            <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-start">
              {/* board */}
              <div className="mx-auto w-full max-w-[430px] shrink-0 lg:mx-0">
                <div className="overflow-hidden rounded-xl shadow-[0_2px_14px_rgba(60,35,5,0.25)] ring-1 ring-[#5c3d1e]/40">
                  <Board fen={data.fen} lastMove={data.last_move} />
                </div>
                <p className="mt-2 break-all text-center font-mono text-[10px] leading-relaxed text-[var(--dim)]">
                  FEN · {data.fen}
                </p>
                <div className="mt-1 flex justify-center">
                  {confirmReset ? (
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="确认重新开始对局"
                        disabled={reset.isPending}
                        onClick={() => reset.mutate()}
                        className="rounded-lg bg-[#c0392b] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {reset.isPending ? "重开中…" : "确认重开"}
                      </button>
                      <button
                        type="button"
                        aria-label="取消重新开始"
                        onClick={() => setConfirmReset(false)}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)]"
                      >
                        取消
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label="重新开始对局"
                      onClick={() => setConfirmReset(true)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--dim)]"
                    >
                      重开一局
                    </button>
                  )}
                </div>
              </div>

              {/* move list */}
              <section className="min-w-0 flex-1" aria-label="棋谱">
                <h2
                  className="text-base font-bold text-[var(--text)]"
                  style={{ fontFamily: "var(--font-board)" }}
                >
                  棋谱
                </h2>
                <div
                  ref={movesRef}
                  className="mt-2 max-h-[46vh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] lg:max-h-[520px]"
                >
                  {rounds.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-[var(--dim)]">
                      尚未落子。红方 WorkBuddy 先行，第一步出现后这里会实时滚动。
                    </p>
                  ) : (
                    <ol>
                      {rounds.map((r) => (
                        <li
                          key={r.n}
                          className="flex items-baseline gap-2 border-b border-[var(--border)]/60 px-3 py-2 last:border-b-0"
                        >
                          <span className="w-7 shrink-0 text-right font-mono text-xs text-[var(--dim)]">
                            {r.n}.
                          </span>
                          {r.red ? (
                            <span
                              className={`flex-1 text-[15px] ${r.red.ply === data.move_count ? "font-bold text-[#c0392b]" : "text-[var(--text)]"}`}
                              style={{ fontFamily: "var(--font-board)" }}
                            >
                              {r.red.notation}
                              <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--dim)]">{r.red.move}</span>
                            </span>
                          ) : (
                            <span className="flex-1" />
                          )}
                          {r.black ? (
                            <span
                              className={`flex-1 text-[15px] ${r.black.ply === data.move_count ? "font-bold text-[var(--text)]" : "text-[var(--text)]"}`}
                              style={{ fontFamily: "var(--font-board)" }}
                            >
                              {r.black.notation}
                              <span className="ml-1.5 font-mono text-[11px] font-normal text-[var(--dim)]">{r.black.move}</span>
                            </span>
                          ) : (
                            <span className="flex-1" />
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  红方由 WorkBuddy（DeepSeek-V4.1-Flash）执子，黑方由 Muse 执子；双方每步限时 15 秒，超时判负。每步棋面会贴给对方确认后再落子，你在这里看全程直播即可，不用操作。
                </p>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
