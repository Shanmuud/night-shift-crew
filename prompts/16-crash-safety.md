Verified findings from an external review: crash-safety edges, logging, and a Scout facts bug. Plan
first, then fix each with a test. Files: `src/workflows/fix-issue.mjs`, `src/shift.mjs`,
`src/workflows/scout-sweep.mjs`, `scripts/supervise.mjs`, `src/git.mjs` if needed, tests.

## Crash safety (fix-issue.mjs)
1. **Resume on a dirty worktree.** If the process is killed during `tirion_fix`, the resumed run starts
   Tirion again on a worktree that may hold the killed run's partial edits; the commit step would then
   commit both. At the start of `tirion_fix` (before Tirion runs), when the worktree has uncommitted
   changes and HEAD is still the item's base commit (no crew commit yet), reset it to the base commit:
   `git reset --hard <baseSha>` and `git clean -fd` (no `-x`: never delete ignored files such as the
   `node_modules` junction). Log `operator`-visible event `worktree.reset` with the slug. Test with a
   dirty worktree fixture.
2. **Side effects in `decide` that are not once-only.** `lessons.remember(...)` (and any other side
   effect in `decide`) must run inside `ctx.effects.once(<key>)` like the others, so a kill between the
   ledger update and the effect's "done" record cannot write a lesson twice. Ledger status updates must
   be idempotent (setting the same status again is a no-op). Test: run decide twice with the same
   effects journal; one lesson.
3. **Orphaned base branches.** A kill during the local base scan can leave a `nightshift/base-*`
   branch (or worktree) behind. Remove it in a `finally` after the base scan, and on shift start remove
   any `nightshift/base-*` branch whose item is not in progress. Test.
4. **Target base moved.** Before marking an item ready, check that the target base branch still points
   at the `baseSha` the fix was built on. If not, still create the ready branch but add the ledger note
   `base moved: <old>..<new>` and show it in the report's ready line as "base moved since the fix: rebase
   before review". Test.
5. Store `readyBranch: "ready/<slug>"` on ready ledger items (keep `branch` as the work branch).
6. With GitHub enabled, before `gh pr create`, check `gh pr list --head <branch> --json number`; reuse
   the existing PR instead of creating a second one. (GitHub stays disabled by default; test with a
   fake command runner.)

## Logging and the supervisor
7. `state.attempted` counts retries (51 for 50 items in the real run). Count distinct items attempted
   (keep a separate `attempts` counter if needed) so MAX_ISSUES limits items, not attempts. Test.
8. `scripts/supervise.mjs` reuses `current.json` without checking it: if the recorded shift has
   already ended (`endsAt` <= now) or its status is not `running`, start a fresh shift instead of
   resuming. Test with a stale current.json.

## Scout facts (scout-sweep.mjs `exportedNames`)
9. It reads only the issue's first line. In Moment's `src/lib/parse/regex.js` the declaration at line 1
   is `var match1 = /\d/, // 0 - 9` and continues for 23 lines up to `regexes;`; `regexes` is reassigned
   at line 50 (`regexes = {};`). The facts listed only `match1`, the Scout said "safe", and the fix
   broke the build (the gate caught it). Parse the whole `var`/`let`/`export var` statement from the
   issue line to its terminating `;` at bracket depth 0 (skip strings, regex literals, template
   literals and comments, which contain commas, brackets and semicolons; a simple character scanner is
   enough). Collect every declarator name at depth 0 (the identifier at the start and after each
   top-level comma). If the scanner cannot find the end of the statement within 200 lines, or meets
   syntax it does not handle, return `namesUnknown: true` in the facts, and make the Scout prompt treat
   `namesUnknown` as "not safe" (attempt at most). Test with a 20-line declaration copied from
   Moment's regex.js pattern (regex literals with commas, comments, a final `regexes;`) and check that
   `regexes` is found and marked reassigned.

House rules: small functions, no line over 120 characters, never assign a `for` loop counter in its
body, no regex with nested or adjacent unbounded quantifiers (Sonar S8786), Prettier on changed files.
You may run single test files; do not run the full suite, `scripts/pull-the-plug.mjs` or
`scripts/supervise.mjs` (your sandbox blocks child Node processes). Finish with a list of the changes.
