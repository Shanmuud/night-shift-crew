# Demo video plan (3:00 max)

Record at 1080p, terminal font 16 pt or larger, and a dark theme. Each shot below has a time budget. Total: 2:55.

| # | Time | Shot | On screen | Voice-over (short) |
| - | --- | --- | --- | --- |
| 1 | 0:00-0:12 | Cold open | `runs/latest-report.html` scrolled slowly: "Good morning", the ready fixes, a rejected one, the restart line | "This report was waiting for me this morning. Here's the crew that wrote it." |
| 2 | 0:12-0:30 | The chore | SonarQube dashboard for Moment.js: 245 open issues | "Every team has a SonarQube backlog nobody touches. Our crew works on it overnight, on a real library: Moment.js." |
| 3 | 0:30-0:55 | Built with Tirion | `prompts/` and `tirion-log/` side by side, then a sped-up clip of `tirion --prompt @prompts/04-shift-report.md` writing code, ending on its `completed ... $0.xx` line; `git log` with `Tirion-Session:` trailers | "Tirion wrote this whole project from six prompts. Every prompt and transcript is in the repo." |
| 4 | 0:55-1:25 | The crew on Omega | `npm run shift` in a terminal: Scout sweep lines, then one item going through step 1/8 to 8/8; split with `docs/DESIGN.md` table | "Scout picks safe issues. Fixer writes a brief and hands it to Tirion. Gatekeeper runs the tests, a fresh SonarQube scan and the quality gate. Every step is an Omega checkpoint." |
| 5 | 1:25-2:05 | **Pull the plug** | `npm run plug` (real mode on one item): narration shows `PULLING THE PLUG at ... step 6/8 sonar_check`, the terminal dies, a restart shows `shift.resume ... Resuming <item> at step 6/8 (sonar_check)`, then the pass table: no duplicate effects, finished steps not repeated | "I kill the process mid-scan. No graceful shutdown. It restarts from the checkpoint at the same step, and nothing that already happened runs again." |
| 6 | 2:05-2:25 | Trust | A rejected item in the report ("3 tests failed: Number.isFinite stops coercing strings"), the `ready/` branch list, and `git log main` in the target showing no crew commits | "It never merges. A fix is marked ready only if SonarQube passes it, and failures are reported, not hidden." |
| 7 | 2:25-2:45 | The long run | `runs/<night>/log.md`: first line, the heartbeats, last line 6+ hours later; `npm run judge` table | "Six and a half hours unattended, with a readable log. Our judge-check script scores every iteration against your criteria." |
| 8 | 2:45-2:55 | Close | The morning report's "Needs you" card | "Build it with Tirion, run it on Omega, and wake up to a report you can trust." |

## Before recording

- `npm run judge` is green, apart from the 6-hour check if the long run is still going.
- Have one finished long-run shift in `runs/` and its `morning-report.html` open in a browser tab.
- For shot 5, run `npm run plug -- --at sonar_check` on a fresh shift. The fake mode
  (`--fake`) is a fallback if the network is slow, and the voice-over must then say it is the
  offline test.
- Hide `.env` and any token. Close other apps.
