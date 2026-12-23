Verified findings from an external review of the morning report (`src/report.mjs`, tests). Fix all.

1. **Recovered transient errors are invisible.** The real log has one
   `{"event":"item.error","message":"Issue javascript-s7773-src-lib-duration-create.js failed at step 7/8
   sonar_check: fetch failed", ...}`; the shift retried the item (it later ended rejected by the tests).
   The report says "0 failed", which is true for final statuses, but the recovered error must be shown.
   For every `item.error` whose item did not end `failed`, add to "Failures and restarts" (markdown and
   HTML) one line: `- Recovered: <slug> hit a transient error at <step> ("fetch failed"); the shift
   retried it (final status: rejected).` Put the count in the headline as `1 transient error recovered`
   when it is not 0, and give it to the Reporter facts. Take the step name from the message text after
   the `failed at step N/M ` part (old logs print the index one too high; use the name, not the number).
2. **Blank lines.** `markdownReport` ends with `.filter(Boolean)`, which removes every blank line, so
   headings and lists run together in plain-text viewers. Keep a single blank line before every `##`
   heading and between paragraphs, and never two in a row.
3. **The review-all command fails on Windows.** `... | xargs -I{} git ...` needs a POSIX shell. Replace it
   with two portable commands: `git -C <target> branch --list "ready/*"` to list them, and
   `git -C <target> diff --stat <base>...ready/<slug>` as the per-branch example. Same in HTML and in
   `ready-fixes.md`.
4. **Patch paths may be redacted.** The operator will replace the home folder with `~` in run files
   before publishing, which turns `item.patch` into a path like `~\.t3\...\ready\x.patch` that cannot be
   read. `patchPreview` (and the patch path shown in the report and `ready-fixes.md`) must fall back to
   `<shiftDir>/ready/<slug>.patch` when `item.patch` does not exist; it is the same file. Test it with a
   ledger whose `patch` starts with `~`.
5. Confirm in a test that every ready item appears exactly once in "Needs you": the behaviour-sensitive
   ones by file, the rest counted in the per-rule lines, so sensitive + per-rule counts = ready count.

House rules: small functions, no line over 120 characters, never assign a `for` loop counter in its
body, no regex with nested or adjacent unbounded quantifiers (Sonar S8786), Prettier on changed files.
You may run `node --test test/report.test.mjs test/phase4.test.mjs`. Do not run the full suite.
