The HTML morning report (`htmlReport` in `src/report.mjs`) has the right content but fails the
"read it in 30 seconds" goal: with 15 ready fixes it is 5,900 px tall at 728 px wide, because every
ready fix is a large card, so "Refused by the gate", restarts and the Reporter's note are far below
the fold. Restructure the HTML only (keep the markdown as it is, keep all content and escaping).

Order and layout:
1. Header band: title, window, the greeting line, then the stat tiles with BIG numbers (ready, issues
   cleared, refused, restarts, Tirion $) and a small permanent badge "nothing merged: you decide".
2. Reporter's note right under the header, as a short pull quote.
3. A row of two compact cards, side by side on wide screens and stacked on phones:
   "Refused by the gate (N)" (red accent, one line per item: file + plain reason, Gatekeeper quote in
   a `<details>`) and "Restarts (N)" (amber accent, the restart sentences, or "No crashes, no
   restarts." in a calm style). Failed items (if any) go in the restarts card titled "Failures and restarts".
4. "Needs you (N)": a compact checklist GROUPED BY RULE. One small heading per rule (rule name + key +
   count), then one row per fix: a checkbox, the file path in monospace, and a "behaviour-sensitive"
   badge when so. Each row is a `<details>`: the summary is the row; the body holds the diff command
   (monospace, with a copy-friendly `<code>`), the patch path, the Gatekeeper's note and the patch
   preview. Invalid-scout items go at the end of this section as one line each.
5. Skipped (grouped lines), Quality gate (one line + ERROR items), Cost and time: compact.
6. Timeline: collapsed `<details>` as now.
Goal: with all `<details>` closed the page is under 1,800 px tall at 728 px for the 15-ready fixture
below, and the refused and restarts cards are visible within the first 900 px.

Keep: self-contained HTML, dark and light (`prefers-color-scheme`) variants, print-friendly
(open all `<details>` in print via CSS `details > *` display rules), no external resources.
Add a test that the HTML lists the refused card before the "Needs you" section and groups ready
rows under one heading per rule.

Run Prettier on changed files. You may run `node --test test/report.test.mjs`. Do not run the full
suite. Finish with a summary.
