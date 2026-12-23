function itemCompletion(facts, item, end) {
  const entries = facts.log.filter((entry) => entry.slug === item.slug && entry.ts);
  return entries.at(-1)?.ts ?? end;
}

function timelineSvg(facts, start, end, { escapeHtml, timeLabel }) {
  const startAt = new Date(start).getTime();
  const endAt = Math.max(startAt + 1, new Date(end).getTime());
  const width = 920;
  const xAt = (value) => {
    const time = new Date(value).getTime();
    return Math.round(48 + ((time - startAt) / (endAt - startAt)) * 824);
  };
  const finished = facts.items
    .filter((item) => ["ready", "rejected", "failed"].includes(item.status))
    .sort(
      (left, right) =>
        new Date(itemCompletion(facts, left, end)).getTime() -
        new Date(itemCompletion(facts, right, end)).getTime()
    );
  const ticks = [];
  for (let time = startAt; time <= endAt; time += 3_600_000) ticks.push(time);
  if (ticks.at(-1) !== endAt) ticks.push(endAt);
  const lastWork = facts.log.findLast(
    (entry) =>
      ["tirion.start", "tirion.done", "item.error", "workflow.resume"].includes(entry.event) ||
      (entry.event === "step.start" && entry.slug)
  );
  const idleStart = facts.idleTime && lastWork ? xAt(lastWork.ts) : null;
  const idle = idleStart
    ? `<rect class="idle" x="${idleStart}" y="30" width="${872 - idleStart}" height="52" rx="8"/>`
    : "";
  const idleLabel = idleStart
    ? `<text class="idle-label" x="${Math.min(idleStart + 8, 700)}" y="48">nothing safe left — kept watch</text>`
    : "";
  const tickMarkup = ticks
    .map(
      (time) =>
        `<g><line x1="${xAt(time)}" y1="65" x2="${xAt(time)}" y2="73"/><text x="${xAt(time)}" y="96">${escapeHtml(timeLabel(new Date(time).toISOString()))}</text></g>`
    )
    .join("");
  let previousDotX = -Infinity;
  let closeDotRow = 0;
  const dots = finished
    .map((item) => {
      const x = xAt(itemCompletion(facts, item, end));
      if (x - previousDotX < 18) closeDotRow = 1 - closeDotRow;
      else closeDotRow = 0;
      previousDotX = x;
      const y = closeDotRow ? 74 : 56;
      const status = item.status === "ready" ? "ready" : "refused";
      return `<circle class="timeline-dot ${status}" cx="${x}" cy="${y}" r="4.5"><title>${escapeHtml(`${item.status}: ${item.file}`)}</title></circle>`;
    })
    .join("");
  const restarts = facts.restarts
    .map((restart, index) => {
      const x = xAt(restart.at);
      const label = `${restart.deliberate ? "plug pulled" : "crash"} ${timeLabel(restart.at)} · back in ${restart.gap} s`;
      const y = index % 2 ? 18 : 30;
      return `<g class="restart"><line x1="${x}" y1="30" x2="${x}" y2="82"/><text x="${x + 9}" y="${y}">${escapeHtml(label)}</text></g>`;
    })
    .join("");
  return `<svg class="night-timeline" viewBox="0 0 ${width} 108" role="img" aria-label="Shift timeline"><title>Night at a glance</title><desc>Finished fixes and restarts across the shift.</desc>${idle}<line class="axis" x1="48" y1="65" x2="872" y2="65"/>${tickMarkup}${dots}${restarts}${idleLabel}</svg>`;
}

function outcomeBar(facts, plural) {
  const groups = [
    ["ready", facts.ready.length, "Ready"],
    ["refused", facts.rejected.length, "Refused"],
    ["skipped", facts.items.filter((item) => item.status === "skipped").length, "Skipped"],
    ["failed", facts.failed.length, "Failed"]
  ].filter(([, count]) => count);
  const total = facts.items.length || 1;
  const segments = groups
    .map(([kind, count]) => `<span class="outcome ${kind}" style="flex:${count}">${count}</span>`)
    .join("");
  const legend = groups
    .map(
      ([kind, count, label]) =>
        `<span><i class="legend-dot ${kind}"></i>${count} ${label.toLowerCase()}</span>`
    )
    .join("");
  return `<div class="outcome-bar" aria-label="${facts.items.length} total items">${segments}</div><p class="legend">${legend}</p><p class="sr-only">${facts.items.length} ${plural(facts.items.length, "item")}</p>`;
}

