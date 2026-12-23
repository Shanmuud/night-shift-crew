The user switched to a dark design. `prompts/28-report-design.css` now holds the final dark stylesheet (same class
names). In `src/report-html.mjs`, replace the value of the `css` constant again with the exact contents of that file,
joined into one line (newlines removed). The rendered <style> text must equal the file with newlines removed, byte
for byte (use a template literal or quoting that needs no escaping changes; if Prettier would alter the string,
prefer a form it leaves alone). Change nothing else. Prettier; run only `node --test test/report.test.mjs test/phase4.test.mjs`.
