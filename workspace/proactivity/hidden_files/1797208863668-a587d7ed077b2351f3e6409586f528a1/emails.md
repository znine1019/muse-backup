## [source:24] Muse 迁移包每日备份 2026-12-14

gmail · Account: 39643d83d6364b17be6901e8503cafdc · Source time: 2026-12-13T20:09:33+00:00 · Ingested: 2026-12-13T21:41:00.185758+00:00 · From: <caixiangzhou9@gmail.com> [YOUR USER]

gmail · Account: 39643d83d6364b17be6901e8503cafdc · Source time: 2026-12-13T20:09:33+00:00 · Ingested: 2026-12-13T21:41:00.185758+00:00
Original: 1a271066b059291f
Content coverage: full

### Attachments

- Name: muse-migration-2026-11-12.zip  
  Type: application/zip  
  Bytes: 11888236  
  MIME part: 1  
  Save with: `/opt/hatch/bin/hatch_gws_cli gmail +save-attachment --ref 1a271066b059291f/1 --account '39643d83d6364b17be6901e8503cafdc'`  
  Disposition: attachment; filename="muse-migration-2026-11-12.zip"
- Name: muse-migration-2026-11-12-supplement.zip  
  Type: application/zip  
  Bytes: 4782873  
  MIME part: 2  
  Save with: `/opt/hatch/bin/hatch_gws_cli gmail +save-attachment --ref 1a271066b059291f/2 --account '39643d83d6364b17be6901e8503cafdc'`  
  Disposition: attachment; filename="muse-migration-2026-11-12-supplement.zip"

### Message

From: <caixiangzhou9@gmail.com> [YOUR USER]
To: <3282446722@qq.com>, <caixiangzhou9@gmail.com> [YOUR USER]
Received: 2026-12-13T20:09:33Z (UTC)
Sent: Sun, 13 Dec 2026 14:09:33 -0600
Thread: 1a271066b059291f
Message ID: <CAPu6F3d-Or-N7V15ffmoDtudjVyqh84sTpehZ+We+FRG0ODLGA@mail.gmail.com>
Labels when Muse read it: UNREAD, SENT, INBOX
Mailbox state as last recorded by Muse's sync at 2026-12-13T21:41:00Z (UTC): In Inbox; Unread

### Body (text/plain)

老板，2026-12-14 每日迁移备份清单如下，全部备份内容逐项列全：

1. 主包 muse-migration-2026-11-12.zip（邮件附件）
里面是什么：迁移主包，含根级文件（MEMORY/USER/IDENTITY 等）、memory 记忆库、live 的 goals-live 与 cron.d 副本。
文件数和大小：102 个文件，11888236 字节。
当天状态：已重建并作为附件发送，小于 Gmail 25 MB 上限。

2. 补包 muse-migration-2026-11-12-supplement.zip（邮件附件）
里面是什么：补包，含敏感源文件原件（只在附件里，正文不写号码值）。
文件数和大小：25 个文件，4782873 字节。
当天状态：已重建并作为附件发送，小于 Gmail 25 MB 上限。

3. GPT 包 gpt-data-package.zip（Drive 链接）
里面是什么：2026-11-17 ChatGPT 网页端额外读到的全部信息（资料库 19 个文件、ChatGPT 导出索引、Meta 导出全文、迁移索引）。
文件数和大小：25 个文件，28759551 字节。
当天状态：已更新上传 Drive。链接：https://drive.google.com/file/d/1Cev43g0uR2VZQWHz7c7v26HCeFUBkjEB/view?usp=drivesdk

4. 全局包 global-backup.zip（Drive 链接）
里面是什么：全局备份，memory/ 递归、goals、your_files、feed、空间源码等全部用户数据，逐文件清单在包内 GLOBAL-MANIFEST.md。
文件数和大小：2966 个文件，471913142 字节。
当天状态：已更新上传 Drive。链接：https://drive.google.com/file/d/1hpSOfL03Gw_dRFEsL2WEA5p2b0CkgKpu/view?usp=drivesdk

5. 非 GitHub 数据包 non-github-data.zip（Drive 链接）
里面是什么：GitHub 仓库没收的三类数据——741 个 .dat 与图片等二进制文件、补包敏感源文件、两个空间 app.db 快照（包内有 README-标注.md 说明）。旁聊内容无文件形态、不在任何包内。
文件数和大小：1324 个文件，784743317 字节。
当天状态：CHANGED=1，内容有变化，已新上传（更新原 Drive 文件）。链接：https://drive.google.com/file/d/1OGYFeq2HZziGLlxExlcsq0xHeq2i3Pew/view?usp=drivesdk

6. ChatGPT 导出原始 zip（Drive 链接）
里面是什么：2026-11-12 ChatGPT 导出原件，内容不变、不每天重复上传。
文件数和大小：754 个文件，401124902 字节。
当天状态：沿用 Drive 原文件。链接：https://drive.google.com/file/d/10X7v_FmxuZF708djSTpHDkf08sUBn6q8/view?usp=drivesdk

7. GitHub 仓库 znine1019/muse-backup（私有仓库）
里面是什么：与本包配套的文本数据同步库。
当天状态：今日同步未完成——两次运行 sync-github.sh 均因服务重启中断，运行日志为空，未确认推送新文件；上次成功为 2026-12-13 晚推送 189 个文件，最新已知 commit SHA 前 16 位 d9e5363acfbf5010。同步失败不阻断本邮件，其余备份均已完成。


