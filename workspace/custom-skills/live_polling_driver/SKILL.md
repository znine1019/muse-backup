# Run a live polling driver

## Build the driver as a scheduled task

- Load this skill before you build or change any job that polls a live source until a terminal condition is met.

- Create the driver with `cron.add` when the user asks for a scheduled task.

- Never substitute a watcher hook or manual checking for a scheduled task the user asked for.

- Set the interval from the pace the source actually changes and keep the job running until the terminal condition is met.

- Name the terminal condition in the job itself so a later round can tell whether the work is done.

## Keep each round short and stateful

- Do exactly one check per round and exit promptly after it.

- Never loop inside a round for most of the interval because overlapping rounds get coalesced and long rounds run out of time.

- Keep a state file that records the last checked round, the last delivered update, and the current score or status.

- Record each new state in the state file with enough history to compare it against earlier states.

- Compare the current state with the recent history at the start of each round.

- Treat a state that repeats for a third time as a stuck state and bring it to the user for a ruling instead of polling on in silence.

- Do not keep looping on a state that cannot change on its own because the loop only burns rounds and hides the deadlock.

- Read the state file at the start of each round and write it back before the round exits.

- Treat a round that cannot finish its single check as failed and leave the state file unchanged so the next round retries the same check.

## Check the live source is alive first

- Check that the process and display the source needs are running before you poll it.

- Restart or reinstall the source client from the documented recovery steps when it is gone and report that you did so.

- Report plainly when the source is down instead of staying silent because silence reads as stopped work.

- Stop polling only when the terminal condition is met or the user tells you to stop.

## Deliver and verify each update

- Send one update for each new state change and record it as delivered only after the send succeeds.

- Check that the update actually reached its destination before you mark it delivered in the state file.

- Re-read the live source after you write to it and before you report that it changed.

- Never report that a space or board is updated when you have not re-read it after the write.

- When the live source and your record disagree, resubmit the missing change and report the correction plainly.

- Before you send a brief, check the last move or action for an obvious loss it caused, such as a piece left where the other side can take it for free.

- Flag that loss in the brief when you find it instead of reporting the move as routine.

- Send the update once more when the first send did not land and say that it is a re-send.

- Never mark an update delivered when you only prepared it.

- Report each round briefly with the round number, the state you saw, and whether the update went out.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.

## Alternatives for better results

- Lengthen the interval when the source changes slowly because fewer rounds mean fewer overlaps and fewer wasted checks.

- Shorten the interval only when the user needs faster updates and the single check still finishes well inside the interval.

- Ask the user before you change the terminal condition because the latest instruction is the live one.
