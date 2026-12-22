The overnight shift will likely run out of safe work hours before it ends; after that the log holds
only heartbeats and rescans. The report must say so plainly instead of letting "6.5 h, unattended"
suggest constant work. In `src/report.mjs`:
- Compute active time: from the shift start to the last log entry that is item work (events
  `step.start`, `tirion.start`, `tirion.done`, `item.error`, or any event with a `slug`), and idle
  time: from that entry to the shift end (or the last log entry if the shift has not ended).
- If idle time is 15 minutes or more, add one line to "Cost and time" and give it to the Reporter
  facts: "Worked for 4.3 h; idle for the last 2.2 h: nothing left that the Scout judged safe to try
  unattended. The crew kept its heartbeat and rescanned every <RESCAN_MINUTES> min." (use
  `config.rescanMinutes`; if a rescan during the idle period queued new work, the idle time ends there
  by construction).
- If idle time is under 15 minutes, add nothing.
Tests in `test/report.test.mjs`: a fixture with item work ending 2 h before shift end (line present,
correct numbers) and one with no idle tail (line absent). Touch only `src/report.mjs` and
`test/report.test.mjs`. Prettier on both. You may run `node --test test/report.test.mjs`.
