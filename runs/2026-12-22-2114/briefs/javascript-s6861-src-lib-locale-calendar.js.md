File: src/lib/locale/calendar.js; Rule: javascript:S6861

src/lib/locale/calendar.js — javascript:S6861: Mutable variables should not be exported; intent: avoid exporting `var` bindings because they are mutable and can be reassigned from within the module.

- Issue line 1: `export var defaultCalendar = { ... }` exports a mutable `var` binding. Change to `export const defaultCalendar = { ... }` to keep the exported value immutable while preserving behavior.

Constraints:
- Change only the issue required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit the file.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.