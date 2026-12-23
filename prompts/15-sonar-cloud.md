Verified gaps in the SonarQube adapter (`src/sonar.mjs`) and the Gatekeeper's `sonar_check`
(`src/workflows/fix-issue.mjs`), plus CI prep. Plan first, then fix.

1. **Cloud mode checks the wrong branch.** In `SONAR_MODE=cloud` the fix is scanned with
   `-Dsonar.branch.name=<branch>`, but `searchIssues(projectKey)` and `newCodeIssues(projectKey)` (via
   `findIssues`) send no branch, so `api/issues/search` returns the main branch's issues and the check
   compares the wrong data. Give `findIssues`, `searchIssues` and `newCodeIssues` an optional
   `{ branch }`; in cloud mode send it as the `branch` query parameter; in local mode never send it
   (Community has no branches). Pass the branch from `sonar_check` in cloud mode, as `qualityGate`
   already does. Tests with a fake fetch: cloud sends `branch`, local does not.
2. **A new vulnerability would not count as "introduced".** The non-new-code search filters
   `types: "CODE_SMELL,BUG"`, so `compareIssues` cannot see a VULNERABILITY the fix adds (only the gate's
   new_violations would). Use `CODE_SMELL,BUG,VULNERABILITY` for that search. The Scout's prefilter stays
   as it is: only CODE_SMELL and BUG items are ever eligible for unattended fixing (vulnerabilities are
   for humans); make sure such items are skipped with the existing reason, and add a test.
3. **Pass rule.** `sonar_check` passes on `targetGone && introduced.length === 0 && gate OK`. Also require
   `newCodeIssues.length === 0` (in local mode the new-code period is exactly the fix's diff; in cloud
   mode it is the branch). When it fails for that reason, the reason text lists the first new-code
   issues (rule and line). Test it.
4. **CI for SonarQube Cloud** (used only after the repo is published): add
   `.github/workflows/sonar.yml`: on push to `main` and on pull requests; `ubuntu-latest`;
   `actions/checkout@v4` with `fetch-depth: 0`; `actions/setup-node@v4` with Node 22 and npm cache;
   `npm ci`; `npm run coverage`; then `SonarSource/sonarqube-scan-action@v5` with
   `SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}` in `env`. Add a comment at the top saying it needs the
   `SONAR_TOKEN` secret and `sonar.organization` set in `sonar-project.properties`.
   In `sonar-project.properties`, keep the local key and add, commented out with one-line explanations,
   `sonar.organization=<your-org>` and `sonar.projectKey=<your-org>_<repo>` for Cloud.
   In `README.md`, add a short "SonarQube Cloud" subsection: create the project, set the secret,
   uncomment the two properties, push to `main`.

House rules: small functions, no line over 120 characters, never assign a `for` loop counter in its
body, no regex with nested or adjacent unbounded quantifiers (Sonar S8786), Prettier on changed files.
You may run single test files; do not run the full suite.
