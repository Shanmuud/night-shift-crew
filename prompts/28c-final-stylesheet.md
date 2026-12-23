Final design change. `prompts/28-report-design.css` now holds the final minimal dark stylesheet (same class names).
In `src/report-html.mjs`, replace the value of the `css` constant with the exact contents of that file, joined into
one line (newlines removed). The rendered <style> text must equal the file with newlines removed, byte for byte. Change
nothing else. Prettier; run only `node --test test/report.test.mjs test/phase4.test.mjs`.
