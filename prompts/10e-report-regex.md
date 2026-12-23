A SonarQube scan of this branch merged with the others shows 2 new `javascript:S8786` issues
("Simplify this regular expression to reduce its runtime, as it has super-linear performance"), both
from the report rework, and the gate fails on new_violations:
- `src/report.mjs:128`: `.replace(/[\p{P}]+$/u, "")` (trailing punctuation trim)
- `src/report.mjs:312`: `text.match(/[.!?]+(?=\s|$)/g)?.length` (sentence count)
Replace both with linear code that does not use a regex with an unbounded quantifier: for the trim,
walk back from the end while the character matches `/\p{P}/u` (a single-character test is fine);
for the sentence count, scan characters once and count each run of `.`, `!` or `?` that is followed
by whitespace or the end of the text. Behaviour must not change: add tests that pin the current
results on a few inputs first ("ok.", "ok...", "verdict.\n", "a. b! c?", "3.5 is fine", "", "no end")
and keep them passing. Touch only `src/report.mjs` and `test/report.test.mjs`. Prettier on both.
You may run `node --test test/report.test.mjs`. Do not run the full suite.
