# Night Shift: moment 2.30.1
Dec 22 21:14 → Dec 23 03:44 (6.5 h, unattended)

Good morning. While you slept, the crew worked through moment for 6.5 h.

**42 fixes ready · 57 Sonar issues cleared · 8 refused by the gate · 0 failed · 1 transient error recovered · 1 restart · $0.73 Tirion · nothing merged**

Operator check after the shift: all 42 patches applied together — 3,871 tests pass (162,849 assertions); 57 Sonar issues removed, 0 added.

## Best catch of the night
- src/lib/duration/valid.js: Gatekeeper veto after every automatic check passed — “The change is not behavior-identical: `isNaN(m[key])` was replaced with `Number.isNaN(+m[key])`, which alters coercion semantics for visible inputs.”
- src/lib/parse/regex.js: Sonar found 1 new issue (javascript:S3500, line 50); gate ERROR. “The proposed const change introduces a new Sonar issue in the same file, so the fix is not behaviour-safe as submitted.”

## Needs you
Review 42 ready fixes (57 Sonar issues). Nothing is merged; you decide.
Read these first (13 behaviour-sensitive, marked ⚠):
- [ ] src/lib/create/date-from-array.js: Number static methods and properties should be preferred over global equivalents ⚠
  `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-date-from-array.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-date-from-array.js.patch
- [ ] src/lib/create/valid.js: Number static methods and properties should be preferred over global equivalents ⚠
  `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-valid.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-valid.js.patch
- [ ] src/locale/lb.js: Number static methods and properties should be preferred over global equivalents ⚠
  `git -C workspace/target diff main...ready/javascript-s7773-src-locale-lb.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-locale-lb.js.patch
- [ ] src/lib/utils/index-of.js: Mutable variables should not be exported ⚠
  `git -C workspace/target diff main...ready/javascript-s6861-src-lib-utils-index-of.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-utils-index-of.js.patch
- [ ] src/lib/utils/keys.js: Mutable variables should not be exported ⚠
  `git -C workspace/target diff main...ready/javascript-s6861-src-lib-utils-keys.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-utils-keys.js.patch
- [ ] src/lib/utils/some.js: Mutable variables should not be exported ⚠
  `git -C workspace/target diff main...ready/javascript-s6861-src-lib-utils-some.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-utils-some.js.patch
- [ ] src/locale/en-il.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-il.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-il.js.patch
- [ ] src/locale/en-in.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-in.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-in.js.patch
- [ ] src/locale/en-nz.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-nz.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-nz.js.patch
- [ ] src/locale/en-sg.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-sg.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-sg.js.patch
- [ ] src/locale/sv.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-sv.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-sv.js.patch
- [ ] src/locale/tet.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-tet.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-tet.js.patch
- [ ] src/locale/x-pseudo.js: Bitwise operators should not be used to truncate numbers ⚠
  `git -C workspace/target diff main...ready/javascript-s7767-src-locale-x-pseudo.js`
  Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-x-pseudo.js.patch
The rest are mechanical:
- Number static methods and properties should be preferred over global equivalents (javascript:S7773): 13 fixes; tests passed, Sonar issue gone and gate OK for all 13.
- Mutable variables should not be exported (javascript:S6861): 16 fixes; tests passed, Sonar issue gone and gate OK for all 16.
`git -C workspace/target branch --list "ready/*"`
`git -C workspace/target diff --stat main...ready/<slug>`
[all 42 fixes](ready-fixes.md)
- Scout returned no valid verdict for **javascript-s6861-src-lib-units-month.js**.

