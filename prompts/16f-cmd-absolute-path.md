SonarQube `javascript:S4036` at `scripts/redact-paths.mjs:35` ("Make sure the PATH variable only contains fixed,
unwriteable directories"): `shortHomeSpelling` runs `cmd` through PATH. Use the same pattern prompt 09 used for
taskkill in `src/process.mjs`: add an exported helper there that returns
`join(process.env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe")` and use it in `shortHomeSpelling`.
Change nothing else in its behaviour (keep the arguments and `windowsVerbatimArguments` exactly). Add a small test
for the helper if `src/process.mjs` already has tests for the taskkill path; otherwise one assertion that it ends
with `System32\cmd.exe` (or `System32/cmd.exe`). Prettier on changed files; run only the tests you touch.
