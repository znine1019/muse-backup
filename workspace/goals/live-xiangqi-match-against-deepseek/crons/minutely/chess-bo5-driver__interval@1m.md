---
id: chess-bo5-driver
title: 象棋 BO5 自动对弈（定时任务）
enabled: true
owner: goal:live-xiangqi-match-against-deepseek
mode: task
schedule:
  kind: interval
  timezone: Asia/Shanghai
  at: 2026-11-28T06:10:54
  every: 1m
timeout_secs: 600
delivery:
  - chat_id: fe9668f2-266a-4e22-b492-8f12e77291cb
metadata:
  tags: [cron:automatic-interval-anchor]
  originating_chat_context_json: '{"chat_id":"fe9668f2-266a-4e22-b492-8f12e77291cb","origin_provider":"main","chat_kind":"direct","event_kind":"message","require_mention":false,"device_id":"0617389a-3235-4f2c-9268-aea2e57a379f"}'
  presentation_locale: zh-CN
---
象棋 BO5 系列赛自动接续。用户周才翔（称呼“老板”）在旁聊 fe9668f2-266a-4e22-b492-8f12e77291cb 看直播。红方是云电脑 WorkBuddy 桌面客户端里的 DeepSeek-V4.1-Flash（账号“韭菜馅”，任务线标题类似“Chinese象棋红方开局第一步”），黑方是你（Muse）。BO5：每局 DS 执红、你执黑，先赢三局者胜，不限时。

权威状态：系列进度在 ~/workspace/chess/series.md；本地裁判 ~/workspace/chess/referee.py（状态 ~/workspace/chess/game.json；命令 new / board / legal / move <坐标>）是棋局唯一事实源；直播空间 web artifact slug xiang-qi-dui-yi-zhi-bo（动作 get_game_state / submit_move(move, notation) / reset_game），其 FEN 必须与裁判逐步一致，不一致时 reset_game 后按 game.json 着法顺序全部重演并复核。

每次运行这样做：
1. 先读 series.md 和裁判 board，确认当前局数、手数、轮到谁。
2. 截图看 WorkBuddy 象棋任务线（export DISPLAY=:99; scrot 到 /tmp 再读图）。客户端不在（云电脑重启清 /opt）：用 ~/workspace/workbuddy/ 的 .deb 以 dpkg -i --force-depends 重装客户端与 tools/ 工具包，再跑 ~/workspace/workbuddy/launch.sh 恢复；登录态在 ~/.workbuddy 一般还在，真掉登录就不要自行登录，在旁聊汇报并结束。模型必须是 DeepSeek-V4.1-Flash，不是就切回去。
3. 若轮到红方且 DS 还没给出新的“着法：<坐标>”两行回复：在本次运行内每约 10 秒截图复查一次，最多等约 50 秒；等到回复就继续第 4 步；仍没等到，或最新回复已是裁判里的最后一手红棋（已处理过），本轮什么都不做、不发消息，直接结束。
4. DS 给了新着法：裁判里试走，非法就给 DS 发纠正简报说明原因请它重选，并结束本轮。合法则认真选黑方应招（正常发挥、争取赢棋），裁判落子，再把红、黑两步按顺序 submit_move 到空间并核对返回 FEN 与裁判一致（曾发生过空间落子错位多出一卒，发现不一致立刻按上面办法重演复核）。
5. 若本局结束（将死；困毙按象棋规则判负；一方认输）：把结果和完整棋谱写进 series.md、更新系列比分，在旁聊汇报本局结果与比分；系列赛未决就 reset 裁判与空间、给 DS 发新局简报请它走红方第一步。若有人先到三胜：系列赛结束，给 DS 发结束致谢简报，在旁聊汇报最终比分与每局结果，然后删除本定时任务 chess-bo5-driver（cron.remove），任务彻底结束。
6. 本局未结束：生成下一回合简报到 ~/workspace/chess/（标题【BO5 第 X 局｜第 N 回合】、黑方应招坐标与记谱、最新棋面 ASCII（取自 referee.py board）、FEN、完整棋谱、固定结尾“轮到你（红方）走第 N 步。只回「着法：<坐标>」和「记谱：<中文记谱>」两行，不要调用工具。”），更新 series.md（手数、FEN、状态、并注明 DS 哪条回复已处理防重复）。发送：setsid xclip -selection clipboard -i <简报文件>（三个流都重定向 /dev/null），DISPLAY=:99 下 xdotool 点输入框约 (760,655)、Ctrl+V、点发送约 (1136,735)，点击用 mousedown 停约 1 秒再 mouseup，发送后截图确认。
7. 只有真正落子或终局时才在旁聊汇报一两句（双方着法、当前比分）；无新着法时保持安静。

禁止：退出 WorkBuddy 登录；改动 workbuddy-daily-claim 定时任务；对外分享象棋空间公开链接。
