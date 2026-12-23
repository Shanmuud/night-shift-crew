File: src/lib/duration/valid.js; Rule: javascript:S7773

src/lib/duration/valid.js — javascript:S7773: prefer Number static methods/properties over global equivalents

Issue line and message:
- line 28: Prefer `Number.isNaN` over `isNaN`. Rule intent: use the safer, explicit `Number` static method instead of the global coercing function.
- line 40: Prefer `Number.parseFloat` over `parseFloat`. Rule intent: use the `Number` namespace for parsing to avoid relying on the global.
- line 54: Prefer `Number.NaN` over `NaN`. Rule intent: use the `Number` namespace constant instead of the global value.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/duration/valid.js`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.