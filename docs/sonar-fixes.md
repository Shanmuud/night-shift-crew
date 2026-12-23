# Sonar fixes: before and after

Real SonarQube issues fixed on real code, with evidence for each. Diffs below are excerpts of the
full patches (`runs/<shift>/ready/*.patch`, `git diff master...sonar-manual`). Two codebases:

1. **The target**: Moment.js 2.30.1. The crew fixes these **unattended, overnight**. Every fix is
   written by Tirion and accepted only when the tests pass and a fresh SonarQube scan shows the issue
   gone, nothing new, and the quality gate OK.
2. **This repo** (SonarQube project `nightshift-crew`). The crew ran a shift on its own code, and
   Tirion fixed the issues the crew's Scout refused to touch unattended.

Final numbers from the overnight run `runs/2026-12-22-2114` (2026-12-22 21:14 to 2026-12-23 03:44 IST),
taken from its `ledger.json` and confirmed by a separate SonarQube rescan (below).

## How a fix is proven (local SonarQube Community, no branch analysis)

For each work item (one rule in one file), the Gatekeeper's `sonar_check` step:

1. Scans the **base commit** into project `nightshift-target-candidate` with
   `sonar.projectVersion=base-<slug>-<attempt>`.
2. Scans the **fix commit** into the same project with `sonar.projectVersion=fix-<slug>-<attempt>`.
   The new-code period is therefore exactly the fix's diff.
3. Records `targetGone` (the issues the item was created for are gone), `introduced` (new
   issues in the fix) and the quality gate status in the item's ledger entry
   (`runs/<shift>/ledger.json` → `sonar`).

An item becomes **ready** (a `ready/<slug>` branch plus a patch in `runs/<shift>/ready/`) only if
the tests pass, the diff guard passes, `targetGone` is true, nothing is introduced, the gate is
OK, and the Gatekeeper agent approves. The crew never merges.

## 1. Moment.js: fixed unattended by the crew

**42 fixes ready, clearing 57 Sonar issues.** Each one has the target issue gone in its own fix scan,
0 issues introduced and the quality gate OK. By rule:

| Rule                                                             | Fixes  | Issues cleared | Behaviour-sensitive (human reads first) |
| ---------------------------------------------------------------- | ------ | -------------- | --------------------------------------- |
| `javascript:S7773` Number static methods over globals            | 16     | 27             | 3                                       |
| `javascript:S6861` Mutable variables should not be exported      | 19     | 23             | 3                                       |
| `javascript:S7767` Bitwise operators should not truncate numbers | 7      | 7              | 7                                       |
| **Total**                                                        | **42** | **57**         | **13**                                  |

### Independent check: all 42 fixes together, rescanned

The per-fix scans prove each fix on its own. To check them together, the operator applied all 42
ready patches to Moment.js `main` on one branch (`combined-ready` in the target repo) on
2026-12-23:

- `git am`: **42 of 42 applied cleanly**.
- Moment.js tests (`npx grunt test:node`): **3,871 tests, 162,849 assertions, 0 failed**.
- SonarQube, same settings, two fresh projects: `main` has **246** open issues and `combined-ready`
  has **189**. That is **57 removed, 0 added** (compared by rule and file). `main` shows 246 rather than
  the shift's baseline of 245 because this search counts every issue type, vulnerabilities included.

<details><summary>All 42 ready fixes</summary>

