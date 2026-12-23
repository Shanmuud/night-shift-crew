`decide` tool in `src/workflows/fix-issue.mjs` (read it and its tests first). Four small changes:

1. Order: today the worktree cleanup (`effects.once(`${slug}:cleanup:${attempt}`)`) runs AFTER the final ledger
   status. Anything that waits for the final status (the pull-the-plug script, the shift loop) can stop the process
   before cleanup and leave a worktree behind. Run the cleanup BEFORE the final `ledger.setStatus` (ready and rejected
   paths), keeping the same effect key so a resume never repeats it. The ready patch and branch come from the target
   repo's refs, not the worktree, so removing the worktree first is safe; check that nothing after it reads the worktree.
2. GitHub (only when `ctx.config.githubEnabled`; default off): push and open the draft PR from the reviewed branch
   `ready/<slug>` (today it pushes the `nightshift/<slug>` work branch). Keep `--draft`, keep reusing an existing PR from
   `gh pr list --head`. Log one event `pr.create` with `{ slug, branch: "ready/<slug>", draft: true, pr }` after a create
   (and `pr.reuse` when reused); `scripts/judge-check.mjs` reads `pr.create` events and requires `draft === true`.
3. Persist the verify result on the ledger for both ready and rejected items: `tests: { passed, ... }` with the fields
   `testWorktree` already returns (no output text over 2,000 characters; trim it), and `guard: { passed, reasons }`.
4. Base moved: keep marking the fix ready (a moved base does not make a verified fix wrong; the reviewer rebases), keep
   the ledger `note`, and add `baseMoved: true` to the ledger entry. In `src/report.mjs`, show ready items with
   `baseMoved` with a short "base moved since this was verified: rebase and re-run tests" line in their row (HTML and
   Markdown). If no item has it, nothing changes in the report.

Tests (offline, fake exec for git/gh): cleanup happens before the final status; GitHub path pushes `ready/<slug>` and
logs `pr.create` with `draft: true`; reuse logs `pr.reuse`; tests/guard persisted on ready and rejected; baseMoved row
text. House rules: small functions, lines under 120 characters, no regex with nested or adjacent unbounded
quantifiers, never assign a for-loop counter in its body, Prettier on changed files. Run only the test files you
touch; do not run the full suite, the plug or supervisor scripts.
