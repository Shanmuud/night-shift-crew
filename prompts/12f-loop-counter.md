SonarQube `javascript:S2310` at `src/report.mjs:462` ("Remove this assignment of "index"") in
`narrativeSentences`: the `for` loop counter is reassigned in the body (`index = end - 1`). This is the
third time this pattern has failed the gate in this repo. House rule from now on: never assign a
`for` loop counter inside its body; use a `while` loop with an explicit cursor.
Rewrite `narrativeSentences` as a `while` loop with the same behaviour; the tests added in prompt 12e
must pass unchanged. Touch only `src/report.mjs`. Prettier on it. You may run
`node --test test/report.test.mjs`. Also grep `src/` and `scripts/` for any other `for` loop that
assigns its own counter in the body and list them (do not change them unless Sonar would flag them;
say which).
