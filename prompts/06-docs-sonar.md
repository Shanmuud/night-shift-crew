Phase 6 of 6 of the Night Shift crew: documentation and SonarQube setup for this repository. Read
`docs/DESIGN.md`, `docs/DEMO.md`, `package.json`, `.env.example` and skim `src/` and `scripts/`.
Plan first, then build.

1. `sonar-project.properties` for this repo: `sonar.projectKey=nightshift-crew`,
   `sonar.projectName=Night Shift Crew`, `sonar.sources=src,scripts`, `sonar.tests=test`,
   `sonar.javascript.lcov.reportPaths=coverage/lcov.info`, exclusions for `node_modules`, `runs`,
   `workspace`, `coverage` and `tirion-log`, and `sonar.scm.disabled=true` only as a comment
   (leave SCM on). For SonarQube Cloud, add commented `sonar.organization` and host lines.
2. npm scripts: `"coverage"`, which runs the tests with Node's built-in coverage and writes
   `coverage/lcov.info` (`node --test --experimental-test-coverage --test-reporter=lcov
   --test-reporter-destination=coverage/lcov.info --test-reporter=spec --test-reporter-destination=stdout
   test/*.test.mjs`), and `"sonar"`, which runs `coverage` and then the local scanner
   (`node node_modules/@sonar/scan/bin/sonar-scanner.js`), reading the host and token from the
   environment (`SONAR_HOST_URL`, `SONAR_TOKEN`). Put the scanner call in `scripts/sonar-scan.mjs` so it
   works on Windows. Add `coverage/` to `.gitignore`.
3. `README.md`, written for a judge who has two minutes and an engineer who wants to run it. Keep the
   existing icon line at the top. Sections:
   - One-paragraph pitch: what the crew does overnight and why the result can be trusted.
   - "How it works": the four agents and their handoffs, as a Mermaid flowchart (Scout -> Fixer ->
     Tirion -> Gatekeeper -> SonarQube gate -> ready branch / rejected; Reporter at the end; the
     effects journal and checkpoints underneath).
   - "Trust rules": the hard rules from the spec, short.
   - "Built with Tirion, runs on Omega": how Tirion wrote the repo (the `prompts/` and `tirion-log/`
     folders, the `Tirion-Session:` commit trailers), how the crew calls Tirion at runtime, and which
     Omega features are used (`defineWorkflow`, `agentStep`/`toolStep`, `AgentWorkflowRunner` with a
     checkpoint saver, resume, `FileMemoryStore` lessons, scripted model for offline tests). Link
     `docs/reference/omega-notes.md`.
   - "Quick start": prerequisites (Node 22.18+, Docker, Tirion, an OpenAI key), then numbered commands:
     `npm install`, `cp .env.example .env`, `node scripts/sonar-up.mjs --token`,
     `node scripts/seed-target.mjs`, `npm run shift`, `npm run status`, `npm run report`.
   - "The pull-the-plug test": `npm run plug` (real) and `npm run plug -- --fake` (offline, a minute),
     and what it checks.
   - "Morning report": where it is written and what it contains; link `runs/latest-report.html`.
   - "Measuring it": `npm run judge`, what it scores.
   - "Configuration": a table of the important variables (link `.env.example` for all).
   - "Repository map": one line per folder.
   - "Limits and honest notes": local SonarQube Community has no branch analysis, so candidates are
     scanned into a separate project key; Cloud mode uses branch analysis. The Gatekeeper model can
     only veto. GitHub PRs are off by default.
   Do not claim results that are not in `runs/` yet. Where a number depends on a run, say where to
   find it instead of inventing it.
4. Run `npm test` and `npm run coverage`, and fix anything broken.

House rules: normal multi-line code, `npm run format` before you finish, small functions, no
secrets on command lines or in logs, `process.execPath` for Node scripts, `npm.cmd` if `npm` is
blocked. Finish by listing the files and the test and coverage results.

Important: a real overnight shift is running from this repo right now. **Do not modify anything
under `src/`**, and do not run the shift, the supervisor or the plug test. Only add or change
`README.md`, `sonar-project.properties`, `scripts/sonar-scan.mjs`, `package.json` scripts,
`.gitignore` and docs. The README may describe the supervisor (`npm run night`) and the Scout's
facts step and `attempt` verdict (read `src/` to describe them accurately). It should also say,
under "Limits and honest notes", that Omega's `OMEGA_WORKFLOW_TOOL_JOURNAL_ABSENT` warning appears on
purpose: the crew's own effects journal reconciles in-flight side effects by checking the world
(git, SonarQube) on resume, which is what the Omega docs recommend after a hard kill.
