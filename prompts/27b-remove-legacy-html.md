Follow-up to prompt 27. (1) `src/report.mjs` still contains `htmlReportLegacy` and possibly helpers only it used
(old HTML CSS, card(), readyChecklist(), timeline() etc.). Remove the legacy renderer and every function/constant
that is now unused (check each with a search; keep anything the Markdown report, facts or `src/report-html.mjs`
use). SonarQube flags unused functions, so nothing dead may remain. (2) The new page title in
`src/report-html.mjs` is "<project> — Morning report"; make it "<project> — Night Shift report" (a test and readers
expect that name). Do not change anything else. Prettier; run only `node --test test/report.test.mjs test/phase4.test.mjs`.
