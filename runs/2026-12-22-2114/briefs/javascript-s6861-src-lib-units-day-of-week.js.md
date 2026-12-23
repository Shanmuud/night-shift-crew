File: src/lib/units/day-of-week.js; Rule: javascript:S6861

src/lib/units/day-of-week.js — javascript:S6861 — Mutable variables should not be exported

Implementation brief:
- Change only the three required exported bindings in this file: `defaultLocaleWeekdays`, `defaultLocaleWeekdaysShort`, and `defaultLocaleWeekdaysMin`.
- Rule intent: exported bindings must not be mutable `var` declarations; use `const` so the exported values are not mutable.
- Keep behaviour identical; do not change any runtime logic, values, or export names.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build; the crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/day-of-week.js`.

Required edit:
- Replace the `var` declaration at line 96 with `const` for the three exported weekday arrays.
- Leave the non-exported regex bindings unchanged unless needed for syntax consistency, but do not change behaviour.

src/lib/units/day-of-week.js — javascript:S6861 — Mutable variables should not be exported

Implementation brief:
- Change only the required issue in this file: the exported weekday arrays at line 96.
- Issue lines/messages to address:
  - line 96: “Exporting mutable 'var' binding, use 'const' instead.”
  - line 96: “Exporting mutable 'var' binding, use 'const' instead.”
  - line 96: “Exporting mutable 'var' binding, use 'const' instead.”
- Rule intent: exported bindings must not be mutable `var` declarations; use `const` so the exported values are not mutable.
- Keep behaviour identical; do not change any runtime logic, values, or export names.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build; the crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/day-of-week.js`.

Required edit:
- Replace the `var` declaration at line 96 with `const` for:
  - `defaultLocaleWeekdays`
  - `defaultLocaleWeekdaysShort`
  - `defaultLocaleWeekdaysMin`
- Leave the remaining non-exported bindings unchanged.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.