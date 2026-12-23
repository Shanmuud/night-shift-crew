Small hardening batch before publishing. Read each file before changing it.

1. `scripts/judge-check.mjs`
   a. Sonar host: today `env.SONAR_HOST_URL ?? "http://localhost:9000"`. When `SONAR_HOST_URL` is unset, use an
      UNCOMMENTED `sonar.host.url=` line from `sonar-project.properties` if there is one, else localhost. Use the
      last uncommented `sonar.projectKey=` line too (there may be a commented Cloud one; commented lines never count).
      Parse line by line (no regex with nested or adjacent unbounded quantifiers). A public SonarQube Cloud project
      answers `api/qualitygates/project_status` without a token, so send no auth header when no token is set.
   b. Ready-item evidence (around the `item.tirion?.sessionId` check): a ready item also needs
      `gatekeeper.verdict === "approve"` (check the field name in `src/workflows/fix-issue.mjs` ledger writes) and a
      Tirion session id that is not `"fake"`, except in plug-test runs that are already excluded. Report how many
      ready items fail each condition in the evidence text.
   c. `scoreDemo` reads reports from `join(root, "runs")`; use the same `runsDir` the rest of the script uses.
   Tests for a and b (pure helpers, no network).
2. `sonar-project.properties`: add `runs-self/**` to `sonar.exclusions`. Change nothing else.
3. `.github/workflows/sonar.yml`: add top-level `permissions:` with `contents: read` (and `pull-requests: read`, which
   the scan action uses for PR decoration). Keep everything else.
4. `package.json`: replace `"latest"` versions with the exact versions in `package-lock.json` (caret ranges, e.g.
   `^1.9.0`); then run `npm install --package-lock-only --ignore-scripts` if your sandbox allows it, otherwise say so.
5. `@future-agi/omega-sdk` is declared but never imported. It is Omega's stable public API, and its `tool` export is
   the same function as omega-core's `tool`. Import `tool` from `@future-agi/omega-sdk` in `src/workflows/fix-issue.mjs`
   and `src/workflows/scout-sweep.mjs` (keep `defineWorkflow`, `toolStep`, `agentStep`, `inputStep`, `outputStep` from
   omega-core, which the SDK does not export). Add one line to `docs/reference/omega-notes.md` saying tools come from
   the stable SDK facade and workflows from omega-core.

House rules: small functions, lines under 120 characters, no regex with nested or adjacent unbounded quantifiers, never
assign a for-loop counter in its body, Prettier on changed files. Run only the test files you touch; do not run the full
suite, the plug or supervisor scripts.
