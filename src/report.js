function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeJson(value) {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

export function renderJson(result) {
  return `${JSON.stringify(result, null, 2)}\n`;
}

export function renderCsv(result) {
  const rows = [
    [
      "round",
      "group_id",
      "group_name",
      "participant_id",
      "participant_name"
    ]
  ];
  for (const round of result.rounds ?? []) {
    for (const group of round.groups) {
      if (group.members.length === 0) {
        rows.push([round.round, group.id, group.name, "", ""]);
      } else {
        for (const member of group.members) {
          rows.push([
            round.round,
            group.id,
            group.name,
            member.id,
            member.name
          ]);
        }
      }
    }
  }
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}

export function renderHtml(result, scenario) {
  const data = safeJson({ result, scenario });
  const title = escapeHtml(scenario.name);
  const status = escapeHtml(result.status);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${title} · RosterFair</title>
  <style>
    :root {
      --paper: #f3efe5;
      --ink: #20211f;
      --muted: #696b65;
      --line: #c9c3b7;
      --signal: #d85b34;
      --signal-dark: #7b2d17;
      --green: #2b725e;
      --white: #fffdf7;
      --shadow: 0 18px 60px rgba(34, 31, 25, 0.12);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: var(--ink);
      background:
        linear-gradient(rgba(91, 83, 68, .055) 1px, transparent 1px),
        linear-gradient(90deg, rgba(91, 83, 68, .055) 1px, transparent 1px),
        var(--paper);
      background-size: 24px 24px;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    button { font: inherit; }
    .shell { width: min(1180px, calc(100% - 32px)); margin: 32px auto 64px; }
    .masthead {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 28px;
      align-items: end;
      padding: 32px;
      border: 1px solid var(--ink);
      background: var(--white);
      box-shadow: var(--shadow);
    }
    .eyebrow {
      margin: 0 0 14px;
      color: var(--signal-dark);
      font: 800 12px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
      letter-spacing: .13em;
      text-transform: uppercase;
    }
    h1 { margin: 0; max-width: 760px; font-size: clamp(34px, 6vw, 72px); line-height: .96; letter-spacing: -.055em; }
    .lede { max-width: 720px; margin: 20px 0 0; color: var(--muted); font-size: 17px; line-height: 1.55; }
    .status {
      min-width: 132px;
      padding: 18px 20px;
      border: 1px solid var(--ink);
      text-align: center;
      background: ${result.status === "solved" ? "#dcebe2" : "#f3d7cf"};
      font: 800 13px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
      text-transform: uppercase;
      letter-spacing: .08em;
    }
    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; margin: 24px 0; }
    .toolbar button {
      border: 1px solid var(--ink);
      border-radius: 0;
      padding: 11px 15px;
      background: var(--white);
      color: var(--ink);
      cursor: pointer;
      box-shadow: 3px 3px 0 var(--ink);
    }
    .toolbar button:hover, .toolbar button[aria-pressed="true"] { background: var(--ink); color: var(--white); }
    .metrics { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--ink); border-right: 0; background: var(--white); }
    .metric { min-height: 112px; padding: 20px; border-right: 1px solid var(--ink); }
    .metric dt { color: var(--muted); font: 700 11px/1.3 ui-monospace, SFMono-Regular, Consolas, monospace; text-transform: uppercase; letter-spacing: .08em; }
    .metric dd { margin: 12px 0 0; font-size: 30px; font-weight: 850; letter-spacing: -.04em; }
    .section-head { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin: 40px 0 14px; }
    h2 { margin: 0; font-size: 24px; letter-spacing: -.03em; }
    .section-head p { margin: 0; color: var(--muted); font-size: 13px; }
    .groups { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    .group { border: 1px solid var(--ink); background: var(--white); min-height: 230px; }
    .group-head { display: flex; justify-content: space-between; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--ink); background: #e7e0d1; }
    .group-head strong { letter-spacing: -.02em; }
    .capacity { color: var(--muted); font: 12px/1.4 ui-monospace, SFMono-Regular, Consolas, monospace; }
    .members { list-style: none; padding: 10px; margin: 0; display: grid; gap: 8px; }
    .member { padding: 11px 12px; border-left: 4px solid var(--green); background: #f4f1e8; }
    .member strong { display: block; }
    .member code { color: var(--muted); font-size: 11px; }
    .ledger { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border: 1px solid var(--ink); background: var(--white); }
    .rule { padding: 15px 17px; border-bottom: 1px solid var(--line); }
    .rule:nth-child(odd) { border-right: 1px solid var(--line); }
    .rule code { color: var(--signal-dark); font-size: 12px; }
    .rule p { margin: 6px 0 0; color: var(--muted); font-size: 13px; }
    .diagnostics { border: 1px solid var(--signal-dark); background: #fff3ed; padding: 20px; }
    .diagnostics:empty { display: none; }
    .diagnostic + .diagnostic { margin-top: 14px; padding-top: 14px; border-top: 1px solid #ddb9aa; }
    .diagnostic code { color: var(--signal-dark); }
    footer { margin-top: 32px; color: var(--muted); font-size: 12px; text-align: right; }
    @media (max-width: 820px) {
      .masthead { grid-template-columns: 1fr; }
      .status { justify-self: start; }
      .metrics { grid-template-columns: repeat(2, 1fr); }
      .groups { grid-template-columns: 1fr; }
      .ledger { grid-template-columns: 1fr; }
      .rule:nth-child(odd) { border-right: 0; }
    }
    @media print {
      body { background: white; }
      .shell { width: 100%; margin: 0; }
      .masthead, .metrics, .group, .ledger { box-shadow: none; break-inside: avoid; }
      .toolbar { display: none; }
      .groups { grid-template-columns: repeat(3, 1fr); }
      footer { margin-top: 14px; }
    }
  </style>
</head>
<body>
  <main class="shell">
    <header class="masthead">
      <div>
        <p class="eyebrow">RosterFair assignment report</p>
        <h1>${title}</h1>
        <p class="lede">A deterministic assignment with hard-rule verification, weighted preferences, and repeat-pair accounting. This report is self-contained and makes no network requests.</p>
      </div>
      <div class="status">${status}</div>
    </header>

    <nav class="toolbar" aria-label="Report actions">
      <span id="round-buttons"></span>
      <button type="button" id="download">Download JSON</button>
      <button type="button" onclick="window.print()">Print</button>
    </nav>

    <dl class="metrics" id="metrics"></dl>

    <div class="section-head">
      <h2>Assignment</h2>
      <p id="round-note"></p>
    </div>
    <section class="groups" id="groups"></section>

    <div class="section-head">
      <h2>Rule ledger</h2>
      <p>Hard rules must pass; preferences contribute to the score.</p>
    </div>
    <section class="ledger" id="ledger"></section>

    <div class="section-head">
      <h2>Diagnostics</h2>
      <p>Actionable when no solution is available.</p>
    </div>
    <section class="diagnostics" id="diagnostics"></section>

    <footer>RosterFair ${escapeHtml(result.engine?.version ?? "")} · seed ${escapeHtml(result.scenario?.seed ?? scenario.seed)}</footer>
  </main>
  <script>
    const DATA = ${data};
    const result = DATA.result;
    const scenario = DATA.scenario;
    const byId = (id) => document.getElementById(id);
    const text = (tag, value, className) => {
      const node = document.createElement(tag);
      node.textContent = String(value);
      if (className) node.className = className;
      return node;
    };
    const formatScore = (value) => Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 3 });

    function metric(label, value) {
      const wrapper = document.createElement("div");
      wrapper.className = "metric";
      wrapper.append(text("dt", label), text("dd", value));
      return wrapper;
    }

    function renderRound(index) {
      const round = result.rounds?.[index];
      const metrics = byId("metrics");
      const groups = byId("groups");
      metrics.replaceChildren();
      groups.replaceChildren();
      if (!round) {
        metrics.append(
          metric("Status", result.status),
          metric("Completed rounds", result.completedRounds ?? 0),
          metric("Search nodes", result.metrics?.totalSearchNodes ?? 0),
          metric("Diagnostics", result.diagnostics?.length ?? 0)
        );
        byId("round-note").textContent = "No completed assignment";
        return;
      }
      metrics.append(
        metric("Round", round.round),
        metric("Soft score", formatScore(round.score.total)),
        metric("Repeat pairs", round.metrics.repeatedPairs),
        metric("Search nodes", round.metrics.searchNodes)
      );
      byId("round-note").textContent = "Seed " + round.seed;
      for (const group of round.groups) {
        const article = document.createElement("article");
        article.className = "group";
        const header = document.createElement("div");
        header.className = "group-head";
        header.append(
          text("strong", group.name),
          text("span", group.members.length + " / " + group.capacity, "capacity")
        );
        const list = document.createElement("ol");
        list.className = "members";
        for (const member of group.members) {
          const item = document.createElement("li");
          item.className = "member";
          item.append(text("strong", member.name), text("code", member.id));
          list.append(item);
        }
        article.append(header, list);
        groups.append(article);
      }
      document.querySelectorAll("[data-round]").forEach((button) => {
        button.setAttribute("aria-pressed", button.dataset.round === String(index));
      });
    }

    const roundButtons = byId("round-buttons");
    for (let index = 0; index < (result.rounds?.length ?? 0); index += 1) {
      const button = text("button", "Round " + (index + 1));
      button.type = "button";
      button.dataset.round = String(index);
      button.addEventListener("click", () => renderRound(index));
      roundButtons.append(button);
    }

    const ledger = byId("ledger");
    for (const rule of scenario.constraints) {
      const item = document.createElement("article");
      item.className = "rule";
      item.append(
        text("code", rule.id + " · " + rule.type),
        text("p", rule.hard ? "Hard rule" : "Preference weight " + rule.weight)
      );
      ledger.append(item);
    }
    if (scenario.constraints.length === 0) {
      ledger.append(text("article", "No explicit constraints.", "rule"));
    }

    const diagnostics = byId("diagnostics");
    for (const entry of result.diagnostics ?? []) {
      const item = document.createElement("article");
      item.className = "diagnostic";
      item.append(
        text("code", entry.code ?? "diagnostic"),
        text("p", entry.message ?? entry.summary ?? JSON.stringify(entry))
      );
      diagnostics.append(item);
    }

    byId("download").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(result, null, 2) + "\\n"], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "rosterfair-result.json";
      anchor.click();
      URL.revokeObjectURL(url);
    });
    renderRound(0);
  </script>
</body>
</html>
`;
}