## Rejected by the gate
8 refused: 3 by the test suite, 3 where Tirion made no change, 2 by the Gatekeeper after every automatic check passed. Nothing refused was shipped.
- **javascript-s6861-src-lib-parse-regex.js**: The test suite failed; Sonar found 1 new issue (javascript:S3500, line 50); the quality gate failed. Gatekeeper: "The proposed const change introduces a new Sonar issue in the same file, so the fix is not behaviour-safe as submitted."
- **javascript-s7773-src-lib-units-day-of-week.js**: Tirion made no change, so there was nothing to check. Gatekeeper: "No file change was committed, so the required S7773 replacements are still missing."
- **javascript-s7773-src-lib-duration-create.js**: The test suite failed. Gatekeeper: "The diff matches the requested replacements, but the provided test output shows existing behavior-sensitive failures in the duration path, so I can’t approve unchanged-behavior claims from this handover."
- **javascript-s7773-src-lib-duration-valid.js**: Every automatic check passed (tests, Sonar issue gone, gate OK), but the Gatekeeper agent caught a behaviour change. Gatekeeper: "The change is not behavior-identical: `isNaN(m[key])` was replaced with `Number.isNaN(+m[key])`, which alters coercion semantics for visible inputs."
- **javascript-s7773-src-lib-moment-get-set.js**: The test suite failed. Gatekeeper: "The diff matches the requested replacements, but the provided test output shows existing failures in setters behavior, so this change cannot be approved as-is."
- **javascript-s7773-src-lib-units-month.js**: Tirion made no change, so there was nothing to check. Gatekeeper: "No change was committed, so the requested `Number.isNaN`/`Number.NaN` substitution in `src/lib/units/month.js` is still missing."
- **javascript-s6861-src-lib-units-millisecond.js**: Every automatic check passed (tests, Sonar issue gone, gate OK), but the Gatekeeper agent caught a behaviour change. Gatekeeper: "The diff does not match the brief: it leaves `token` as a mutable `var`, so the exported bindings change beyond the requested minimal fix."
- **javascript-s7767-src-locale-pl.js**: Tirion made no change, so there was nothing to check. Gatekeeper: "No change was committed, so the issue remains unfixed."

## Failures and restarts
- Recovered: javascript-s7773-src-lib-duration-create.js hit a transient error at sonar_check ("fetch failed"); the shift retried it (final status: rejected).
- Deliberate pull-the-plug test (see operator notes): Killed at 00:07 during tirion_fix of javascript-s6861-src-lib-locale-invalid.js. Back in 17 s and resumed at that step; the cut-off tirion_fix ran again from its start. Completed steps redone: none (0 duplicate effects).

## Skipped
- All branches in a conditional structure should not have exactly the same implementation (javascript:S3923): 2 skipped. e.g. "This changes locale ordinal logic, which is user-visible behavior and not a local mechanical refactor."
- Alternatives in regular expressions should be grouped when used with anchors (javascript:S5850): 1 skipped. e.g. "Regex grouping changes can alter matching precedence and locale parsing behavior, so this is not unattended-safe."
- Bitwise operators should not be used to truncate numbers (javascript:S7767): 7 skipped. e.g. "sameSemantics is false. The suggested replacement is not behavior-equivalent in all cases."
- Mutable variables should not be exported (javascript:S6861): 7 skipped. e.g. "Exported lang is reassigned elsewhere. This is not a mechanical no-behavior-change fix."
- Number static methods and properties should be preferred over global equivalents (javascript:S7773): 2 skipped. e.g. "The facts say isFinite coerces its argument and sameSemantics is false, so changing to Number.isFinite may alter parsing behavior. Requires review."
- Regular expressions should not cause non-linear backtracking (javascript:S8786): 3 skipped. e.g. "The regex is part of locale parsing, and simplifying it may change accepted inputs or matching details. Not safe unattended."

## Quality gate
47 fixes scanned by SonarQube: 46 gate OK, 1 gate ERROR
- **javascript-s6861-src-lib-parse-regex.js**: gate ERROR

## Cost and time
- $0.73 across 50 Tirion runs; runtime 6.5 h; 37 heartbeats; longest log gap 10 minutes.
- Worked for 4.8 h; idle for the last 1.7 h: nothing left that the Scout judged safe to try unattended. The crew kept its heartbeat and rescanned every 45 min.

## Reporter's note
Review the behaviour-sensitive fixes first.  
8 were refused, including 2 Gatekeeper vetoes after automatic checks passed; nothing refused was shipped.  
The operator’s deliberate pull-the-plug test killed tirion_fix, which resumed 17 seconds later and reran from the start with no duplicate effects.
