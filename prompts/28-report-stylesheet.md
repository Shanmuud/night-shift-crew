In `src/report-html.mjs`, replace the value of the `css` constant (the stylesheet string used inside <style>) with
the exact contents of `prompts/28-report-design.css`, joined into one line (newlines removed; keep every rule and
value exactly as written, including spaces inside values). The stylesheet uses only class names the renderer already
emits. Change nothing else: no markup, no functions, no tests unless one pins the old CSS text. The long string may
exceed the 120-character line rule; that is fine for this one constant. Run Prettier on the file and run only
`node --test test/report.test.mjs test/phase4.test.mjs`.
