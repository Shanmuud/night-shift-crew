`scripts/pull-the-plug.mjs` `startShift` spawns the crew with `detached: true`. On Windows that gives every crew
process its own console; when Windows Terminal is the default console host it ignores `windowsHide` and opens a
terminal tab per process, which stays open after the kill. The operator ended up with a window full of dead tabs.
On Windows the kill already uses `taskkill /T` (process tree), so a process group is not needed there. Change it to
`detached: platform() !== "win32"` (keep `windowsHide: true`), and check that `killTree` and the rest of the script
do not rely on `detached` on Windows (say so in your summary). Add a tiny unit test if `startShift`'s options can be
checked without spawning; otherwise none. Prettier on the changed file. Do not run the plug or supervisor scripts.
