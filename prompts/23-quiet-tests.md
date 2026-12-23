`npm test` prints about 300 lines of judge-check JSON (and possibly other console output) between test results,
because tests call script `main` functions that print. Make the test run quiet without hiding failures: give the
printing functions an injectable output (e.g. a `print`/`stdout` option defaulting to `console.log`) or capture
output in the tests with a local stub that is restored afterwards. Do not change what the scripts print when run from
the command line. Find every test that prints (run `node --test test/<file>` per file and look at the output), fix
them all, and keep every assertion. House rules as before; Prettier on changed files; run only the test files you touch.
