File: src/lib/locale/base-config.js; Rule: javascript:S6861

src/lib/locale/base-config.js — javascript:S6861: Mutable variables should not be exported; intent: exported bindings must not be mutable.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

Fix:
- Replace `export var baseConfig = { ... }` with `export const baseConfig = { ... }` in `src/lib/locale/base-config.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.