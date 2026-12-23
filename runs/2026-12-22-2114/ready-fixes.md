# Ready fixes

Review ready branches:
- `git -C workspace/target branch --list "ready/*"`
- `git -C workspace/target diff --stat main...ready/<slug>`

## src/lib/create/from-string.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-from-string.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-from-string.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-from-string.js.patch
- Gatekeeper note: The change is limited to the six requested parseInt replacements in src/lib/create/from-string.js and preserves behavior. No unrelated files or logic were touched.

## src/lib/units/day-of-week.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-day-of-week.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-day-of-week.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-day-of-week.js.patch
- Gatekeeper note: The change is narrowly scoped to the three exported weekday arrays and preserves runtime values and export names. No other behavior-sensitive code was altered.

## src/lib/format/format.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-format-format.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-format-format.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-format-format.js.patch
- Gatekeeper note: The change is minimal and only makes the exported formatting token binding immutable while preserving the existing export shape and runtime behavior. No other files were touched.

## src/lib/locale/ordinal.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-locale-ordinal.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-locale-ordinal.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-locale-ordinal.js.patch
- Gatekeeper note: Minimal, behavior-preserving change: the exported locale ordinal string is now a const while keeping the same value and exports. Only the reported file was touched, and the change matches the rule without affecting runtime behavior.

## src/lib/create/date-from-array.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-date-from-array.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-date-from-array.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-date-from-array.js.patch
- Gatekeeper note: The diff is minimal and limited to the two requested `isFinite` replacements in the specified file. Behaviour should remain identical for these checks, and no other files were touched.

## src/lib/create/valid.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-valid.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-valid.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-valid.js.patch
- Gatekeeper note: The change is limited to the requested Number static member substitutions in src/lib/create/valid.js. Behavior should remain identical for all visible inputs, and no other files were touched.

## src/lib/duration/get.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-duration-get.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-duration-get.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-duration-get.js.patch
- Gatekeeper note: The change is limited to the two requested NaN replacements in src/lib/duration/get.js and preserves behavior. No other files were touched, and the provided test run already passed.

## src/lib/moment/constructor.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-moment-constructor.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-moment-constructor.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-moment-constructor.js.patch
- Gatekeeper note: The change is limited to the reported NaN replacements in src/lib/moment/constructor.js and preserves behavior. No other files were touched, and the existing test results are green.

## src/lib/moment/diff.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-moment-diff.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-moment-diff.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-moment-diff.js.patch
- Gatekeeper note: The patch is limited to the two requested NaN replacements in src/lib/moment/diff.js and preserves behavior. No other files were touched, and the supplied test run passed.

## src/locale/lb.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-locale-lb.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-locale-lb.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-locale-lb.js.patch
- Gatekeeper note: Minimal behavior-preserving change only in src/locale/lb.js, matching the brief by swapping to Number.parseInt and Number.isNaN. No other files or unrelated code were touched.

## src/lib/locale/base-config.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-locale-base-config.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-locale-base-config.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-locale-base-config.js.patch
- Gatekeeper note: Minimal one-line change only in the requested file, switching the exported binding from var to const with identical runtime behavior. No unrelated files or formatting were touched.

## src/lib/locale/calendar.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-locale-calendar.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-locale-calendar.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-locale-calendar.js.patch
- Gatekeeper note: Minimal one-line change only: the exported binding was made const as requested. Behavior remains identical and no other files were touched.

## src/lib/locale/formats.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-locale-formats.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-locale-formats.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-locale-formats.js.patch
- Gatekeeper note: Minimal single-file change replaces exported var with const and keeps the object value unchanged. Tests passed and no other files were touched.

## src/lib/locale/invalid.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-locale-invalid.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-locale-invalid.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-locale-invalid.js.patch
- Gatekeeper note: Minimal fix only: the exported binding was changed from var to const in the requested file. Behavior is unchanged and no other files were touched.

