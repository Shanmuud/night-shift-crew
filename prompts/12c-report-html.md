HTML-only fixes for `htmlReport` in `src/report.mjs` (the markdown is final; do not change it):
1. The page is 13,400 px tall at 728 px because the 13 behaviour-sensitive rows are open WITH their
   full patch previews. Keep each behaviour-sensitive row visible but compact: file, rule name, badge,
   the diff command and the Gatekeeper's note as visible lines; put the patch preview in its own nested
   `<details>` (closed). Mechanical per-rule groups stay closed. Target: under 3,200 px at 728 px for
   the real run, with all patch previews closed.
2. List lines rendered from markdown-style strings show a literal "- " (the Restarts card reads
   "- Deliberate pull-the-plug test ..."). Strip a leading "- " when rendering a line as HTML text.
3. Patch previews start with git mail headers (`From <sha> Mon Sep 17 ...`, `From: name <email>`,
   `Date:`, `Subject:`). Start the preview at the first `diff --git` line and show at most 40 lines.
   Apply the same to `ready-fixes.md` if it embeds previews.
4. Add a link to `ready-fixes.md` at the end of the "Needs you" card in the HTML if it is missing.
Add HTML assertions to `test/report.test.mjs`: patch previews are inside a closed nested `<details>`,
no `From: ` mail header appears, no text node starts with "- ". Prettier on changed files. You may run
`node --test test/report.test.mjs`.
