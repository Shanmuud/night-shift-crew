`test/report.test.mjs` line ~203 pins the old stylesheet value `.night-timeline .restart text{font-size:12.5px;`.
The final stylesheet sets 12px, which still meets the requirement (restart label at least 12px). Change that one
assertion to accept any font-size of 12px or more for `.night-timeline .restart text` (parse the number and assert
>= 12; no regex with nested or adjacent unbounded quantifiers). Change nothing else. Run only `node --test test/report.test.mjs`.
