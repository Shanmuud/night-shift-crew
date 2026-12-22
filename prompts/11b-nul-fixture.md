`test/redact-paths.test.mjs` fails: "main previews, includes, and redacts text files without changing
binary files" lists `tracked.bin` as a text file. The script is right; the fixture is wrong. On line
~65 the binary file is built from `"before C:\\Users\\Fake\\four\\0after"`, where `\\0` is a backslash and a
zero, not a NUL byte, so the file is not binary. Build it with a real NUL byte, for example
`Buffer.concat([Buffer.from("before C:\\Users\\Fake\\four", "utf8"), Buffer.from([0]), Buffer.from("after")])`,
keeping the home path inside the first 8 KB. Change only that test file. Prettier on it. Do not run tests.