| File                                      | Rule               | Issues | Kind                | Gone in rescan | Introduced | Gate | Branch                                                           |
| ----------------------------------------- | ------------------ | ------ | ------------------- | -------------- | ---------- | ---- | ---------------------------------------------------------------- |
| `src/lib/create/from-string.js`           | `javascript:S7773` | 6      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-from-string.js`           |
| `src/lib/units/day-of-week.js`            | `javascript:S6861` | 3      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-day-of-week.js`            |
| `src/lib/format/format.js`                | `javascript:S6861` | 2      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-format-format.js`                |
| `src/lib/locale/ordinal.js`               | `javascript:S6861` | 2      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-ordinal.js`               |
| `src/lib/create/date-from-array.js`       | `javascript:S7773` | 2      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-date-from-array.js`       |
| `src/lib/create/valid.js`                 | `javascript:S7773` | 2      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-valid.js`                 |
| `src/lib/duration/get.js`                 | `javascript:S7773` | 2      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-duration-get.js`                 |
| `src/lib/moment/constructor.js`           | `javascript:S7773` | 2      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-moment-constructor.js`           |
| `src/lib/moment/diff.js`                  | `javascript:S7773` | 2      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-moment-diff.js`                  |
| `src/locale/lb.js`                        | `javascript:S7773` | 2      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7773-src-locale-lb.js`                        |
| `src/lib/locale/base-config.js`           | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-base-config.js`           |
| `src/lib/locale/calendar.js`              | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-calendar.js`              |
| `src/lib/locale/formats.js`               | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-formats.js`               |
| `src/lib/locale/invalid.js`               | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-invalid.js`               |
| `src/lib/locale/relative.js`              | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-relative.js`              |
| `src/lib/moment/min-max.js`               | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-moment-min-max.js`               |
| `src/lib/units/constants.js`              | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-constants.js`              |
| `src/lib/units/day-of-month.js`           | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-day-of-month.js`           |
| `src/lib/units/hour.js`                   | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-hour.js`                   |
| `src/lib/units/minute.js`                 | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-minute.js`                 |
| `src/lib/units/second.js`                 | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-second.js`                 |
| `src/lib/units/week.js`                   | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-week.js`                   |
| `src/lib/units/year.js`                   | `javascript:S6861` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-year.js`                   |
| `src/lib/utils/index-of.js`               | `javascript:S6861` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-utils-index-of.js`               |
| `src/lib/utils/keys.js`                   | `javascript:S6861` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-utils-keys.js`                   |
| `src/lib/utils/some.js`                   | `javascript:S6861` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-utils-some.js`                   |
| `src/locale/en-il.js`                     | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-en-il.js`                     |
| `src/locale/en-in.js`                     | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-en-in.js`                     |
| `src/locale/en-nz.js`                     | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-en-nz.js`                     |
| `src/locale/en-sg.js`                     | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-en-sg.js`                     |
| `src/locale/sv.js`                        | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-sv.js`                        |
| `src/locale/tet.js`                       | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-tet.js`                       |
| `src/locale/x-pseudo.js`                  | `javascript:S7767` | 1      | behaviour-sensitive | yes            | 0          | OK   | `ready/javascript-s7767-src-locale-x-pseudo.js`                  |
| `src/lib/create/from-anything.js`         | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-from-anything.js`         |
| `src/lib/create/from-object.js`           | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-from-object.js`           |
| `src/lib/create/from-string-and-array.js` | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-from-string-and-array.js` |
| `src/lib/duration/as.js`                  | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-duration-as.js`                  |
| `src/lib/units/era.js`                    | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-units-era.js`                    |
| `src/lib/units/offset.js`                 | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-units-offset.js`                 |
| `src/lib/units/timestamp.js`              | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-units-timestamp.js`              |
| `src/lib/units/year.js`                   | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-units-year.js`                   |
| `src/locale/ja.js`                        | `javascript:S7773` | 1      | mechanical          | yes            | 0          | OK   | `ready/javascript-s7773-src-locale-ja.js`                        |

</details>

### Example: `javascript:S7773` in `src/lib/create/from-string.js` (6 issues)

Before the fix, Sonar reported "Prefer `Number.parseInt` over `parseInt`" six times. The Scout's
facts step marked it **safe**: `parseInt` and `Number.parseInt` are the same function. After
the fix, the rescan showed 0 of the 6 left and 0 new issues, gate OK.

```diff
--- a/src/lib/create/from-string.js
+++ b/src/lib/create/from-string.js
@@ -126,20 +126,20 @@ function extractFromRFC2822Strings(
         defaultLocaleMonthsShort.indexOf(monthStr),
-        parseInt(dayStr, 10),
-        parseInt(hourStr, 10),
-        parseInt(minuteStr, 10),
+        Number.parseInt(dayStr, 10),
+        Number.parseInt(hourStr, 10),
+        Number.parseInt(minuteStr, 10),
     ];
@@
 function untruncateYear(yearStr) {
-    var year = parseInt(yearStr, 10);
+    var year = Number.parseInt(yearStr, 10);
```

### Example: `javascript:S6861` in `src/lib/units/day-of-week.js` (3 issues)

