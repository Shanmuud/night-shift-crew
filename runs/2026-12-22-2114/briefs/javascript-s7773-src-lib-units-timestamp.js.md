File: src/lib/units/timestamp.js; Rule: javascript:S7773

src/lib/units/timestamp.js — javascript:S7773: prefer `Number.parseFloat` over global `parseFloat` to satisfy the rule intent without changing behavior.

Issue:
- line 16: `parseFloat` is the global numeric parser; use `Number.parseFloat` instead per `javascript:S7773` intent.

Constraints to follow:
- Change only the issue required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew's Gatekeeper runs the tests after you.
- Only edit `src/lib/units/timestamp.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.