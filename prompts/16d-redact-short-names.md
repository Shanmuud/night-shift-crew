`scripts/redact-paths.mjs` misses the Windows 8.3 short spelling of the home folder (for example
`C:\Users\ABCDEF~1\AppData\Local\Temp\...`, which Node's `os.tmpdir()` returns on Windows when the user
name has a space). Those paths reached fake plug-test logs unredacted. Add the short spelling to
`homeSpellings`: on Windows, get it once from `cmd /c for %I in ("<home>") do @echo %~sI` via
`execFileSync` (no shell string building from user input; skip quietly if it fails or equals the long form),
and also accept it in forward-slash, git-bash and JSON-escaped forms like the existing spellings. Match it
case-insensitively. Add a unit test that passes a home and a short spelling in explicitly (no real `cmd`
call in the test). Keep functions small, no line over 120 characters, no regex with nested or adjacent unbounded
quantifiers, never assign a for-loop counter in its body. Prettier on changed files. Run only the tests you touch.