## src/lib/locale/relative.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-locale-relative.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-locale-relative.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-locale-relative.js.patch
- Gatekeeper note: The change is minimal and exactly addresses the exported mutable binding by switching `var` to `const` in the only touched file. Behaviour and export shape remain unchanged.

## src/lib/moment/min-max.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-moment-min-max.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-moment-min-max.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-moment-min-max.js.patch
- Gatekeeper note: Single-file change is minimal and directly addresses the exported mutable binding by switching var to const. Behaviour should remain identical because the binding is never reassigned, and tests already passed.

## src/lib/units/constants.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-constants.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-constants.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-constants.js.patch
- Gatekeeper note: Minimal one-line change only: exported YEAR binding is now const, with no behavior impact. No other files were touched and the provided test run passed.

## src/lib/units/day-of-month.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-day-of-month.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-day-of-month.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-day-of-month.js.patch
- Gatekeeper note: Single-line export binding change matches the brief and keeps behaviour identical. No other files were touched.

## src/lib/units/hour.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-hour.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-hour.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-hour.js.patch
- Gatekeeper note: The change is minimal and confined to the requested export, switching `var` to `const` without altering runtime behavior. No other files or unrelated code were touched.

## src/lib/units/minute.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-minute.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-minute.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-minute.js.patch
- Gatekeeper note: Minimal safe change: exported mutable var was tightened to const in the requested file only. Tests passed and no behavior-sensitive paths were altered.

## src/lib/units/second.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-second.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-second.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-second.js.patch
- Gatekeeper note: Minimal change only in src/lib/units/second.js: mutable exported var replaced with const, with no behavior impact. No other files were touched and tests already passed.

## src/lib/units/week.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-week.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-week.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-week.js.patch
- Gatekeeper note: Minimal one-line change only in src/lib/units/week.js replaces the exported var with const and preserves behaviour. No other files or unrelated code were touched.

## src/lib/units/year.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-units-year.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-units-year.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-units-year.js.patch
- Gatekeeper note: Minimal one-line change only in src/lib/units/year.js, switching the exported binding from var to const as requested. Behavior should remain identical and the test run passed.

## src/lib/utils/index-of.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-utils-index-of.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-utils-index-of.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-utils-index-of.js.patch
- Gatekeeper note: The change is minimal and stays within the single allowed file. It replaces the mutable export binding with a const while preserving the existing fallback behavior and runtime branch selection.

## src/lib/utils/keys.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-utils-keys.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-utils-keys.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-utils-keys.js.patch
- Gatekeeper note: The change is limited to replacing the exported mutable binding with an immutable one while preserving the existing feature-detection and fallback logic. Behaviour should remain identical for all visible inputs, and no other files were touched.

