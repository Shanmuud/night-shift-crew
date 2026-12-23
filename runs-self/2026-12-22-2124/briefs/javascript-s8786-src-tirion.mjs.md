File: src/tirion.mjs; Rule: javascript:S8786

src/tirion.mjs — Rule javascript:S8786: Regular expressions should not cause non-linear backtracking

Constraints:
- Change only the issues required.
- Keep behaviour identical.
- Do not touch tests, docs, package files, or other files.
- Do not add dependencies.
- Do not reformat unrelated code.
- Stop if the fix would change behaviour.
- Do not run the test suite or any build.
- The crew’s Gatekeeper runs the tests after you.
- Only edit the file.

Issues to fix:
- line 31: `^tool:\s*[^,]+,\s*(.+?)\s*$` — simplify this regular expression to reduce runtime; intent is to extract the files field from `tool:` lines in output without super-linear backtracking.
- line 170: `/([\d,]+)\s+tool calls?/i` — simplify this regular expression to reduce runtime; intent is to extract the tool-call count from the Tirion summary without super-linear backtracking.

Implementation brief:
- Edit only `src/tirion.mjs`.
- Preserve parsing results exactly for all currently accepted inputs.
- Replace the problematic regexes with equivalent, linear-time forms if possible.
- If an equivalent change would alter behaviour, stop and do not proceed.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.