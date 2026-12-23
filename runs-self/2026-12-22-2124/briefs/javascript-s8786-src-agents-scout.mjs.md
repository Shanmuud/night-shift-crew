File: src/agents/scout.mjs; Rule: javascript:S8786

src/agents/scout.mjs — javascript:S8786: line 19 “Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.”; rule intent: avoid regexes with non-linear backtracking that can slow parsing or enable ReDoS.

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

Implementation brief:
- In `src/agents/scout.mjs`, adjust only the regex on line 19 flagged by both issues.
- Preserve current parsing behaviour for fenced JSON blocks and fallback bracketed payloads.
- Prefer a non-backtracking, linear-time equivalent by replacing the ambiguous `[\s\S]*?`/`[\s\S]*`-style matching with a safer structure that still captures the same intended content.
- Keep the existing `JSON.parse` flow and all surrounding logic unchanged.
- Ensure the fix addresses both duplicate S8786 findings on the same line with one local edit.

This is behaviour-sensitive: keep behaviour identical for every input you can see.
Do not run the test suite or any build; the crew's Gatekeeper runs the tests after you. Only edit the file.