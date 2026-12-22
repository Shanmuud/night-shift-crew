A data-loss bug found in the second live run, on Windows. Read `src/git.mjs` and
`src/workflows/fix-issue.mjs`. Plan first, then fix.

What happened: each worktree gets a `node_modules` directory junction that points at the target's
real `node_modules`. When the `decide` step cleans up with `git worktree remove --force <dir>`, git
deletes the worktree recursively and **follows the junction**, so it deleted the target's real
`node_modules` (all 599 packages). The next item's tests then failed with "Unable to find local
grunt", and the gate rejected a correct fix (Sonar: target gone, nothing introduced, gate OK; the
Gatekeeper approved).

Fix:
1. `unlinkNodeModules(dir)` in `src/git.mjs`: if `<dir>/node_modules` is a symlink or junction
   (`lstat(...).isSymbolicLink()`; on Windows a junction also reports `isSymbolicLink()` true through
   `lstat`), remove only the link itself (`fs.unlink`, or `fs.rmdir` without `recursive` if unlink
   refuses), never its contents. If it is a real directory, leave it alone.
2. `removeWorktree(repo, dir)` calls `unlinkNodeModules(dir)` first, then
   `git worktree remove --force`. It also verifies afterwards that `<repo>/node_modules` still exists
   when it existed before, and throws a clear error if it vanished (fail loudly; never silently lose
   the target's dependencies).
3. At the start of each item (`prepare_worktree`), check that `<targetRepo>/node_modules` exists and
   contains the first word of `TARGET_TEST_CMD` when that word is a package bin (for example `grunt` under
   `node_modules/.bin` for `npx grunt ...`). If it is missing, stop the item with the error
   "target dependencies are missing: run npm install in TARGET_REPO" instead of producing a misleading
   test failure. Log it as an operator problem, not a gate rejection.
4. Test it for real: in a temp dir make a fake repo with `node_modules/pkg/file.txt`, a worktree, and
   a junction or symlink to it. Call `removeWorktree`, and assert that `node_modules/pkg/file.txt`
   still exists.

House rules: normal multi-line code, Prettier, small functions. Do not run
`scripts/pull-the-plug.mjs` (it hangs in your sandbox). Finish by listing changes and the test result.

Also: the ledger stores whole SonarQube issue objects (about 40 fields each). Keep only
`{ key, rule, severity, line, message, effort, type }` per issue in the ledger and in the
`groupIntoItems` output, so the ledger stays readable.