## src/lib/utils/some.js
- Rule: Mutable variables should not be exported (javascript:S6861)
- Branch: ready/javascript-s6861-src-lib-utils-some.js
- Diff: `git -C workspace/target diff main...ready/javascript-s6861-src-lib-utils-some.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s6861-src-lib-utils-some.js.patch
- Gatekeeper note: The change is minimal and keeps the fallback behavior identical while removing the exported mutable binding. No other files were touched, and the provided test run passed.

## src/locale/en-il.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-en-il.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-il.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-il.js.patch
- Gatekeeper note: Minimal single-file change matches the brief: `~~` was replaced with `Math.trunc` in the ordinal branch only. Behavior should remain identical for the existing truncation use, and no other files were touched.

## src/locale/en-in.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-en-in.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-in.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-in.js.patch
- Gatekeeper note: The change is minimal and limited to the requested truncation replacement in src/locale/en-in.js. Behaviour should remain identical for the ordinal logic, and no other files were touched.

## src/locale/en-nz.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-en-nz.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-nz.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-nz.js.patch
- Gatekeeper note: Minimal one-line replacement in the specified locale file only. Behaviour is preserved for the visible input path, and no unrelated files or formatting were changed.

## src/locale/en-sg.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-en-sg.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-en-sg.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-en-sg.js.patch
- Gatekeeper note: The change is minimal and confined to the requested file. Replacing `~~((number % 100) / 10)` with `Math.trunc((number % 100) / 10)` preserves the visible ordinal behavior for the same inputs.

## src/locale/sv.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-sv.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-sv.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-sv.js.patch
- Gatekeeper note: Minimal single-file change only; `~~` was replaced with `Math.trunc` in the Swedish locale ordinal logic as requested. Behaviour should remain identical for all visible inputs, and no other files or formatting were touched.

## src/locale/tet.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-tet.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-tet.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-tet.js.patch
- Gatekeeper note: The change is limited to src/locale/tet.js and replaces `~~` with `Math.trunc` in the same ordinal check. Behavior should remain identical for this expression, and no other files or paths were touched.

## src/locale/x-pseudo.js
- Rule: Bitwise operators should not be used to truncate numbers (javascript:S7767)
- Branch: ready/javascript-s7767-src-locale-x-pseudo.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7767-src-locale-x-pseudo.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7767-src-locale-x-pseudo.js.patch
- Gatekeeper note: Minimal single-line change in the requested file only, replacing bitwise truncation with Math.trunc as specified. The diff preserves behavior for the visible input path and tests passed.

## src/lib/create/from-anything.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-from-anything.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-from-anything.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-from-anything.js.patch
- Gatekeeper note: Single-file, single-line change matches the brief exactly and preserves behavior. No unrelated files were touched, and the provided test run is green.

## src/lib/create/from-object.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-from-object.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-from-object.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-from-object.js.patch
- Gatekeeper note: Minimal one-line change only in src/lib/create/from-object.js, replacing global parseInt with Number.parseInt as requested. Behaviour should remain identical and the diff guard confirms no other files were touched.

## src/lib/create/from-string-and-array.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-create-from-string-and-array.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-create-from-string-and-array.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-create-from-string-and-array.js.patch
- Gatekeeper note: The change is minimal and isolated to the requested file, replacing `NaN` with `Number.NaN` without affecting behavior. No other files were touched, and the diff matches the brief.

## src/lib/duration/as.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-duration-as.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-duration-as.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-duration-as.js.patch
- Gatekeeper note: Single-line change matches the brief: `NaN` was replaced with `Number.NaN` in the invalid-duration guard only. No other files or behavior paths were touched.

## src/lib/units/era.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-units-era.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-units-era.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-units-era.js.patch
- Gatekeeper note: Single-line change in src/lib/units/era.js replaces global parseInt with Number.parseInt and preserves behavior. No other files were touched, and the supplied tests passed.

## src/lib/units/offset.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-units-offset.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-units-offset.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-units-offset.js.patch
- Gatekeeper note: Single-line change only in src/lib/units/offset.js, replacing the global NaN with Number.NaN as requested. Behaviour is identical and no other files were touched.

## src/lib/units/timestamp.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-units-timestamp.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-units-timestamp.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-units-timestamp.js.patch
- Gatekeeper note: Minimal rule-only change in the requested file: global parseFloat was replaced with Number.parseFloat without altering logic. No other files were touched, and the provided tests already passed.

## src/lib/units/year.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-lib-units-year.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-lib-units-year.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-lib-units-year.js.patch
- Gatekeeper note: The change is minimal and limited to the requested replacement in src/lib/units/year.js. Behaviour should remain identical because Number.parseInt is the same function as parseInt for this usage.

## src/locale/ja.js
- Rule: Number static methods and properties should be preferred over global equivalents (javascript:S7773)
- Branch: ready/javascript-s7773-src-locale-ja.js
- Diff: `git -C workspace/target diff main...ready/javascript-s7773-src-locale-ja.js`
- Patch: runs/2026-12-22-2114/ready/javascript-s7773-src-locale-ja.js.patch
- Gatekeeper note: The change is minimal and limited to the requested global-to-Number.parseInt substitution in src/locale/ja.js. Behaviour should remain identical because the radix and fallback expression are unchanged.
