File: src/lib/units/week.js; Rule: javascript:S6861

src/lib/units/week.js — rule javascript:S6861 (Mutable variables should not be exported)

Issue:
- line 39: `export var defaultLocaleWeek = { ... }` exports a mutable `var` binding. Rule intent: exported bindings should be immutable to prevent reassignment and preserve module API stability.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/week.js`.

Fix:
- Replace `export var defaultLocaleWeek = { ... }` with `export const defaultLocaleWeek = { ... }`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.