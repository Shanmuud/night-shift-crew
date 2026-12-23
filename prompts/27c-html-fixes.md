Four small fixes to the new HTML report (`src/report-html.mjs` and its tests only; do not touch the Markdown
report or facts):
1. Plurals in "What went wrong" read "3 tests faileds" and "2 Gatekeeper vetos". Write natural English: "3 failed
   the tests", "3 where Tirion made no change", "2 Gatekeeper vetoes" (veto -> vetoes; 1 -> "1 failed the tests",
   "1 Gatekeeper veto"). Fix the helper so no label gets a naive "s" appended; test singular and plural.
2. "Needs you": each behaviour-sensitive row must be ONE line (checkbox, file, plain rule name, ⚠ badge). Move its
   git diff command, patch link and "Gatekeeper's note and patch" into a closed `<details>` inside that row
   (summary text "details"). Nothing in these rows is expanded by default.
3. Patch paths: render as a relative link `<a href="ready/<slug>.patch">ready/<slug>.patch</a>` (relative to the
   shift folder, so it works on GitHub Pages and through `runs/latest-report.html`'s base href); never show a
   filesystem path or a placeholder like "<runs>".
4. Timeline dots overlap into a bar: use radius 4.5, and when two dots are closer than ~2 radii horizontally,
   alternate them between two rows (e.g. y offset ±9) so each stays visible. Restart marker: a visible vertical
   amber line across the axis plus a label at least 12px, e.g. "plug pulled 00:07 · back in 17 s".
Tests for 1–4. House rules as before; Prettier; run only `node --test test/report.test.mjs test/phase4.test.mjs`.
