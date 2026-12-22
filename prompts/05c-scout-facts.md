Improve the Scout, from the first live sweep on Moment.js: it queued 5 of 29 items. Its reasons
were sound, but it had to guess about things a tool can check. Read `src/agents/scout.mjs`,
`src/workflows/scout-sweep.mjs`, `src/workflows/fix-issue.mjs`, `src/report.mjs` and `docs/DESIGN.md`.
Plan first, then build. Add tests for each change, and keep all tests passing.

1. **Facts before judgment: a `facts` tool step** in `scout-sweep`, between `prefilter` and
   `scout`. For each candidate it computes deterministic facts with plain code (no model):
   - For `javascript:S6861` (exported mutable `var`): the exported names on the issue lines, and for
     each name whether it is ever reassigned or mutated anywhere under the target's `src/` outside
     test paths (`name =`, `name +=`, `name++`, `++name` and the other compound assignments, as a whole
     word, excluding the declaration line itself and excluding `==`/`===`). Report
     `reassigned: true|false` and up to 3 example locations.
   - For `javascript:S7773` (`isNaN`/`isFinite`/`parseInt`/`parseFloat`/`NaN` -> `Number.*`): the
     global it replaces, and whether that global coerces its argument. `parseInt`, `parseFloat`
     and `NaN` are identical to their `Number.*` forms, so `sameSemantics: true`. `isNaN` and
     `isFinite` coerce, so `sameSemantics: false`.
   - For `javascript:S7767` (bitwise truncation `~~x` / `x | 0` -> `Math.trunc`): `sameSemantics: false`
     (they differ for values beyond 32 bits and for NaN).
   - For anything else: `{}`.
   The Scout input shows these facts per candidate. The Scout instructions say to trust the facts
   over its own guesses: an S6861 item whose names are never reassigned is mechanical and safe, and
   an S7773 item with `sameSemantics: true` is safe.
2. **A third verdict: `attempt`.** The Scout answers `safe` (mechanical, behaviour cannot change),
   `attempt` (the change might alter behaviour in edge cases, but the target's tests and the gate can
   tell; worth trying because nothing merges without a human), or `unsafe` (public API change, the
   tests would need changing, or the change cannot be checked). `safe` and `attempt` items are queued,
   and `safe` items come first (priority +5). `attempt` items carry `risk: "behaviour-sensitive"` in
   the ledger. The fix-issue brief tells Tirion that the change is behaviour-sensitive and to keep
   behaviour identical for every input it can see. The Gatekeeper input says so too. The morning
   report marks such ready items "behaviour-sensitive: review carefully" and lists them separately.
   Rejections of `attempt` items count as the gate doing its job; the report says that plainly.
3. **The ledger shows the facts.** Store `facts` and `scoutVerdict` on every item. The report's
   Skipped section groups the skipped items by reason.
4. Update `docs/DESIGN.md` (the scout-sweep section and the Scout's verdicts) to match.

House rules: normal multi-line code, format with Prettier before you finish, small functions, no
secrets on command lines or in logs. Finish by listing what changed and the test result.

## Also fix the pull-the-plug script (`scripts/pull-the-plug.mjs`)

**Important: do not run `scripts/pull-the-plug.mjs` yourself.** Its child processes cannot start
inside your sandbox, so the run hangs. The operator runs it outside the sandbox. Here is the
operator's latest `--fake` result:

```
PULLING THE PLUG at 2026-12-22T15:10:06.641Z: js-r1-src-target.js step 6/8 sonar_check
[shift] Picked up again after a stop with no stop line, the process was killed. Resuming at js-r1-src-target.js at step 6/8 (sonar_check).
[workflow] Resuming js-r1-src-target.js at sonar_check.
[workflow] step 7/8 review js-r1-src-target.js
[workflow] step 8/8 decide js-r1-src-target.js
PASS | resume identifies the same item and node | js-r1-src-target.js sonar_check
FAIL | no completed node was repeated | review
PASS | no duplicate completed effects | none
PASS | item reached a final status | ready
PASS | kill target was reached | sonar_check
```

The crew behaved correctly. The check is wrong: the `step.start` line for the resumed node was logged
before the kill, so after the resume the first `step.start` is the next node. Rewrite the check:
take the nodes that **completed** before the kill (every `step.start` before the killed node for
that item, which is `prepare_worktree` through `verify` here), and pass only if none of them
appears in a `step.start` for that item after the resume, and if the `workflow.resume` line names
the killed node. Put the check in a pure function and unit-test it with this exact log sequence (it
must pass) and with a sequence where `commit` reappears after the resume (it must fail).

**Real mode.** Today the script refuses to run without `--fake`, but the demo needs the real test.
Without `--fake`, use the configured target and tools from `.env`, a fresh `RUNS_DIR` under
`runs/plug-<YYYYMMDD-HHMM>`, `MAX_ISSUES=1`, `MIN_MINUTES_PER_ISSUE=0`, `SHIFT_HOURS=1`, and kill at
`--at` (default `sonar_check`). After the restart, wait for the item's final status, then stop the
shift (SIGINT; on Windows `taskkill /T /F` is fine), write the report for that shift, and print the
table. The real run takes about 5 minutes. In fake mode, make each fake tool step take about 1.5 s
(`FAKE_STEP_DELAY_MS`, default 1500 in fake mode, 0 otherwise), so the kill lands on the intended
node and not on a later one. Make heartbeats in fake mode at most one every 5 seconds.
