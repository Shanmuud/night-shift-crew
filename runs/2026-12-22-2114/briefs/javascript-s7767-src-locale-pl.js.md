File: src/locale/pl.js; Rule: javascript:S7767

src/locale/pl.js — javascript:S7767 — Bitwise operators should not be used to truncate numbers

Issue to fix:
- line 30: Use `Math.trunc` instead of `~~` — replace the bitwise truncation in `plural(n)` with `Math.trunc(n / 10)` so the rule is satisfied while keeping behavior identical.

Constraints:
- Change only the issue required.
- Keep behavior identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behavior.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/locale/pl.js`.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.