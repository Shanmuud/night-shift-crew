Review finding on prompt 09. A SonarQube scan of this branch shows 2 open issues, both new from your
change, and the quality gate fails on new_violations:
- `javascript:S2310` MAJOR at `src/text.mjs:50` (`effortInMinutes`): "Remove this assignment of "index"."
- `javascript:S2310` MAJOR at `src/text.mjs:77` (`toolCallsFromSummary`): same.
Both functions assign the `for` loop counter inside the body (`index = end - 1`). Rewrite these two
loops as `while` loops with an explicit cursor (or small helpers such as `readDigits(value, from)`
returning the end index) so no loop counter is reassigned. Behaviour must not change: the tests you
added in prompt 09 for these functions must pass unchanged. Do not touch other files except tests
(add a case or two if a branch is not covered). Run Prettier on changed files. You may run
`node --test test/sonar.test.mjs test/tirion.test.mjs`. Do not run the full suite. Finish with the diff summary.
