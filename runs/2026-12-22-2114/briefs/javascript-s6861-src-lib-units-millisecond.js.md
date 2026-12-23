File: src/lib/units/millisecond.js; Rule: javascript:S6861

src/lib/units/millisecond.js — javascript:S6861 Mutable variables should not be exported

Issue:
- line 51: Exporting mutable `var` binding, use `const` instead.

Rule intent:
- Export only immutable bindings so exported values cannot be reassigned through mutable declarations.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/units/millisecond.js`.

Implementation brief:
- Replace the exported mutable `var` declaration with a `const` declaration for `token` and `getSetMillisecond`.
- Keep the existing loop logic and exported binding name unchanged.
- Do not alter any other code or formatting outside the minimal declaration change.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.