Two small findings from the preview after prompt 10b. Fix only `src/report.mjs` and `test/report.test.mjs`.

1. The skipped-examples filter in `report.mjs` (line ~97) compares against
   `"Scout did not return a valid verdict"`, but the ledger stores
   `"Scout did not return a valid verdict."` (with a period), so the S6861 group still shows it as its
   example. Compare after trimming whitespace and trailing punctuation, case-insensitive. Test with the
   exact ledger string.
2. The HTML timeline prints raw log messages, and the `shift.start` message contains absolute paths
   (`Starting shift for C:\Users\<name>\...\workspace\target; ...`). Before printing any log message
   in the report (markdown or HTML), replace the target repo's absolute path with `<target>`, the runs
   directory with `<runs>`, the crew repository root with `.`, and the home folder (`os.homedir()`)
   with `~`. Match backslash and forward-slash spellings, case-insensitive drive letter. Add a test that
   a log message containing the fixture's absolute target path and home folder comes out without them.

Run Prettier on changed files. You may run `node --test test/report.test.mjs`. Do not run the full
suite. Finish with a summary.
