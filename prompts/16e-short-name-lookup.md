Follow-up to 16d in `scripts/redact-paths.mjs` `shortHomeSpelling`: on the real machine it never finds the short
name. Node quotes the inner `"` for cmd, so `execFileSync("cmd", ["/c", command])` prints `C:\"C:\Users\...\"`
instead of the 8.3 path. Verified working form (operator ran it):

    execFileSync("cmd", ["/d", "/s", "/c", `"for %I in ("${home}") do @echo %~sI"`],
      { encoding: "utf8", windowsVerbatimArguments: true })

which prints `C:\Users\ABCDEF~1`. Use that. Also reject any result that still contains a `"` character, and
any result that does not start with the same drive letter as home, so bad output can never become a pattern.
Add a test for that guard (export a small pure helper that validates a candidate short name, test it with
good and bad strings; no real cmd call in tests). Same house rules as before: small functions, lines under
120 characters, no nested or adjacent unbounded regex quantifiers, never assign a for-loop counter in its
body, Prettier on changed files, run only the tests you touch.