"Mutable variables should not be exported." The facts step checked every declared name for
reassignment. Tirion made only the three arrays that are never reassigned `const`, and kept `var`
for the regex variables that locales reassign:

```diff
--- a/src/lib/units/day-of-week.js
+++ b/src/lib/units/day-of-week.js
-var defaultLocaleWeekdays =
+const defaultLocaleWeekdays =
         'Sunday_Monday_Tuesday_Wednesday_Thursday_Friday_Saturday'.split('_'),
     defaultLocaleWeekdaysShort = 'Sun_Mon_Tue_Wed_Thu_Fri_Sat'.split('_'),
-    defaultLocaleWeekdaysMin = 'Su_Mo_Tu_We_Th_Fr_Sa'.split('_'),
-    defaultWeekdaysRegex = matchWord,
+    defaultLocaleWeekdaysMin = 'Su_Mo_Tu_We_Th_Fr_Sa'.split('_');
+
+var defaultWeekdaysRegex = matchWord,
     defaultWeekdaysShortRegex = matchWord,
     defaultWeekdaysMinRegex = matchWord;
```

### Refused by the gate (8, none shipped)

The morning report groups them by what caught them: 3 by the test suite, 3 where Tirion made no change,
and 2 by the Gatekeeper agent after every automatic check had passed. The two that show SonarQube and
the Gatekeeper at work:

- **`javascript:S6861` in `src/lib/parse/regex.js`**: Tirion changed the multi-line `var` declaration
  to `const`, but the code assigns to `regexes` later (line 50). The tests failed, the fix scan found a
  **new** `javascript:S3500` ("Correct this attempt to modify `regexes`") and the gate was ERROR.
  The Scout's facts step read only the first line of that 23-line declaration and missed `regexes`;
  that bug is fixed in prompt 16.
- **`javascript:S7773` in `src/lib/duration/valid.js`**: tests passed, the Sonar issue was gone, the gate
  was OK, and the Gatekeeper still refused, saying `Number.isNaN(+m[key])` changes coercion. Operator
  review after the shift: that was a false alarm. `isNaN(v)` and `Number.isNaN(+v)` both apply ToNumber,
  so they agree on every input. The fix was correct and was held back for a human.
- **`javascript:S6861` in `src/lib/units/millisecond.js`**: every automatic check passed and the
  Gatekeeper refused because the diff did not match the brief. Operator review: the brief was wrong. It
  asked for `const` on `token` too, but `token` is reassigned in the loops. Tirion correctly changed only
  the exported `getSetMillisecond`. Both Gatekeeper-only vetoes were over-cautious; the review is in
  `runs/2026-12-22-2114/operator-review.json`.

## 2. This repo (`nightshift-crew`): from 18 open issues to 0

First analysis: **18 open issues** (1 BLOCKER, 14 MAJOR, 3 MINOR), gate OK. The fixes were made on
the local branch `sonar-manual` and held back from master until the overnight shift ended, so a
restart could not load untested code. `sonar-manual` was merged into master on 2026-12-23.

Later work on master (report polish, judge honesty, crash safety: prompts 10–16f) brought in 5 new
issues (S1534, S8786 ×2, S2310, S4036). Tirion fixed all of them in prompts 12e, 12f, 14b and 16f.

Final scan of master (project `nightshift-crew`, 2026-12-23): **0 open issues, 0 new issues,
gate OK**. Coverage is 90.4% on new code and 83.9% overall. Duplication is 0.7%. `npm test` passes in full.

