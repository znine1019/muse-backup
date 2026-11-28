# Data Plan

## Context provenance
- `你做一个象棋的空间 然后把链接给worrkbuddy 模型就用刚才的ds 这个象棋空间是给你和ds进行对弈的，我要求这个空间可以让我看到你们的实时对局` (verbatim build request; defines live spectating requirement)
- `实时版：我看直播，棋面每步贴给 DS` (user selection in parent conversation; confirms real-time polling version over link version)
- `红方 = WorkBuddy（DeepSeek-V4.1-Flash），黑方 = Muse，红方先行` (hard technical spec from follow-up handoff; defines players and turn order)
- `页面每 3 秒自动轮询刷新` (hard spec; defines live behavior)
- `列 a–i 是红方视角从左到右，行 0–9 是从红方底线（0）到黑方底线（9）` (hard spec; defines coordinate system and FEN mapping)
- `设定时间限制 双方必须五秒内落子` (verbatim edit request, 2026-11-28; defines the 5-second per-move clock: server enforces it in `submit_move`/`get_game_state`, a side exceeding 5 s loses on time, page shows a live countdown anchored to the server clock)
- `放开到十五秒吧` (verbatim edit request, 2026-11-28; superseded the same day by the follow-up below before shipping)
- 用户取消时间限制 (follow-up handoff, 2026-11-28; the per-move clock is removed entirely: no server timing, no timeout losses, late moves accepted as normal, countdown bar removed from the page; the game is untimed. The legacy `turn_started_at` column stays in the schema but is always null and unused)

## Tested sources
No external HTTP/API sources. All game state is local to the artifact database. Xiangqi rules, initial FEN, and notation are implemented from the spec provided in the handoff. No web search or image fetching required.

Imagery not needed: the board and pieces are rendered with CSS/SVG and Unicode characters per spec; no photographic imagery is requested or appropriate for a live board view.

## Long-term data behavior
- **Refresh policy**: Client polls `get_game_state` every 3 seconds via TanStack Query `refetchInterval: 3000`. Server actions `submit_move` and `reset_game` call `ctx.invalidateQueries()` so open pages update immediately.
- **Growth**: One singleton game row (id=1) plus an append-only moves table; each `submit_move` inserts one move row. History grows linearly with plies played (typically <200 per game). `reset_game` clears moves and resets the game row.
- **Ordering**: Moves ordered by ply ascending; UI groups them into rounds (red+black per row).
- **Time semantics**: `created_at`/`updated_at` are server instants rendered viewer-local; game logic uses ply order, not wall-clock.
