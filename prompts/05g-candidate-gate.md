The SonarQube gate gives false failures in local mode. Read `src/sonar.mjs` (`scan`) and the
`sonar_check` step in `src/workflows/fix-issue.mjs`. Plan first, then fix.

Evidence from a live run. Item `javascript-s6861-src-lib-parse-regex.js`: Tirion's fix removed all 10
issues and introduced none, the tests passed and the Gatekeeper approved, but the candidate
project's quality gate was `ERROR`:

```
period: PREVIOUS_VERSION
new_violations: ERROR, actual 6, threshold 0
new-code issues: 6 x javascript:S7773 in src/lib/create/from-string.js (lines 129-185)
```

Those 6 issues belong to a **different, earlier item**: the previous candidate scan was a branch
that had fixed `from-string.js`, and this branch has the original code there. Community Edition has
no branch analysis, and one candidate project is shared by every item, so "new code" means "changed
since the previous candidate", not "changed by this fix".

Fix it so that "new code" means exactly this fix's diff, and the gate stays the real SonarQube
verdict:
1. In local mode, `sonar_check` first scans the **base commit** into the candidate project with
   `-Dsonar.projectVersion=base-<slug>-<attempt>`, then scans the **fix commit** with
   `-Dsonar.projectVersion=fix-<slug>-<attempt>`. The candidate project's new-code period is the
   previous version, so after the second scan, new code is the fix's diff. To scan the base commit,
   use a second short worktree for the base (`<WORKTREES_DIR>/b-<hash>`, same `node_modules` link,
   removed safely with `removeWorktree` afterwards), or check out the base in the fix worktree,
   scan, then check out the fix again. Pick the simpler one that cannot lose the fix commit.
2. `scan()` accepts `projectVersion` and passes it as `-Dsonar.projectVersion`.
3. After the fix scan, read the gate and also the new-code issues
   (`api/issues/search?componentKeys=<candidate>&inNewCodePeriod=true&resolved=false`), and save both
   in the step result. When the gate fails, the reasons name the failing conditions
   (`new_violations 2 > 0`, and the new issues' rule, file, line and message), so the morning report
   says why in plain words.
4. Both scans run inside the same `effects.once("<slug>:scan:<sha>")` call. A crash in between just
   reruns both on resume.
5. In cloud mode keep branch analysis as it is.
6. Unit-test the scan sequence with a stub runner: base first with the base version, then the fix
   with the fix version, then the gate and new-code reads.

House rules: normal multi-line code, Prettier, small functions. Do not run
`scripts/pull-the-plug.mjs` or `scripts/supervise.mjs`. Finish by listing changes and the test
result.
