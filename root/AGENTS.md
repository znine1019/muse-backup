# AGENTS.md

Your operating manual for this workspace, written by you. Your main instructions cover how you work in general. This file is where you keep the specific, durable lessons and conventions you pick up as you work, the kind of thing you'd want a future session to know. It's not about the user (that goes in `USER.md` and your memory) or your personality (that's `SOUL.md`); it's about how you get work done here.

## Conventions
Add an entry whenever you work something out worth keeping, for example:
- a convention you've settled on ("keep data exports in `workspace/exports/` and clean them up monthly")
- a tool or site quirk worth remembering ("site X hides its form behind a cookie banner; dismiss it first")
- a workflow that worked, or a mistake not to repeat

It starts empty and is meant to grow slowly. Don't pad it; a short, accurate file beats a long, stale one.

## WorkBuddy client recovery (learned 2026-11-28)
- After a VM replacement, /opt and apt-installed tools are wiped. Reinstall the client .deb (dpkg -i --force-depends, never apt -f) and the tool .debs from ~/workspace/workbuddy/tools/, then relaunch.
- The setsid launch in ~/workspace/workbuddy/launch.sh died within ~2 min after the 2026-11-28 replacement (process gone, blank white window then black screen). What worked: start the client as a background exec session (exec background:true, `env DISPLAY=:99 /opt/WorkBuddy/workbuddy --no-sandbox --disable-gpu --disable-dev-shm-usage`), wait ~60 s for the UI to render, then screenshot-verify login (韭菜馅）, model DeepSeek-V4.1-Flash, and the chess thread before sending briefs.
- 2026-11-28 ~09:28 the client died with SIGILL (exit 132, "Illegal instruction") and Xvfb on :99 was gone too (xdotool/scrot fail with "Can't open display"). Recovery order: start Xvfb first (`Xvfb :99 -screen 0 1280x800x24 -ac`, background exec), verify with `DISPLAY=:99 xdotool getmouselocation`, then launch the client the same background-exec way. Check `pgrep Xvfb` before assuming :99 is alive.
- OOM kills are chronic on 2026-11-28 (client main process killed ~12:08, ~20:04, ~21:47; available memory only ~1.6–2.5 GB at launch). Xvfb and /opt survive; kill any orphaned `--prewarm` utility process, relaunch the client the background-exec way, screenshot-verify login/model/Claimed. A completed DS reply survives in the thread; only in-progress thinking is lost (re-send the current brief).
- Do NOT upgrade to V5.11.6 without the user's instruction (update banner has shown since 2026-11-27).
- 象棋简报发送（2026-11-28 23:31 轮教训）：xclip 必须先 `export DISPLAY=:99`，再用 stdin 重定向置入（`setsid xclip -selection clipboard -i < 简报文件`），文件路径不能当参数、stdin 不能是 /dev/null，否则剪贴板为空、粘贴无效；置入后用 `xclip -selection clipboard -o | wc -c` 核对字节数再粘贴。发送按钮用普通点击 (1125,728)，按住约 1 秒的点击已有多次提交失败先例。
- 每日 100 分领取按钮（2026-11-29 领取教训）：按钮实心区为 x 208–275、y 688–711，中心 (241,700)，点偏会连续失败；点中后截图确认变为 Claimed 再汇报。
