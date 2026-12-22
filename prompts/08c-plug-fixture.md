`npm run plug -- --fake` now fails: the crew stops at prepare_worktree with "target dependencies are
missing: run npm install in TARGET_REPO". The dependency precheck (`assertTargetDependencies` in
src/workflows/fix-issue.mjs, added by prompt 05d) is correct for real targets; the fake fixture in
`scripts/pull-the-plug.mjs` is what is out of date, for two reasons:
1. `fakeFixture()` creates no `node_modules` directory in the fake target.
2. `shiftEnvironment()` sets `TARGET_TEST_CMD` to the quoted absolute node path
   (`"C:\Program Files\nodejs\node.exe" -e ...`); the precheck's `packageBin` reads the first word
   `"C:\Program` as a package binary and looks for it in `node_modules/.bin`.

Fix ONLY `scripts/pull-the-plug.mjs` (a live shift runs from this checkout: do not edit `src/`,
`package.json`, `runs/`, `runs-self/` or `workspace/`):
- In `fakeFixture()`, commit a `.gitignore` containing `node_modules/` in the base commit, and create
  an empty `node_modules/` directory in the fake target (not committed).
- Set the fake `TARGET_TEST_CMD` to `node -e "process.exit(0)"` (the command runs through a shell, and
  `node` is on PATH whenever this script runs).
Run Prettier on the file. Do NOT run the plug test yourself (it spawns child Node processes, which
your sandbox blocks); the operator will run it. Finish with the diff summary.
