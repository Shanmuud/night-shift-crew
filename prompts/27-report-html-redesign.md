Redesign the HTML morning report (for the "Best Morning Report" prize: clear, useful, honest about what went wrong,
fun to read). Today it reads like a log dump: walls of text, slugs and git commands everywhere.

SCOPE (strict)
- Change only HTML rendering: `htmlReport` and its helpers/CSS in `src/report.mjs`. Prefer moving the HTML renderer
  into a new module `src/report-html.mjs` (imported by `src/report.mjs`) so each file stays small. Small pure helpers
  in `src/report.mjs` may be exported for reuse.
- Do NOT change: the facts (`factsFor`), the Markdown report (`markdownReport`, `ready-fixes.md`), the Reporter
  facts / narrative / fallback text, the ledger, or any run evidence. The `.md` output must stay byte-identical.
- One self-contained static file: inline CSS and inline SVG only; no external fonts, CDNs, images or JS libraries
  (tiny inline JS optional, not needed). Must look good on GitHub Pages at desktop width and on a 390px phone.
- Every fact on the page comes from the data (facts, log, ledger, evidence files). No hard-coded numbers, slugs,
  file names, times or project names. Escape every data string (reuse `escapeHtml`; keep `htmlWithCodeSpans` for
  quotes with backticks).

DESIGN
1. Theme "night -> morning": header with a sunrise gradient (deep navy #0b1026 -> indigo #312e81 -> warm orange
   #f97316 -> peach #fed7aa), light warm body (#faf7f2 background, white cards, ink #1c1917, 16px system-ui,
   line-height 1.55, generous spacing, max-width ~980px, rounded 14px cards, soft shadows). Colours: green ready
   (#16a34a), red refused (#dc2626), amber restart/recovered (#d97706), grey skipped (#78716c). Good contrast.
2. Hero (inside the gradient header): big headline from data, e.g. "Good morning. 42 fixes are waiting for you."
   Subline: "The crew worked 6.5 h on moment 2.30.1 while you slept. Nothing was merged — you decide." Then 4 large
   stat tiles: fixes ready · refused · new Sonar issues introduced by ready fixes (sum of introduced on ready items) ·
   Tirion cost. If `combined-check.json` exists, a small green "verified" badge with the operator check line.
3. "The night at a glance": an inline SVG timeline built from the log/ledger: horizontal axis from shift start to
   shift end with hour ticks (local time labels like the rest of the report); one dot per finished item at the time
   it reached its final status (green ready, red refused; skipped items are not on the line); a marked amber event
   for each restart, labelled like "plug pulled 00:07 · back in 17 s" (deliberate) or "crash · back in N s"; the idle
   stretch at the end (when the facts have one) shaded and labelled "nothing safe left — kept watch". Use a
   viewBox and width 100% so it scales; on narrow screens labels must not overlap (drop or shorten labels below a
   width, or stack them); text ≥ 11px.
4. Outcome bar: one stacked horizontal bar of all items (ready / refused / skipped, plus failed if any) with counts
   and a legend; segment widths proportional; counts readable.
5. "What went wrong" card directly after the timeline, plain English with small tasteful icons (inline SVG or simple
   Unicode): refusals by kind (tests failed / Tirion made no change / Gatekeeper veto) using the existing
   reasons-derived kinds; the operator-review summary line (over-cautious vetoes) when present; recovered transient
   errors; Scout's missing verdicts; the idle time sentence. The "Best catch of the night" (existing `bestCatches`)
   sits inside or next to it as a highlighted card.
6. Reporter's note as a pull-quote (same text as today).
7. "Needs you": behaviour-sensitive ready fixes as compact rows (checkbox, file, plain rule name, small ⚠ badge).
   Everything else (other ready fixes grouped by rule, git commands, patch paths, Gatekeeper notes, patch previews)
   inside collapsed <details>.
8. Refused list, Skipped, Quality gate, Cost & time: compact; long text inside <details>. Keep each refused item's
   Gatekeeper quote and operator review, collapsed.
9. Footer: relative links to `morning-report.md`, `ready-fixes.md`, `log.md` and `../operator-notes.md`; they must
   work both in the shift folder and in `runs/latest-report.html` (which already uses a <base href> or link rewrite;
   keep that working).
10. A little crew personality in section headers where it fits: "Gatekeeper says…", "Scout skipped…", "Tirion's
   bill". Professional, not cheesy.
Accessibility: semantic headings, SVG <title>/<desc> and aria-label, no information only in colour (counts in text).

TESTS (update/replace the HTML tests; keep MD tests untouched and passing): the HTML has the hero headline from data,
the 4 tiles, an <svg> timeline with one dot per finished item and a restart marker, the outcome bar counts, the
"What went wrong" card before "Needs you", collapsed <details> for non-sensitive ready fixes, footer links, escaped
data (a slug with <script> is escaped), and no external URLs in src/href (except none). MD output unchanged for a
fixture (compare to the pre-change renderer output if practical).
House rules: small functions, lines under 120 characters, no regex with nested or adjacent unbounded quantifiers,
never assign a for-loop counter in its body, Prettier on changed files. Run only the report test files; do not run
the full suite, the plug or supervisor scripts.
