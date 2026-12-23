An external review of our scorer and logs found places where they flatter us or say the wrong thing.
Each one is verified against the code. Fix all of them; the judge must never score higher than the
evidence supports.

`scripts/judge-check.mjs`:
1. `draftsOnly` passes when ANY `"draft":true` appears in the logs, even next to a non-draft PR. Parse
   `log.jsonl` entries: with GITHUB_ENABLED=1, every `pr.create` event must have `draft: true`; with
   GitHub disabled, there must be no `pr.create` event at all. Evidence: `GitHub off, 0 PRs` or
   `3 PRs, all drafts` or `1 non-draft PR`.
2. "Prompts and completed transcripts" counts a transcript as completed if the text contains the word
   "completed" anywhere. Require the Tirion summary line: a line matching
   `^tirion: (completed|incomplete) ` and a `# finished ... exit 0` footer. Pass when every transcript
   has both and at least 90% of them say `completed`. Evidence: `41 prompts; 41 transcripts (38
   completed, 3 incomplete, all exited 0)`. Do not hide incomplete ones.
3. Ready items and other ledger-based counts include ledgers from `runs/plug-*` (fake pull-the-plug
   runs). Exclude any ledger whose path has a `plug-` directory segment from the work-together,
   ready, baseline and Omega-history counts (the pull-the-plug check still reads its own evidence there).
4. `judge-check.json` and printed evidence contain absolute paths (home folder). Print every path
   relative to the repo root with forward slashes.
Add tests for each in `test/judge-check.test.mjs` (non-draft PR next to a draft; a transcript that only
mentions "completed" in prose; a plug ledger with a ready item; no absolute path in the JSON).

`src/tirion.mjs` lines ~196 and ~226: the log says `${result.filesTouched.length} lines`, but it is a
count of files. Write `1 file` / `3 files`. Update tests that assert the old text.

`src/agents/reporter.mjs` line ~13: the instructions are joined with `"\\n"` (a literal backslash-n)
instead of a newline. Use `"\n"`.

`src/shift.mjs`: the failure message says `failed at step 7/8 sonar_check` for the sixth step; the step
index printed is one too high. Print the real 1-based index of the failed node (sonar_check is 6/8).
Add or update a test.

House rules: small functions, no line over 120 characters, never assign a `for` loop counter inside its
body (use `while`), Prettier on changed files. You may run single test files; do not run the full suite.
