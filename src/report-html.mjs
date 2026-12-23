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

const css = String.raw`:root{color-scheme:dark;--bg:#0a0a0b;--line:#1f1f23;--line2:#2a2a30;--ink:#ededef;--muted:#8b8b94;--faint:#5d5d66;--green:#3ecf8e;--red:#f2555a;--amber:#f5a524;--grey:#55555e}*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16.5px/1.55 "Inter","Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}a{color:var(--ink);text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}a:hover{text-decoration-color:var(--muted)}header,main{max-width:820px;margin:0 auto;padding-left:1.5rem;padding-right:1.5rem}header{padding-top:4.5rem;padding-bottom:2.5rem;border-bottom:1px solid var(--line)}h1{margin:0;font-size:clamp(1.9rem,4.6vw,2.7rem);line-height:1.15;font-weight:600;letter-spacing:-.025em}.subline{margin:.9rem 0 0;max-width:60ch;color:var(--muted);font-size:1.05rem}.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:2.4rem 0 1.6rem;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.tile{padding:1.1rem 1rem 1.1rem 0;color:var(--muted);font-size:.85rem}.tile+.tile{padding-left:1.1rem;border-left:1px solid var(--line)}.tile b{display:block;margin-bottom:.1rem;color:var(--ink);font-size:2rem;line-height:1.2;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.tile:first-child b{color:var(--green)}.tile:nth-child(2) b{color:var(--red)}.verified{display:inline-flex;align-items:center;gap:.45rem;color:var(--green);font-size:.85rem;font-weight:600}header .verified+p{margin:.35rem 0 0;color:var(--muted);font-size:.92rem;max-width:70ch}main{padding-bottom:4rem}section,.pair{padding:1.8rem 0;border-bottom:1px solid var(--line)}.card,.reporter-note{margin:0}h2{margin:0 0 1rem;font-size:.78rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}h3{margin:0 0 .5rem;font-size:.78rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--amber)}p{margin:.5rem 0}.timeline-card>p{margin:0 0 .4rem;color:var(--muted);font-size:.92rem}.night-timeline{display:block;width:100%;height:auto;margin:.6rem 0 1.4rem}.night-timeline text{font-size:11px;fill:var(--faint);font-family:inherit}.night-timeline .axis{stroke:var(--line2);stroke-width:1.5}.night-timeline line{stroke:var(--line2)}.night-timeline .ready{fill:var(--green)}.night-timeline .refused{fill:var(--red)}.night-timeline .restart line{stroke:var(--amber);stroke-width:1.5;stroke-dasharray:2 3}.night-timeline .restart text{font-size:12px;font-weight:600;fill:var(--amber)}.night-timeline .idle{fill:#141417}.night-timeline .idle-label{font-size:11.5px;fill:var(--muted)}.outcome-bar{display:flex;gap:2px;height:8px;overflow:hidden;border-radius:4px;background:var(--line)}.outcome{font-size:0;color:transparent}.outcome.ready{background:var(--green)}.outcome.refused{background:var(--red)}.outcome.skipped{background:var(--grey)}.outcome.failed{background:#8a1c1c}.legend{display:flex;flex-wrap:wrap;gap:1.4rem;margin:.8rem 0 0;color:var(--muted);font-size:.9rem}.legend-dot{display:inline-block;width:.55rem;height:.55rem;margin-right:.45rem;border-radius:50%;vertical-align:middle;background:var(--grey)}.legend-dot.ready{background:var(--green)}.legend-dot.refused{background:var(--red)}.legend-dot.failed{background:#8a1c1c}.trouble>p{margin:0;padding:.3rem 0}.trouble>p:first-of-type{border-top:0;padding-top:0}.catch{margin-top:1.4rem;padding:.2rem 0 .2rem 1.1rem;border-left:2px solid var(--amber)}.catch p{color:var(--ink);font-size:.95rem}.reporter-note{padding:1.8rem 0;border-bottom:1px solid var(--line);font-size:1.1rem;line-height:1.7;color:var(--ink)}.reporter-note b{display:block;margin-bottom:.6rem;font-size:.78rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2.5rem}.pair section{padding:0;border:0}.compact-line,.ready-row{display:block;padding:.35rem 0}details>summary{cursor:pointer;list-style:none}details>summary::-webkit-details-marker{display:none}details>summary::before{content:"+";display:inline-block;width:1.1rem;color:var(--faint);font-weight:500}details[open]>summary::before{content:"\2212"}div.ready-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:.6rem}div.ready-row>details{margin-left:.2rem;color:var(--faint);font-size:.85rem}.ready-row summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:.6rem}.ready-row input{position:relative;top:.12rem;width:.95rem;height:.95rem;margin:0;accent-color:var(--green)}code,pre,.ready-file{font-family:ui-monospace,"Cascadia Code","SF Mono",Consolas,monospace;font-size:.86em;overflow-wrap:anywhere}.ready-file{color:var(--ink)}.plain-rule{color:var(--muted);font-size:.88rem}.risk{color:var(--amber);font-size:.78rem;font-weight:600}.ready-detail{margin:.5rem 0 .3rem 1.1rem;color:var(--muted);font-size:.88rem}.rule-group{margin:0;padding:.35rem 0}.rule-group>summary{color:var(--ink)}pre{padding:.9rem 1rem;border:1px solid var(--line);border-radius:6px;background:#0f0f11;color:#d6d6db;font-size:.8rem;white-space:pre-wrap}.footer-links{display:flex;flex-wrap:wrap;gap:1.4rem;margin-top:2rem;color:var(--muted);font-size:.88rem}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:700px){header{padding-top:2.8rem}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.tile:nth-child(3){padding-left:0;border-left:0;border-top:1px solid var(--line)}.tile:nth-child(4){border-top:1px solid var(--line)}.pair{grid-template-columns:1fr;gap:2rem}}@media print{details>*{display:block!important}}`; /* :root{color-scheme:dark;--bg:#0a0a0b;--line:#1f1f23;--line2:#2a2a30;--ink:#ededef;--muted:#8b8b94;--faint:#5d5d66;--green:#3ecf8e;--red:#f2555a;--amber:#f5a524;--grey:#55555e}*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16.5px/1.65 "Inter","Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}a{color:var(--ink);text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}a:hover{text-decoration-color:var(--muted)}header,main{max-width:820px;margin:0 auto;padding-left:1.5rem;padding-right:1.5rem}header{padding-top:4.5rem;padding-bottom:2.5rem;border-bottom:1px solid var(--line)}h1{margin:0;font-size:clamp(1.9rem,4.6vw,2.7rem);line-height:1.15;font-weight:600;letter-spacing:-.025em}.subline{margin:.9rem 0 0;max-width:60ch;color:var(--muted);font-size:1.05rem}.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin:2.4rem 0 1.6rem;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.tile{padding:1.1rem 1rem 1.1rem 0;color:var(--muted);font-size:.85rem}.tile+.tile{padding-left:1.1rem;border-left:1px solid var(--line)}.tile b{display:block;margin-bottom:.1rem;color:var(--ink);font-size:2rem;line-height:1.2;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.tile:first-child b{color:var(--green)}.tile:nth-child(2) b{color:var(--red)}.verified{display:inline-flex;align-items:center;gap:.45rem;color:var(--green);font-size:.85rem;font-weight:600}header .verified+p{margin:.35rem 0 0;color:var(--muted);font-size:.92rem;max-width:70ch}main{padding-bottom:4rem}section,.pair{padding:2.4rem 0;border-bottom:1px solid var(--line)}.card,.reporter-note{margin:0}h2{margin:0 0 1rem;font-size:.78rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}h3{margin:0 0 .5rem;font-size:.78rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--amber)}p{margin:.5rem 0}.timeline-card>p{margin:0 0 .4rem;color:var(--muted);font-size:.92rem}.night-timeline{display:block;width:100%;height:auto;margin:.6rem 0 1.4rem}.night-timeline text{font-size:11px;fill:var(--faint);font-family:inherit}.night-timeline .axis{stroke:var(--line2);stroke-width:1.5}.night-timeline line{stroke:var(--line2)}.night-timeline .ready{fill:var(--green)}.night-timeline .refused{fill:var(--red)}.night-timeline .restart line{stroke:var(--amber);stroke-width:1.5;stroke-dasharray:2 3}.night-timeline .restart text{font-size:12px;font-weight:600;fill:var(--amber)}.night-timeline .idle{fill:#141417}.night-timeline .idle-label{font-size:11.5px;fill:var(--muted)}.outcome-bar{display:flex;gap:2px;height:8px;overflow:hidden;border-radius:4px;background:var(--line)}.outcome{font-size:0;color:transparent}.outcome.ready{background:var(--green)}.outcome.refused{background:var(--red)}.outcome.skipped{background:var(--grey)}.outcome.failed{background:#8a1c1c}.legend{display:flex;flex-wrap:wrap;gap:1.4rem;margin:.8rem 0 0;color:var(--muted);font-size:.9rem}.legend-dot{display:inline-block;width:.55rem;height:.55rem;margin-right:.45rem;border-radius:50%;vertical-align:middle;background:var(--grey)}.legend-dot.ready{background:var(--green)}.legend-dot.refused{background:var(--red)}.legend-dot.failed{background:#8a1c1c}.trouble>p{margin:0;padding:.75rem 0;border-top:1px solid var(--line)}.trouble>p:first-of-type{border-top:0;padding-top:0}.catch{margin-top:1.4rem;padding:.2rem 0 .2rem 1.1rem;border-left:2px solid var(--amber)}.catch p{color:var(--ink);font-size:.95rem}.reporter-note{padding:2.4rem 0;border-bottom:1px solid var(--line);font-size:1.1rem;line-height:1.7;color:var(--ink)}.reporter-note b{display:block;margin-bottom:.6rem;font-size:.78rem;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2.5rem}.pair section{padding:0;border:0}.compact-line,.ready-row{display:block;padding:.65rem 0;border-top:1px solid var(--line)}details>summary{cursor:pointer;list-style:none}details>summary::-webkit-details-marker{display:none}details>summary::before{content:"+";display:inline-block;width:1.1rem;color:var(--faint);font-weight:500}details[open]>summary::before{content:"\2212"}div.ready-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:.6rem}div.ready-row>details{flex-basis:100%;margin-left:1.6rem;color:var(--faint);font-size:.85rem}.ready-row summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:.6rem}.ready-row input{position:relative;top:.12rem;width:.95rem;height:.95rem;margin:0;accent-color:var(--green)}code,pre,.ready-file{font-family:ui-monospace,"Cascadia Code","SF Mono",Consolas,monospace;font-size:.86em;overflow-wrap:anywhere}.ready-file{color:var(--ink)}.plain-rule{color:var(--muted);font-size:.88rem}.risk{color:var(--amber);font-size:.78rem;font-weight:600}.ready-detail{margin:.5rem 0 .3rem 1.1rem;color:var(--muted);font-size:.88rem}.rule-group{margin:0;padding:.75rem 0;border-top:1px solid var(--line)}.rule-group>summary{color:var(--ink)}pre{padding:.9rem 1rem;border:1px solid var(--line);border-radius:6px;background:#0f0f11;color:#d6d6db;font-size:.8rem;white-space:pre-wrap}.footer-links{display:flex;flex-wrap:wrap;gap:1.4rem;margin-top:2rem;color:var(--muted);font-size:.88rem}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:700px){header{padding-top:2.8rem}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.tile:nth-child(3){padding-left:0;border-left:0;border-top:1px solid var(--line)}.tile:nth-child(4){border-top:1px solid var(--line)}.pair{grid-template-columns:1fr;gap:2rem}}@media print{details>*{display:block!important}}`; /*:root{--bg:#f6f4f0;--card:#fff;--line:#ebe6df;--ink:#1a1816;--muted:#6b645c;--green:#15a05a;--red:#e0453a;--amber:#e08a12;--grey:#a39a90;--night:#0b1026;--indigo:#2b2a7a}*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "Inter","Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}a{color:#3b3bb3;text-decoration:none;border-bottom:1px solid #3b3bb333}a:hover{border-bottom-color:#3b3bb3}header{position:relative;overflow:hidden;padding:3.2rem max(1.25rem,calc((100% - 1000px)/2)) 4.2rem;color:#fff;background:radial-gradient(1.5px 1.5px at 12% 22%,#fff9 50%,transparent 51%),radial-gradient(1px 1px at 28% 64%,#fff8 50%,transparent 51%),radial-gradient(1.5px 1.5px at 44% 14%,#fffa 50%,transparent 51%),radial-gradient(1px 1px at 61% 40%,#fff7 50%,transparent 51%),radial-gradient(1px 1px at 8% 80%,#fff6 50%,transparent 51%),radial-gradient(1.5px 1.5px at 36% 88%,#fff6 50%,transparent 51%),radial-gradient(1px 1px at 52% 70%,#fff5 50%,transparent 51%),radial-gradient(900px 520px at 100% 115%,#ffb86b 0%,#f9733d 22%,#c2416f 42%,transparent 70%),linear-gradient(160deg,#070a1c 0%,#151a4a 45%,#2b2a7a 75%,#5b2d7a 100%)}header::after{content:"";position:absolute;right:max(1.5rem,calc((100% - 1000px)/2));top:2.4rem;width:64px;height:64px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff7d6,#ffd166 55%,#f9a03f);box-shadow:0 0 40px 12px #ffb44f55}h1{position:relative;max-width:780px;margin:0;font-size:clamp(2.1rem,5.2vw,3.6rem);line-height:1.05;font-weight:800;letter-spacing:-.03em}.subline{position:relative;max-width:640px;margin:.9rem 0 0;font-size:1.12rem;color:#e4e2ff}.tiles{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.8rem;margin:1.8rem 0 1.2rem}.tile{padding:1rem 1.1rem;border:1px solid #ffffff2e;border-radius:16px;background:#ffffff14;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font-size:.82rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#d9d7f5}.tile b{display:block;margin-bottom:.15rem;font-size:2.3rem;line-height:1.1;font-weight:800;letter-spacing:-.02em;text-transform:none;color:#fff}.tile:first-child b{color:#7ff0b0}.tile:nth-child(2) b{color:#ffb4ad}.verified{display:inline-flex;align-items:center;gap:.35rem;padding:.25rem .7rem;border-radius:999px;background:#15a05a;color:#fff;font-size:.8rem;font-weight:700;letter-spacing:.02em}header .verified+p{position:relative;margin:.55rem 0 0;max-width:760px;font-size:.95rem;color:#e9e7ff}main{max-width:1000px;margin:-2.4rem auto 0;padding:0 1.25rem 3rem;position:relative}h2{margin:0 0 .8rem;font-size:1.2rem;font-weight:750;letter-spacing:-.01em}h3{margin:0 0 .4rem;font-size:.8rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#b45309}p{margin:.45rem 0}.card,.reporter-note{margin:1.1rem 0;padding:1.5rem 1.6rem;border:1px solid var(--line);border-radius:20px;background:var(--card);box-shadow:0 1px 2px #1a18160a,0 10px 30px #1a18160d}.timeline-card>p{margin:0 0 .6rem;color:var(--muted);font-size:.92rem}.night-timeline{display:block;width:100%;height:auto;margin:.4rem 0 1rem}.night-timeline text{font-size:11px;fill:#8a8178;font-family:inherit}.night-timeline .axis{stroke:#d8d1c8;stroke-width:2}.night-timeline line{stroke:#d8d1c8}.night-timeline .ready{fill:var(--green)}.night-timeline .refused{fill:var(--red)}.night-timeline .timeline-dot{stroke:#fff;stroke-width:1.5}.night-timeline .restart line{stroke:var(--amber);stroke-width:2.5;stroke-dasharray:3 3}.night-timeline .restart text{font-size:12.5px;font-weight:700;fill:#b45309}.night-timeline .idle{fill:#f1ede7}.night-timeline .idle-label{font-size:12px;fill:#8a8178;font-style:italic}.outcome-bar{display:flex;gap:3px;min-height:2.4rem;overflow:hidden;border-radius:12px;background:#efebe5}.outcome{display:flex;align-items:center;justify-content:center;min-width:2.4rem;color:#fff;font-weight:800;font-size:.95rem}.outcome.ready{background:linear-gradient(180deg,#1fb36a,#138a4d)}.outcome.refused{background:linear-gradient(180deg,#ef5a4f,#c9372d)}.outcome.skipped{background:linear-gradient(180deg,#b3aaa0,#91887e)}.outcome.failed{background:#7f1d1d}.legend{display:flex;flex-wrap:wrap;gap:1.2rem;margin:.75rem 0 0;color:var(--muted);font-size:.92rem}.legend-dot{display:inline-block;width:.7rem;height:.7rem;margin-right:.4rem;border-radius:50%;vertical-align:middle;background:var(--grey)}.legend-dot.ready{background:var(--green)}.legend-dot.refused{background:var(--red)}.legend-dot.failed{background:#7f1d1d}.trouble{position:relative;border-top:0;background:linear-gradient(180deg,#fff7f5 0%,#fff 120px)}.trouble::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;border-radius:20px 20px 0 0;background:linear-gradient(90deg,#e0453a,#e08a12)}.trouble>p{padding:.55rem .8rem;margin:.4rem 0;border-radius:12px;background:#faf7f3;border:1px solid #f1ebe3}.catch{margin-top:1rem;padding:1.1rem 1.2rem;border-radius:16px;border:1px solid #fcd9a8;background:linear-gradient(135deg,#fff8ec,#fff1dc)}.catch p{margin:.5rem 0;font-size:.95rem}.reporter-note{position:relative;padding-left:3.6rem;font:italic 1.12rem/1.6 Georgia,"Iowan Old Style","Times New Roman",serif;color:#3a342e;background:linear-gradient(135deg,#fff,#fbf8f4)}.reporter-note::before{content:"\\201C";position:absolute;left:1.1rem;top:.35rem;font-size:3.6rem;line-height:1;color:#f97316}.reporter-note b{font-style:normal;font-family:"Inter","Segoe UI",system-ui,sans-serif;font-size:.8rem;letter-spacing:.08em;text-transform:uppercase;color:#c2410c}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.1rem}.pair .card{margin:0}.compact-line,.ready-row{display:block;padding:.6rem .4rem;border-top:1px solid #f0ebe4;border-radius:10px}.ready-row:hover,.compact-line:hover{background:#faf7f3}details>summary{cursor:pointer;list-style:none}details>summary::-webkit-details-marker{display:none}details>summary::before{content:"›";display:inline-block;width:1rem;color:#a39a90;font-weight:800;transition:transform .15s}details[open]>summary::before{transform:rotate(90deg)}.ready-row summary,.ready-row>input{vertical-align:middle}.ready-row summary{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem}.ready-row input{width:1rem;height:1rem;margin:0;accent-color:var(--green)}.ready-file,code{font-family:ui-monospace,"Cascadia Code",SFMono-Regular,Consolas,monospace;font-size:.86em;overflow-wrap:anywhere}.ready-file{padding:.12rem .45rem;border-radius:6px;background:#f3efe9;color:#2a2622}.plain-rule{color:var(--muted);font-size:.88rem}.risk{display:inline-block;padding:.12rem .55rem;border-radius:999px;background:#fff1d6;color:#92400e;font-size:.76rem;font-weight:700}.ready-detail{margin:.4rem 0 .2rem 1.6rem;padding:.7rem .9rem;border-radius:12px;background:#faf7f3;font-size:.9rem}.rule-group{margin:.8rem 0;padding:.7rem .9rem;border:1px solid #f0ebe4;border-radius:14px;background:#fcfbf9}.rule-group>summary{font-weight:650}pre{padding:.8rem 1rem;border-radius:10px;background:#1c1a2e;color:#f4f1ff;font-size:.82rem;white-space:pre-wrap;overflow-wrap:anywhere}.footer-links{display:flex;flex-wrap:wrap;gap:1.2rem;margin-top:2rem;padding-top:1.2rem;border-top:1px solid var(--line);font-size:.9rem;color:var(--muted)}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media(max-width:700px){header{padding:2.2rem 1.1rem 2.2rem}header::after{width:44px;height:44px;top:1.4rem;right:1.1rem}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.tile b{font-size:1.9rem}.pair{grid-template-columns:1fr}.card,.reporter-note{padding:1.2rem}.reporter-note{padding-left:3rem}main{padding:0 .8rem 2rem}}@media print{header{-webkit-print-color-adjust:exact;print-color-adjust:exact}details>*{display:block!important}}div.ready-row{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem}div.ready-row>details{flex-basis:100%;margin-left:1.5rem;font-size:.85rem;color:var(--muted)}div.ready-row>details[open]{color:inherit}`;

*/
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
