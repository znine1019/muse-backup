# Skill improvement notes

Last run: 2026-12-18 05:31 Asia/Shanghai. Window since 2026-12-17 00:23.

## Changed

- Nothing. No skill or connector doc was created, edited, merged, or retired this run.

## Checked

- `what-went-wrong.md`: empty. No failed tool calls, scheduled runs, or subagent turns were recorded in this window.
- Conversations since the snapshot: the 2026-12-17 leave-image edit changed only the three named time fields on the original image, kept the 709x1536 size, added no watermark, and drew no user correction, consistent with the standing pixel-edit standard. The user chose Gongzhonghao topic A on 2026-12-17 evening and said to write it now, and the issue was delivered the same night as plain dialogue text with a cover and three JPG illustrations, text added as overlay, each image checked, and one small disclosed defect, a few tiny pseudo-text-like marks on the cover figure's coat, with the redo decision left to the user and no verdict yet. That is progress against the `gongzhonghao_issues` measurement criterion, which covers anatomy crops, posture and caption mismatch, missing labels, and line endpoints, none of which occurred. The pseudo-text marks are a different, minor defect class from a single instance, and the skill is inside its measurement window until 2026-12-28, so it was not edited. If pseudo-text on clothing or signs recurs, or the user asks for a redo on that ground, add a check for it after the window or sooner if it repeats.
- The migration backup completed on both 2026-12-17 and 2026-12-18, five packages rebuilt and verified, Drive updated, and the backup email sent to both mailboxes, but the GitHub sync was interrupted by service restarts twice on each night and pushed nothing, with the pending count growing from 109 to about 136 files and the repository still at its 2026-12-15 head. This is now a repeat, as flagged last run. I searched the shipped and learned catalogs for a resumable sync or backup recovery skill and the GitHub connector doc, and none covers this. The cause on record is still service restarts plus the missing long-term GitHub authorization, not agent method: the pending files are preserved in chunk lists, the failure is reported honestly each night without blocking the email, and the user already holds the daytime catch-up push versus automatic run choice, unanswered. A new skill cannot grant authorization or stop restarts, and the fix belongs to the job owner and that pending user decision, so no skill was written from a guessed method.
- The WorkBuddy daily claim completed on 2026-12-18, continuous day 40, after the client was wiped by a VM reset and reinstalled, with the balance limitation stated. No coursework paper, verbatim full-text delivery, or live polling run occurred, so `friend_coursework_papers`, `verbatim_full_text`, and `live_polling_driver` were not exercised or contradicted.
- Learned files: four managed skills (`friend_coursework_papers`, `gongzhonghao_issues`, `live_polling_driver`, `verbatim_full_text`), all active, none marked `needs_review`, no amendments, no custom connector docs, and no overlap worth merging. `friend_coursework_papers` is inside its measurement window until 2026-12-18 12:20 Asia/Shanghai and `gongzhonghao_issues` until 2026-12-28, so neither was touched. `live_polling_driver` and `verbatim_full_text` review dates have passed but neither showed a failure in this window, so both stay as they are.

## Decisions standing

- Hold changes when the window shows healthy work or no failures. An empty failure record and uncorrected routine work are not a reason to edit a sound skill.
- Do not edit a managed skill inside its measurement window unless new evidence shows the same failure recurring. A single minor defect of a new class is noted for the window review, not encoded at once.
- The repeated GitHub sync interruption is an infrastructure and authorization problem owned by the backup job and the user's pending catch-up decision, not a missing skill. Do not encode a guessed sync method here.

## Left for next time

- Watch the 2026-12-18 17:36 Gongzhonghao run, which must not repeat the A issue already delivered, and whether the user rules on the cover pseudo-text marks. A repeat of pseudo-text defects would justify adding that check to `gongzhonghao_issues`.
- Re-check `friend_coursework_papers` after its window ends 2026-12-18 and `gongzhonghao_issues` after 2026-12-28, against their stated success criteria.
- Watch whether the GitHub sync lands on a later automatic run or the user chooses the daytime catch-up push. Only a failure of method, such as lost pending files or a false success report, would reopen it for this job.