| Rule                       | Where                                              | Count                | Fixed by                              | Evidence                             |
| -------------------------- | -------------------------------------------------- | -------------------- | ------------------------------------- | ------------------------------------ |
| `javascript:S2189` BLOCKER | `src/shift.mjs:207`                                | 1                    | Tirion, prompt 07                     | gone in rescan                       |
| `javascript:S5850`         | `scout-sweep.mjs` ×2, `sonar.mjs`, `fix-issue.mjs` | 4                    | Tirion, prompts 07/07b                | gone in rescan                       |
| `javascript:S8786`         | `src/workflows/fix-issue.mjs:28`                   | 1                    | **the crew, unattended** (self-shift) | its own gate: target gone, 0 new, OK |
| `javascript:S8786`         | gatekeeper, scout, ledger, sonar ×2, tirion ×2     | 9                    | Tirion, prompt 09                     | gone in rescan                       |
| `javascript:S4036`         | `config.mjs`, `command.mjs`, `tirion.mjs`          | 3                    | Tirion, prompt 09                     | gone in rescan                       |
| `javascript:S2310`         | `src/text.mjs` ×2                                  | 2 (added by 09)      | Tirion, prompt 09b                    | gone in rescan                       |
| `javascript:S1534`         | `src/report.mjs` (duplicate key)                   | 1 (added by 12)      | Tirion, prompt 12e                    | gone in rescan                       |
| `javascript:S8786`         | `src/report.mjs` ×2                                | 2 (added by 12/14)   | Tirion, prompts 12e/14b               | gone in rescan                       |
| `javascript:S2310`         | `src/report.mjs`                                   | 1 (added by 12e)     | Tirion, prompt 12f                    | gone in rescan                       |
| `javascript:S4036`         | `scripts/redact-paths.mjs` (`cmd` via PATH)        | 1 (added by 16d/16e) | Tirion, prompt 16f                    | gone in rescan                       |

### The crew on its own code

The self-shift (`runs-self/2026-12-22-2124`) queued 6 of its own `S8786` items:

- 1 is ready: `stripHtml` was rewritten as a linear scan. Its gate showed the target gone, 0 new
  issues and the gate OK.
- 4 were **rejected by its own gate**, because Tirion's rewritten regex was still super-linear (target
  not gone).
- 1 failed safe: a SonarQube API 400 came back one second after an analysis finished.

The 4 BLOCKER and regex-precedence items were **skipped** by the Scout, because changing them is not
safe unattended. Those went to Tirion with an explicit method instead.

### `javascript:S2189` (BLOCKER): "'stopRequested' is not modified in this loop"

A signal handler sets the flag, which SonarQube cannot see. The stop state now lives in an
object, so the intent is explicit and SIGINT/SIGTERM behave exactly as before:

```diff
--- a/src/shift.mjs
+++ b/src/shift.mjs
-  let stopRequested = false;
+  const stop = { requested: false };
   const requestStop = () => {
-    stopRequested = true;
+    stop.requested = true;
   };
-  while (!stopRequested && now() < new Date(state.endsAt)) {
+  while (!stop.requested && now() < new Date(state.endsAt)) {
```

### `javascript:S5850`: the regexes that decide what a fix may touch

Tirion first wrote tests that pin the old behaviour on 20+ paths per regex, then added grouping.
**Operator review caught a behaviour change** the tests missed: grouping moved the `$` anchor in
`isForbiddenPath` so it applied only to `*.config.*`. With that change, `package.json.bak` and
`src/.env.example` would have become forbidden. Prompt 07b restored the anchor and pinned those near
misses:

```diff
-  const forbidden =
-    /(^|\/)(test|tests|spec|fixture|fixtures)|(^|\/)(package(-lock)?\.json|\.env|[^/]+\.config\.[^/]+)$/i;
+export function isForbiddenPath(file) {
+  return /(?:(^|\/)(?:test|tests|spec|fixture|fixtures)|(^|\/)(?:package(?:-lock)?\.json|\.env|[^/]+\.config\.[^/]+)$)/i.test(
+    file
+  );
+}
```

### `javascript:S8786`: super-linear regexes replaced with linear scans

```diff
--- a/src/ledger.mjs
+++ b/src/ledger.mjs
-  const slug = source
-    .replace(/[^a-z0-9]+/g, "-")
-    .replace(/^-+|-+$/g, "")
-    .slice(0, 80);
+  const slug = trimChar(source.replace(/[^a-z0-9]+/g, "-"), "-").slice(0, 80);
```

`trimChar`, `extractJson`, `effortInMinutes`, `toolFileFromLine` and `toolCallsFromSummary`
live in `src/text.mjs`. Each is pinned by tests written against the old regex first. The first
version reassigned loop counters, which caused 2 new `S2310` issues. The rescan caught them, and
prompt 09b removed them before commit.

## Reproduce

```sh
npm run sonar                                   # coverage + scan of this repo
node --env-file=.env src/cli.mjs status         # ledger counts for the current shift
git -C workspace/target diff main...ready/<slug> # review one ready fix
```
