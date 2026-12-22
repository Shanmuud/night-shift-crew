Bug in `idleTimeSentence` (`src/report.mjs`, prompt 10h): it counts every `step.start` and every entry
with a `slug` as item work. But the Scout sweep also logs `step.start` (nodes `fetch_issues`,
`prefilter`, `facts`, `scout`, `enqueue`, no slug) every rescan, and the sweep logs `item.skipped` and
`item.queued` with a slug. So a rescan every 45 min resets the idle time and the line never appears.
Real log line: `{"event":"step.start","message":"step 1/5 fetch_issues","node":"fetch_issues",...}`.
Item work is: `tirion.start`, `tirion.done`, `item.error`, `workflow.resume`, and `step.start` entries
that have a `slug` (fix-issue steps). Not item work: sweep steps (no slug), `item.skipped`,
`item.queued`, `heartbeat`, `shift.*`, `supervisor.*`. Add a test whose idle tail contains a full sweep
(five sweep `step.start` entries without slug, one `item.skipped` with a slug) and heartbeats: the idle
line must still appear with the right hours. Touch only `src/report.mjs` and `test/report.test.mjs`.
Prettier on both. You may run `node --test test/report.test.mjs`.
