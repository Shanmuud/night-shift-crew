You are building the Night Shift tech-debt crew in this repository. Read `docs/DESIGN.md` (the
spec) and `docs/reference/omega-notes.md` (Omega API notes that were checked against the real
package) before you write anything. Plan first, then build.

This is phase 1 of 6: the project skeleton and the infrastructure modules. Build these, exactly as
the spec describes them:

1. `package.json`: name `nightshift-crew`, `"type": "module"`, `"engines": { "node": ">=22.18" }`.
   Dependencies: `@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`
   (latest from npm; never install anything from the `@omega` scope). Dev dependency: `@sonar/scan`.
   Scripts: `"test": "node --test test/"`, `"shift": "node --env-file-if-exists=.env src/cli.mjs shift"`,
   `"report": "node --env-file-if-exists=.env src/cli.mjs report"`,
   `"status": "node --env-file-if-exists=.env src/cli.mjs status"`,
   `"plug": "node --env-file-if-exists=.env scripts/pull-the-plug.mjs"`,
   `"judge": "node --env-file-if-exists=.env scripts/judge-check.mjs"`. Run `npm install`.
2. `.env.example`: every variable in the spec's configuration table, with its default and a
   one-line comment. The key values stay empty.
3. `src/config.mjs`: `loadConfig(env = process.env)` returns a frozen object with typed values
   (numbers parsed, booleans from "1"/"0"/"true"/"false", paths resolved against the repo root).
   It throws a clear error naming the variable when a value is invalid. Missing secrets are not an
   error at load time; `requireSecret(config, name)` throws later where one is needed.
4. `src/store.mjs`: `readJson(file, fallback)`, `writeJsonAtomic(file, value)` (write
   `file.tmp-<pid>` then rename, create dirs), `appendJsonl(file, obj)`, `readJsonl(file)` (skips a
   torn last line instead of throwing).
5. `src/log.mjs`: `createLogger({ runsDir, shiftId, echo = true })` returns
   `log(agent, event, message, data = {})`. Each call appends one JSONL line
   `{ ts: ISO, agent, event, message, ...data }` to `runs/<shift>/log.jsonl` and one human line
   `YYYY-MM-DD HH:MM:SS [agent] message` to `runs/<shift>/log.md`, and prints the human line.
6. `src/effects.mjs`: `createEffects({ file, log })` with `once(key, fn)` and `status(key)`, exactly
   as the spec's "Effects journal" section describes, including the `effect.skip` log line and the
   `started`-without-`done` case (it passes `{ interrupted: true }` to `fn` so the caller can check
   the world first). Also `duplicates()`, which returns keys with more than one `done` line.
7. `src/ledger.mjs`: `createLedger({ file })` with `get(slug)`, `all()`, `upsert(slug, patch)`,
   `setStatus(slug, status, extra)`, `nextQueued()` (highest `priority`, then oldest), `inProgress()`,
   `counts()`. It persists atomically after every change. It validates status transitions against
   the spec's ledger statuses and throws on an illegal one. `slugFor(issue)` makes a short,
   filesystem-safe slug from the Sonar issue key, rule and file name.

Write `node:test` tests for every module in `test/` (use a temp dir per test). Run `npm test` and
fix anything that fails, so every test passes.

Code quality matters, because SonarQube analyzes this repo: small functions, no unused code, no
empty catch blocks, clear names, JSDoc on exported functions. Keep each file focused. Do not build
the later phases yet (git, sonar, tirion, agents, workflows, shift, scripts). When you finish,
list the files you created and the test result.
