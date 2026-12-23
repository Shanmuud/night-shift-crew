Morning report honesty fix (`src/report.mjs`, tests in `test/report.test.mjs`). Keep it general and data-driven;
never hard-code slugs or file names in `src/`.

1. Optional operator-review file `<shiftDir>/operator-review.json`, keyed by slug:
   `{ "<slug>": { "verdict": "over-cautious", "note": "..." } }`. Read it exactly the way `combined-check.json` is read
   (missing, unparsable or wrong-shaped file -> no reviews; ignore entries without a string `verdict` and `note`).
2. `bestCatches`: (a) list hard-evidence catches first: a refused item with a new Sonar issue, gate ERROR, or failed
   tests; Gatekeeper-only vetoes (every automatic check passed) come after; (b) leave out any item whose operator
   verdict is `over-cautious`. Keep the existing limit of two. If a hard catch exists, the card is never empty.
3. Render reviews in Markdown and HTML (escape the note in HTML):
   - on each refused item that has a review, append "Operator review after the shift: over-cautious veto — <note>"
     (for another verdict word, use that word: "Operator review after the shift: <verdict> — <note>");
   - one plain line under the refusal summary, built from the data: when N Gatekeeper-only vetoes (the same
     reasons-derived rejection kind the refusal card already uses) all have verdict `over-cautious`, write
     "Checked after the shift: both Gatekeeper-only vetoes were over-cautious; the changes were behaviour-identical.
     Cost: 2 good fixes held back for a human." ("both" only when N is 2; "all N" when N > 2; for N = 1 "the
     Gatekeeper-only veto was over-cautious; the change was behaviour-identical. Cost: 1 good fix held back for a
     human."). When only some are reviewed, say "M of N Gatekeeper-only vetoes were over-cautious after review."
     No reviews -> no line.
4. Do NOT change the Reporter facts or the Reporter's note logic: the note must come out the same as before for the
   same run. Do not touch ledger data, Gatekeeper quotes or other run evidence.
5. Tests: an over-cautious item is left out of the best catches and the hard catch comes first; with no review the
   veto still appears after the hard catch; the review line renders in MD and HTML (escaped); the summary line for
   N = 2 all reviewed, N = 1, and partial review; missing / malformed file -> nothing.
House rules: small functions, lines under 120 characters, no regex with nested or adjacent unbounded quantifiers,
never assign a for-loop counter in its body, Prettier on changed files. Run only `node --test test/report.test.mjs`.
