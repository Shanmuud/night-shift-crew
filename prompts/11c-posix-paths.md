`test/redact-paths.test.mjs` fails on Windows: `scripts/redact-paths.mjs` prints `relative(root, file)`,
which gives `extra\untracked.txt`, while the test (rightly) expects `extra/untracked.txt`. Make the
script print repository-relative paths with forward slashes on every platform (for example
`relative(root, file).split(sep).join("/")`). Change only the printed text, not which files are
scanned or how they are redacted. Touch only `scripts/redact-paths.mjs`. Prettier on it. Do not run tests.
