File: src/lib/create/from-string.js; Rule: javascript:S7773

src/lib/create/from-string.js — javascript:S7773 — prefer `Number.parseInt` over global `parseInt` in RFC 2822 parsing helpers and offset calculation.

- Issue at line 129: `Prefer Number.parseInt over parseInt.` Rule intent: use the `Number` static method instead of the global equivalent.
- Issue at line 130: `Prefer Number.parseInt over parseInt.` Rule intent: use the `Number` static method instead of the global equivalent.
- Issue at line 131: `Prefer Number.parseInt over parseInt.` Rule intent: use the `Number` static method instead of the global equivalent.
- Issue at line 135: `Prefer Number.parseInt over parseInt.` Rule intent: use the `Number` static method instead of the global equivalent.
- Issue at line 142: `Prefer Number.parseInt over parseInt.` Rule intent: use the `Number` static method instead of the global equivalent.
- Issue at line 185: `Prefer Number.parseInt over parseInt.` Rule intent: use the `Number` static method instead of the global equivalent.

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit `src/lib/create/from-string.js`.


Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.