Raise test coverage of two scripts. Add tests ONLY: do not change any file outside `test/`, except
that you may export an existing function from `scripts/redact-paths.mjs` or `scripts/judge-check.mjs`
if a test needs it (no behaviour change). A live shift runs from this checkout: do not touch `src/`,
`package.json`, `runs/`, `runs-self/` or `workspace/`.

1. `test/redact-paths.test.mjs`: cover `main(args, root, home)` end to end. In a temp directory,
   `git init` a repo, commit a text file containing the fake home path in two spellings, a binary file
   (with a NUL byte) containing it too, and an untracked file under `extra/`. Call `main` with a fake
   `home`:
   - dry run (no `--write`): files unchanged; the printed lines (capture `console.log`) name the text
     file and the total;
   - `--include extra`: the untracked file is listed too;
   - `--write`: the text file and the included file are rewritten with `~`, the binary file untouched,
     file mode kept;
   - `--include` without a directory throws "--include requires a directory.".
2. `test/judge-check.test.mjs`: cover `main(args, env, root)` end to end with a temp root that has
   `sonar-project.properties` (`sonar.projectKey=demo`), `docs/DEMO.md` ("Pull the plug"),
   `docs/sonar-fixes.md` (a rule key and a diff block), `prompts/` and `tirion-log/` with 5 files each
   (transcripts containing "completed"), `src/agents/a.mjs` with `export const ROLE = "a";`, a `runs/`
   dir with one shift (`ledger.json` with one ready item that has `tirion.sessionId`, `sonar.targetGone`,
   `sonar.introduced: []`, `sonar.gateStatus: "OK"`; `log.jsonl`; a real-shift `morning-report.md`
   containing "## Rejected by the gate" and `morning-report.html`) and a `runs/plug-x/` dir with a
   `morning-report.md` that must be ignored. `git init` the root and make one commit with a
   `Tirion-Session:` trailer. Start a local `node:http` server on port 0 that answers
   `/api/qualitygates/project_status` with `{"projectStatus":{"status":"OK"}}` only when the
   Authorization header is `Basic base64("tok:")`, else 401. Run `main(["--json"], {SONAR_HOST_URL,
   SONAR_TOKEN:"tok", RUNS_DIR:"runs"}, root)` and assert: the gate check passes with evidence
   `HTTP 200, gate OK`; with a wrong token it fails with `HTTP 401`; the report checks say
   `1 real report (1 plug-test report ignored)`; `runs/judge-check.json` is written. Close the server.

Keep tests independent and fast (no network beyond localhost, no real SonarQube). Prettier on the
test files. Do not run the tests yourself (they spawn git, which your sandbox may block); the operator
runs them. Finish with a list of the cases.
