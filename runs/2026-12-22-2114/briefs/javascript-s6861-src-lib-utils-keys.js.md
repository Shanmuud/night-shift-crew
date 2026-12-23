File: src/lib/utils/keys.js; Rule: javascript:S6861

src/lib/utils/keys.js — javascript:S6861: Mutable variables should not be exported

- Issue: line 3, “Exporting mutable `var` binding, use `const` instead.”
- Rule intent: avoid exporting bindings that can be reassigned; prefer immutable exports.

Implementation constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/utils/keys.js`.

Planned fix:
- Replace the exported top-level `var keys;` with an immutable declaration that preserves the current runtime behavior.
- Keep the existing `Object.keys` feature-detection logic and fallback function unchanged apart from the binding declaration.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.