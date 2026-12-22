Review finding on `scripts/redact-paths.mjs` (prompt 08). A dry run over runs/ and runs-self/ leaves
18 home-folder mentions unredacted, all double-JSON-escaped, for example
`prompt \"@C:\\\\Users\\\\Name\\\\.t3\\\\...` (four backslashes between parts: a JSON string inside a
JSON string). Also, the lookahead after the home folder only accepts a separator or end of text, so
`"cwd":"C:\\Users\\Name"` (home followed by a quote) is missed.

Fix `redactText` so that:
- Between path parts it accepts ONE OR MORE backslashes, or one or more forward slashes, and keeps the
  separator that followed the home folder unchanged (`C:\\\\Users\\\\Name\\\\.t3` -> `~\\\\.t3`).
- After the home folder name it requires that the next character is not a letter, digit, `_` or `-`
  (so `C:\Users\Name2` is not touched) instead of requiring a separator. End of text also counts.
- Drive letter stays case-insensitive; Git Bash `/c/Users/Name` keeps working.
Add tests in `test/redact-paths.test.mjs` for: four backslashes, home followed by a quote, home at end
of text, and `Name2` left unchanged. Keep `redactText(text, home)` pure. Run Prettier on the changed
files. You may run `node --test test/redact-paths.test.mjs`. Touch only `scripts/redact-paths.mjs`
and `test/redact-paths.test.mjs`. Do not run the script with `--write`.
