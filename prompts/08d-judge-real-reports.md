`scripts/judge-check.mjs` now over-scores: the fake pull-the-plug run (`runs/plug-fake-*/`) writes a
morning report for a 36-second fake shift, and the checks "Morning reports are honest" and "Morning
report HTML" count it. Those checks must only count reports from real shifts.

Fix ONLY `scripts/judge-check.mjs` and `test/judge-check.test.mjs` (a live shift runs from this
checkout: do not edit `src/`, `package.json`, `runs/`, `runs-self/` or `workspace/`):
- Add an exported pure helper `isRealShiftReport(path)` that returns false for any path with a
  directory segment starting with `plug-` (either separator), true otherwise. Use it to filter the
  report lists in both checks. Evidence should say how many real reports were found and how many
  plug-test reports were ignored, for example `0 real reports (1 plug-test report ignored)`.
- The pull-the-plug check keeps using `runs/plug-*` evidence as it does now.
- Tests: Windows and POSIX paths, a plug dir, a real shift dir, and a file merely named `plug-x.md`
  inside a real shift dir (that one counts as real: only directory segments matter).
Run Prettier on both files. You may run `node --test test/judge-check.test.mjs`. Finish with the diff
summary.
