`src/report.mjs` line ~239 describes every Gatekeeper-only rejection as "Every automatic check passed (tests, Sonar
issue gone, gate OK), but the Gatekeeper agent caught a behaviour change". That claims more than the data shows (a
veto can be wrong, and some vetoes are not about behaviour). Change it to the neutral "Every automatic check passed
(tests, Sonar issue gone, gate OK), but the Gatekeeper agent refused it", and check any other generated sentence that
says the Gatekeeper "caught" something for this rejection kind. Update tests that pin the old text. Do not change the
Reporter facts or the Reporter's note logic. Prettier; run only `node --test test/report.test.mjs`.