function refusalKinds(facts, rejectionKind, plural) {
  const labels = {
    tests: ["failed the tests", "failed the tests"],
    "no-change": ["where Tirion made no change", "where Tirion made no change"],
    gatekeeper: ["Gatekeeper veto", "Gatekeeper vetoes"],
    sonar: ["quality check", "quality checks"],
    guard: ["change guard", "change guards"],
    other: ["other reason", "other reasons"]
  };
  const counts = new Map();
  for (const item of facts.rejected) {
    const kind = rejectionKind(item);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return (
    [...counts]
      .map(
        ([kind, count]) =>
          `${count} ${labels[kind]?.[count === 1 ? 0 : 1] ?? labels.other[count === 1 ? 0 : 1]}`
      )
      .join(" · ") || `0 ${plural(0, "refusal")}`
  );
}

async function readyChecklist(facts, helpers) {
  const { escapeHtml, diffCommand, gatekeeperNote, patchPreview, readyGroups, readyRuleLine } = helpers;
  const row = async (item) => {
    const preview = await patchPreview(facts.shiftDir, item);
    const file = escapeHtml(item.file).replaceAll("/", "/<wbr>");
    const sensitive = item.risk === "behaviour-sensitive";
    const risk = sensitive ? '<span class="risk">⚠ behaviour-sensitive</span>' : "";
    const baseMoved = item.baseMoved ? "base moved since this was verified: rebase and re-run tests" : "";
    const patchPath = `ready/${item.slug}.patch`;
    const detail = `<details><summary>details</summary><div class="ready-detail"><p><code>${escapeHtml(diffCommand(facts, item))}</code></p><p>Patch: <a href="${escapeHtml(patchPath)}">${escapeHtml(patchPath)}</a></p>${baseMoved ? `<p>${escapeHtml(baseMoved)}</p>` : ""}<details class="patch-preview"><summary>Gatekeeper's note and patch</summary><p>Gatekeeper's note: ${escapeHtml(gatekeeperNote(item))}</p><pre>${escapeHtml(preview)}</pre></details></div></details>`;
    const summary = `<input type="checkbox" aria-label="Review ${escapeHtml(item.file)}"> <code class="ready-file">${file}</code><span class="plain-rule">${escapeHtml(item.ruleName ?? item.rule)}</span>${risk}`;
    return sensitive
      ? `<div class="ready-row">${summary}${detail}</div>`
      : `<details class="ready-row"><summary>${summary}</summary>${detail}</details>`;
  };
  const sensitive = await Promise.all(
    facts.ready.filter((item) => item.risk === "behaviour-sensitive").map((item) => row(item))
  );
  const mechanical = await Promise.all(
    readyGroups(facts.ready.filter((item) => item.risk !== "behaviour-sensitive")).map(async (group) => {
      const rows = await Promise.all(group.items.map((item) => row(item)));
      return `<details class="rule-group"><summary>${escapeHtml(readyRuleLine(group).replace(/^- /, ""))}</summary>${rows.join("")}</details>`;
    })
  );
  return `${sensitive.join("")}${mechanical.join("")}`;
}

const css = `:root{--warm:#faf7f2;--card:#fff;--ink:#1c1917;--muted:#57534e;--green:#16a34a;--red:#dc2626;--amber:#d97706;--grey:#78716c}*{box-sizing:border-box}body{margin:0;background:var(--warm);color:var(--ink);font:16px system-ui,sans-serif;line-height:1.55}header{padding:2.4rem max(1rem,calc((100% - 980px)/2));color:white;background:linear-gradient(120deg,#0b1026,#312e81 48%,#f97316 78%,#fed7aa)}main{max-width:980px;margin:auto;padding:1.1rem 1rem 2.5rem}h1{font-size:clamp(2rem,5vw,3.3rem);line-height:1.1;margin:0}h2{margin:0 0 .7rem;font-size:1.3rem}h3{font-size:1rem;margin:.7rem 0 .25rem}.subline{max-width:680px;font-size:1.08rem}.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.7rem;margin:1.25rem 0}.tile{padding:.75rem;border:1px solid #ffffff66;border-radius:14px;background:#0b102633}.tile b{display:block;font-size:1.75rem}.verified,.badge,.risk{display:inline-block;border-radius:999px;padding:.15rem .55rem;font-size:.82rem;font-weight:700}.verified{background:#dcfce7;color:#14532d}.card,.reporter-note{margin:1rem 0;padding:1.1rem;border-radius:14px;background:var(--card);box-shadow:0 5px 19px #3f2d1b12}.timeline-card{overflow:hidden}.night-timeline{display:block;width:100%;height:auto}.night-timeline text{font-size:11px;fill:#57534e}.night-timeline .axis,.night-timeline line{stroke:#a8a29e}.night-timeline .ready,.legend-dot.ready,.outcome.ready{fill:var(--green);background:var(--green)}.night-timeline .refused,.legend-dot.refused,.outcome.refused{fill:var(--red);background:var(--red)}.night-timeline .restart line{stroke:var(--amber);stroke-width:2}.night-timeline .restart text{font-size:12px;fill:#92400e}.night-timeline .idle{fill:#e7e5e4}.night-timeline .idle-label{font-size:12px}.outcome-bar{display:flex;min-height:2rem;overflow:hidden;border-radius:999px;background:#e7e5e4}.outcome{min-width:2rem;padding:.22rem .4rem;text-align:center;color:#fff;font-weight:700}.outcome.skipped,.legend-dot.skipped{background:var(--grey)}.outcome.failed,.legend-dot.failed{background:#7f1d1d}.legend{display:flex;gap:1rem;flex-wrap:wrap}.legend-dot{display:inline-block;width:.72rem;height:.72rem;margin-right:.3rem;border-radius:50%;background:var(--grey)}.trouble{border-top:4px solid var(--red)}.catch{padding:.75rem 1rem;border-radius:10px;background:#fff7ed}.reporter-note{border-left:5px solid #f97316;font-style:italic}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.compact-line,.ready-row{display:block;padding:.45rem 0;border-top:1px solid #e7e5e4}.compact-line summary,.ready-row summary,.rule-group summary,.patch-preview summary{cursor:pointer}.ready-row summary{display:flex;align-items:center;gap:.45rem}.ready-row input{margin:0}.plain-rule{color:var(--muted);font-size:.9rem}.risk{background:#fef3c7;color:#78350f}.ready-detail{padding-left:1.65rem}.rule-group{margin:.55rem 0}code,pre{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}pre{padding:.7rem;background:#292524;color:#fff7ed;border-radius:8px;white-space:pre-wrap}.footer-links{display:flex;gap:.8rem;flex-wrap:wrap;font-size:.9rem}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:600px){header{padding:1.6rem 1rem}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.pair{grid-template-columns:1fr}.night-timeline .idle-label{font-size:11px}}@media print{details>*{display:block!important}details>summary{display:list-item!important}}`;

export async function renderHtmlReport(facts, narrativeText, helpers) {
  const {
    escapeHtml,
    plural,
    durationHours,
    windowLabel,
    timeLabel,
    rejectionKind,
    rejectionSummary,
    rejectedReason,
    gatekeeperNote,
    operatorReview,
    operatorReviewLine,
    overCautiousSummary,
    bestCatches,
    recoveredErrorLine,
    restartLine,
    skippedLine,
    reviewCommands
  } = helpers;
  const start = facts.shift.startedAt ?? facts.log[0]?.ts ?? new Date().toISOString();
  const end = facts.shift.endedAt ?? facts.log.at(-1)?.ts ?? start;
  const title = `${facts.target.name}${facts.target.version ? ` ${facts.target.version}` : ""}`;
  const introduced = facts.ready.reduce((total, item) => total + (item.sonar?.introduced?.length ?? 0), 0);
  const checklist = await readyChecklist(facts, helpers);
  const commands = reviewCommands(facts);
  const rejected = facts.rejected.length
    ? facts.rejected
        .map((item) => {
          const review = operatorReview(facts, item);
          return `<details class="compact-line"><summary><code>${escapeHtml(item.file)}</code> — ${escapeHtml(rejectedReason(item).replace(/ Gatekeeper: ".*"$/, ""))}</summary><p>Gatekeeper's quote: ${escapeHtml(gatekeeperNote(item))}</p>${review ? `<p>${escapeHtml(operatorReviewLine(review))}</p>` : ""}</details>`;
        })
        .join("")
    : "<p>None.</p>";
  const failures =
    [
      ...facts.failed.map((item) => `${item.slug}: ${item.error ?? "Unknown failure."}`),
      ...facts.recoveredErrors.map(recoveredErrorLine),
      ...facts.restarts.map(restartLine)
    ]
      .map((line) => `<p>${escapeHtml(line.replace(/^- /, ""))}</p>`)
      .join("") || "<p>No crashes, no restarts.</p>";
  const skipped =
    facts.skippedGroups
      .map(skippedLine)
      .map((line) => `<p>${escapeHtml(line.replace(/^- /, ""))}</p>`)
      .join("") || "<p>None.</p>";
  const gateOk = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "OK").length;
  const gateError = facts.sonarScanned.filter((item) => item.sonar.gateStatus === "ERROR").length;
  const catches = bestCatches(facts)
    .map((line) => `<p>${helpers.htmlWithCodeSpans(line)}</p>`)
    .join("");
  return [
    '<!doctype html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)} — Night Shift report</title><style>${css}</style>`,
    `<header><h1>Good morning. ${facts.ready.length} ${plural(facts.ready.length, "fix", "fixes")} are waiting for you.</h1><p class="subline">The crew worked ${escapeHtml(durationHours(start, end))} h on ${escapeHtml(title)} while you slept. Nothing was merged — you decide.</p><div class="tiles"><div class="tile"><b>${facts.ready.length}</b>fixes ready</div><div class="tile"><b>${facts.rejected.length}</b>refused</div><div class="tile"><b>${introduced}</b>new Sonar issues from ready fixes</div><div class="tile"><b>$${facts.tirionCost.toFixed(2)}</b>Tirion cost</div></div>${facts.operatorCheck ? `<span class="verified">✓ verified</span><p>${escapeHtml(facts.operatorCheck)}</p>` : ""}</header>`,
    `<main><section class="card timeline-card"><h2>The night at a glance</h2><p>${escapeHtml(windowLabel(start, end))}</p>${timelineSvg(facts, start, end, { escapeHtml, timeLabel })}${outcomeBar(facts, plural)}</section>`,
    `<section class="card trouble"><h2>What went wrong</h2><p>⚠ ${escapeHtml(refusalKinds(facts, rejectionKind, plural))}.</p>${overCautiousSummary(facts) ? `<p>${escapeHtml(overCautiousSummary(facts))}</p>` : ""}${facts.recoveredErrors.length ? `<p>↻ ${facts.recoveredErrors.length} recovered transient ${plural(facts.recoveredErrors.length, "error")}.</p>` : ""}${facts.invalidScout.length ? `<p>⌁ Scout missed ${facts.invalidScout.length} ${plural(facts.invalidScout.length, "verdict")}.</p>` : ""}${facts.idleTime ? `<p>${escapeHtml(facts.idleTime)}</p>` : ""}${catches ? `<aside class="catch"><h3>Best catch of the night</h3>${catches}</aside>` : ""}</section>`,
    `<blockquote class="reporter-note"><b>Reporter's note</b> — ${escapeHtml(narrativeText)}</blockquote>`,
    `<section class="card"><h2>Needs you</h2>${facts.ready.length ? `<p>Review ${facts.ready.length} ready fixes. Nothing is merged; you decide.</p>${checklist}<details><summary>All ready fixes and review commands</summary><p><code>${escapeHtml(commands[0])}</code></p><p><code>${escapeHtml(commands[1])}</code></p><p><a href="ready-fixes.md">all ${facts.ready.length} fixes</a></p></details>` : "<p>Nothing needs your attention.</p>"}</section>`,
    `<div class="pair"><section class="card"><h2>Gatekeeper says…</h2><p>${escapeHtml(rejectionSummary(facts.rejected))}</p>${rejected}</section><section class="card"><h2>Failures and restarts</h2>${failures}</section></div>`,
    `<section class="card"><h2>Scout skipped…</h2>${skipped}</section><section class="card"><h2>Quality gate</h2><p>${facts.sonarScanned.length} ${plural(facts.sonarScanned.length, "fix", "fixes")} scanned by SonarQube: ${gateOk} gate OK, ${gateError} gate ERROR</p></section><section class="card"><h2>Tirion's bill</h2><p>$${facts.tirionCost.toFixed(2)} across ${facts.tirionRuns} Tirion ${plural(facts.tirionRuns, "run")}; longest log gap ${facts.longestGap} minutes.</p></section>`,
    '<footer class="footer-links"><a href="morning-report.md">morning-report.md</a><a href="ready-fixes.md">ready-fixes.md</a><a href="log.md">log.md</a><a href="../operator-notes.md">operator notes</a></footer></main></html>'
  ].join("");
}
