Fix false failures in our own scorer and prepare the repo for review. Work only in this checkout.

IMPORTANT: a live overnight shift is running from this checkout. Do NOT edit anything under `src/`,
`package.json`, `package-lock.json`, `runs/`, `runs-self/` or `workspace/`. Only touch the files named
below plus new tests under `test/`. Do not run `scripts/pull-the-plug.mjs`, `scripts/supervise.mjs`,
`npm run shift` or the full test suite; the operator runs tests outside your sandbox.

1. `scripts/judge-check.mjs`, SonarQube quality gate check. It calls
   `api/qualitygates/project_status` without credentials, so a local server answers 401 and the check
   reports "quality gate not OK" although the gate is OK. Send HTTP basic auth with the token as the
   user name and an empty password (`Authorization: Basic base64("${SONAR_TOKEN}:")`) when
   `SONAR_TOKEN` is set. Put the HTTP status and the gate status in the evidence text, for example
   `HTTP 200, gate OK` or `HTTP 401, gate unknown (check SONAR_TOKEN)`. Never print the token.

2. `scripts/judge-check.mjs`, demo shot list check. It uses `/pull-the-plug/i`, but `docs/DEMO.md`
   says "Pull the plug". Accept a hyphen or a space between the words: `/pull[- ]the[- ]plug/i`.

3. `scripts/judge-check.mjs`, documented Sonar fix check. Today it passes as soon as
   `docs/sonar-fixes.md` exists. Make it pass only when the file exists AND names at least one Sonar
   rule key (`/javascript:S\d+/`) AND contains a fenced `diff` block. Evidence: how many rule keys
   it found.

4. Factor the pure parts of checks 1 to 3 into small exported functions (for example
   `gateEvidence(status, body)`, `demoHasPlug(text)`, `sonarFixesEvidence(text)`) and add
   `test/judge-check.test.mjs` with node:test cases for each: 200+OK, 200+ERROR, 401, server
   unreachable; "Pull the plug", "pull-the-plug", "unplug" (no match); a fixes doc with a rule key
   and a diff block, one without a diff block, and one without a rule key. Importing the module must
   not run `main()`.

5. `.gitignore`: add `.scannerwork/` (SonarScanner working directory).

6. `.env.example`: add `SONAR_ADMIN_PASSWORD=` with a one-line comment above it, in the same style as
   the other entries: it is the SonarQube admin password that `scripts/sonar-up.mjs --token` uses
   to create an analysis token; leave it empty until configured; never commit a real value.

7. New `scripts/redact-paths.mjs`: a tool to replace the operator's home-folder path with `~` in
   tracked evidence files before the repo is shared. Requirements:
   - Derive the home folder from `os.homedir()`; never hard-code a user name. Match every spelling
     that appears in logs: backslash (`C:\Users\Name`), JSON-escaped backslash (`C:\\Users\\Name`),
     forward slash (`C:/Users/Name`), Git Bash (`/c/Users/Name`), with a case-insensitive drive
     letter. Replace with `~`, keeping the rest of the path.
   - Scan only files tracked by git (`git ls-files -z`) plus files under the directories passed with
     `--include <dir>` (repeatable, for example `--include runs --include runs-self`). Skip binary
     files (a NUL byte in the first 8 KB).
   - DRY RUN BY DEFAULT: print each file that would change and its number of replacements, then a
     total, and change nothing. Only `--write` writes files (atomically: temp file then rename).
   - Export the pure function `redactText(text, home)` and add tests for it in
     `test/redact-paths.test.mjs` covering all four spellings, a path in the middle of a sentence,
     and text with no match left byte-for-byte unchanged.
   - Do not run it with `--write`.

House rules: small functions, no line longer than 120 characters, run `npx prettier --write` on the
files you changed. Finish by listing each change and the files touched.
