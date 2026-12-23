Last HTML layout fix in `htmlReport` (`src/report.mjs`); markdown unchanged. The real report is 4,400 px
at 728 px (target under 3,200) because each of the 13 behaviour-sensitive rows shows the Gatekeeper's
note as a visible paragraph, and the file path is squeezed into a narrow column so names wrap
mid-word (`src/locale/en-` / `il.js`).
1. Each behaviour-sensitive row: line 1 = checkbox, file path (monospace, never broken inside a path
   segment: `overflow-wrap:anywhere` only as a last resort; let the rule name wrap instead), the
   behaviour-sensitive badge; line 2 = the rule name in small muted text; line 3 = the diff command.
   Move the Gatekeeper's note INTO the nested closed `<details>` together with the patch preview,
   labelled "Gatekeeper's note and patch".
2. Keep everything else. Add a test that the Gatekeeper note of a ready item is inside a `<details>`.
Prettier on changed files. You may run `node --test test/report.test.mjs`.
