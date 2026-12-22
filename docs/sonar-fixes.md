# Sonar fixes: before and after

Real SonarQube issues fixed on real code, with evidence for each. Diffs below are excerpts of the
full patches (`runs/<shift>/ready/*.patch`, `git diff master...sonar-manual`). Two codebases:

1. **The target**: Moment.js 2.30.1. The crew fixes these **unattended, overnight**. Every fix is
   written by Tirion and accepted only when the tests pass and a fresh SonarQube scan shows the issue
   gone, nothing new, and the quality gate OK.
2. **This repo** (SonarQube project `nightshift-crew`). The crew ran a shift on its own code, and
   Tirion fixed the issues the crew's Scout refused to touch unattended.

Snapshot taken 2026-12-22 22:40 IST, while the overnight shift (`runs/2026-12-22-2114`) was still
running. The morning report has the final numbers.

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

14 fixes ready, clearing 26 Sonar issues. All 14 have the target issue gone, 0 issues introduced and
the gate OK:

| File                            | Rule               | Issues | Scout | Gone in rescan | Introduced | Gate | Branch                                                 | Tirion session          |
| ------------------------------- | ------------------ | ------ | ----- | -------------- | ---------- | ---- | ------------------------------------------------------ | ----------------------- |
| `src/lib/create/from-string.js` | `javascript:S7773` | 6      | safe  | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-create-from-string.js` | `sess_4044c9b8e470e240` |
| `src/lib/units/day-of-week.js`  | `javascript:S6861` | 3      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-day-of-week.js`  | `sess_dcd9a576e9d97d97` |
| `src/lib/format/format.js`      | `javascript:S6861` | 2      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-format-format.js`      | `sess_4dd0d18db514c3e5` |
| `src/lib/locale/ordinal.js`     | `javascript:S6861` | 2      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-ordinal.js`     | `sess_b429a1658b1ab758` |
| `src/lib/duration/get.js`       | `javascript:S7773` | 2      | safe  | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-duration-get.js`       | `sess_c3566dcee0b90942` |
| `src/lib/moment/constructor.js` | `javascript:S7773` | 2      | safe  | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-moment-constructor.js` | `sess_e59bd68ab79b492b` |
| `src/lib/moment/diff.js`        | `javascript:S7773` | 2      | safe  | yes            | 0          | OK   | `ready/javascript-s7773-src-lib-moment-diff.js`        | `sess_f599407e50428c96` |
| `src/lib/locale/base-config.js` | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-base-config.js` | `sess_3596299d237fd58e` |
| `src/lib/locale/calendar.js`    | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-calendar.js`    | `sess_a8be01976de1cdf5` |
| `src/lib/locale/formats.js`     | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-formats.js`     | `sess_55c5367a343033f8` |
| `src/lib/locale/relative.js`    | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-locale-relative.js`    | `sess_108c25ebfc1e3106` |
| `src/lib/units/day-of-month.js` | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-day-of-month.js` | `sess_966eb2e3568082a3` |
| `src/lib/units/hour.js`         | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-hour.js`         | `sess_ef4918b48b5ca391` |
| `src/lib/units/minute.js`       | `javascript:S6861` | 1      | safe  | yes            | 0          | OK   | `ready/javascript-s6861-src-lib-units-minute.js`       | `sess_4c845bf70c47bc85` |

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

### Refused by the gate (not shipped)

- **`javascript:S6861` in `src/lib/parse/regex.js`**: Tirion changed `var regexes` to
  `const`, but the code assigns to `regexes` later. The tests failed, and the fix scan found a
  **new** `javascript:S3500` ("Correct this attempt to modify `regexes`") at line 50. Gate ERROR,
  Gatekeeper rejected.
- **`javascript:S7773` in `src/lib/moment/get-set.js`**: the test suite failed after the change.
  Gatekeeper rejected.

## 2. This repo (`nightshift-crew`): from 18 open issues to 0

First analysis: **18 open issues** (1 BLOCKER, 14 MAJOR, 3 MINOR), gate OK. All fixes are on the
local branch `sonar-manual`. It is held back from master until the overnight shift ends, so a
restart cannot load untested code.

Scan of `sonar-manual` with coverage (project `nightshift-crew-check`, 2026-12-22 22:35 IST):
**0 open issues, 0 security hotspots, gate OK** (new-code coverage 88.9%), `npm test` 53/53.

| Rule                       | Where                                              | Count           | Fixed by                              | Evidence                             |
| -------------------------- | -------------------------------------------------- | --------------- | ------------------------------------- | ------------------------------------ |
| `javascript:S2189` BLOCKER | `src/shift.mjs:207`                                | 1               | Tirion, prompt 07                     | gone in rescan                       |
| `javascript:S5850`         | `scout-sweep.mjs` ×2, `sonar.mjs`, `fix-issue.mjs` | 4               | Tirion, prompts 07/07b                | gone in rescan                       |
| `javascript:S8786`         | `src/workflows/fix-issue.mjs:28`                   | 1               | **the crew, unattended** (self-shift) | its own gate: target gone, 0 new, OK |
| `javascript:S8786`         | gatekeeper, scout, ledger, sonar ×2, tirion ×2     | 9               | Tirion, prompt 09                     | gone in rescan                       |
| `javascript:S4036`         | `config.mjs`, `command.mjs`, `tirion.mjs`          | 3               | Tirion, prompt 09                     | gone in rescan                       |
| `javascript:S2310`         | `src/text.mjs` ×2                                  | 2 (added by 09) | Tirion, prompt 09b                    | gone in rescan                       |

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
