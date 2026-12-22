Review finding on your last change (prompt 07), in `src/workflows/fix-issue.mjs` `isForbiddenPath`.

The old regex was:

    /(^|\/)(test|tests|spec|fixture|fixtures)|(^|\/)(package(-lock)?\.json|\.env|[^/]+\.config\.[^/]+)$/i

In the old regex the final `$` applied to all three names in the second group: `package.json`,
`package-lock.json`, `.env` and `*.config.*` had to END the path. Your grouped version moved the `$`
inside, onto `[^/]+\.config\.[^/]+` only, so `package.json` and `.env` are no longer end-anchored.
That changes behaviour (for example `src/.env.example`, `.envrc` and `package.json.bak` now match but
did not before). The prompt said the old behaviour wins.

Fix it so the second alternative is `(^|\/)(?:package(?:-lock)?\.json|\.env|[^/]+\.config\.[^/]+)$`
inside the explicit outer group, and add these near misses to `test/path-regex.test.mjs` so the
anchoring is pinned: `src/.env.example`, `.envrc`, `package.json.bak`, `src/package.json` (this one
DOES match), `config/x.config.js` (matches). Confirm each expectation against the OLD regex first.
Format with Prettier. Do not run the tests yourself (the operator runs them outside the sandbox);
do not run `scripts/pull-the-plug.mjs` or `scripts/supervise.mjs`. Finish with the diff summary.
