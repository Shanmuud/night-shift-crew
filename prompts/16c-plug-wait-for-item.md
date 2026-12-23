Bug in `scripts/pull-the-plug.mjs` real mode (found by a real run on Moment, `npm run plug`):
`waitForFinal(ledgerFile, child, deadline)` returns as soon as ANY ledger item has a final status. In real
mode the Scout marks several other items `skipped` before the fix starts, so after the restart the script
returned at once with an unrelated skipped item, killed the resumed shift before it logged anything, and
reported "resume identifies the same item and node: missing" and "item reached a final status: skipped".
Fake mode has one item, so it never showed.

Fix:
1. `waitForFinal` takes the killed item's slug and waits until THAT item has a final status; it returns that item.
2. If no `shift.resume` event exists after the restart, `evaluatePlugEvidence` must not treat the whole log as
   "after resume" (today `all.lastIndexOf(undefined)` is -1, so every earlier node looks repeated). Use only
   entries after the restart time instead, and keep the "resume identifies the same item and node" row failing.
3. Tests (offline, no child processes): a ledger with other items already `skipped` and the killed item still
   `in_progress` must not count as final; then the killed item becoming `ready` returns it. And the missing-resume case.
Keep functions small, no line over 120 characters, no regex with nested or adjacent unbounded quantifiers, never
assign a for-loop counter in its body. Run Prettier on changed files. Run only the test files you touch; do not run
the plug or supervise scripts.
