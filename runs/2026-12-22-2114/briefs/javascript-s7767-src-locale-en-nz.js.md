File: src/locale/en-nz.js; Rule: javascript:S7767

src/locale/en-nz.js — Rule javascript:S7767: Bitwise operators should not be used to truncate numbers

Issue: line 53 — `~~((number % 100) / 10) === 1`
Message: Use `Math.trunc` instead of `~~`.
Rule intent: avoid bitwise-based numeric truncation; use an explicit truncation method for clarity and to prevent bitwise coercion side effects.

Constraints:
- Change only the issue required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or any other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the specified file.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.