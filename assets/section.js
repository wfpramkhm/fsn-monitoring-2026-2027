/* Section pages 1 to 4: data from 'Data (long)', 'Series' and 'Upstream weekly'. */
(function () {
  "use strict";
  const F = window.FSN, M = F.M, $ = F.$, esc = F.esc, L = F.LEVELS;
  F.page("1");
  if (!M) { document.querySelector("main").innerHTML = "<div class='card'><h2>No monitoring data yet</h2><p class='note'>Run monitor.py (or fsn_pipeline.py with the indicator template) to create data/monitor_data.js.</p></div>"; return; }

  M.indicators = F.sortIndicators(M.indicators);   // order from indicator_order.csv
  const IND = Object.fromEntries(M.indicators.map(d => [d.id, d]));
  const IDX = new Map();
  for (const r of M.rows) IDX.set(`${r.i}|${r.id}|${r.gt}|${r.g}`, r);
  const nat = (i, id) => IDX.get(`${i}|${id}|national|KH`) || M.rows.find(r => r.i === i && r.id === id && r.gt === "national") || null;
  const provRows = (i, id) => M.rows.filter(r => r.i === i && r.id === id && r.gt === "province");
  const hasProv = id => M.rows.some(r => r.id === id && r.gt === "province");
  const S = { sec: "1", issue: F.defaultIssue(), ind: null, sim: F.showSim(), mapMode: "geo" };
  const visible = r => r && (S.sim || !r.sim);
  const lv = r => (visible(r) ? r.lvl : null);
  const vv = r => (visible(r) ? r.v : null);

  const SERIES_LABEL = { "": "Monthly value", _lta: "Long-term average", _lta1: "Average, reference 1", _lta2: "Average, reference 2", _ly: "Last year", _ts: "10 Tonle Sap provinces",
    _agri: "Agricultural wage", _nonagri: "Non-agricultural wage", _china: "China (Xiaowan, Nuozhadu)", _gas: "Gasoline", _gas_lta1: "Gasoline, reference 1", _gas_lta2: "Gasoline, reference 2" };
  const SCOL = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get("s") && "1234".includes(h.get("s"))) S.sec = h.get("s");
    if (h.get("issue") && M.issues.includes(h.get("issue"))) S.issue = h.get("issue");
    const i = h.get("i");
    S.ind = i && IND[i] && IND[i].section === S.sec ? i : null;
  }
  function writeHash() { history.replaceState(null, "", `#s=${S.sec}&issue=${S.issue}${S.ind ? "&i=" + S.ind : ""}`); }
  const secInds = () => M.indicators.filter(d => d.section === S.sec);
  const shortVal = r => {
    if (!r || !visible(r)) return r && r.sim ? "hidden" : "n/a";
    return r.val || (r.v !== null ? F.fmtNum(r.v) : "n/a");
  };

  // ------------------------------------------------------------ header + controls
  function renderHead() {
    const s = M.sections[S.sec];
    F.setActive(S.sec);
    document.title = `${S.sec} ${s.title}, Cambodia Food Security Monitor`;
    $("secEyebrow").textContent = `Section ${S.sec}, ${secInds().length} indicators`;
    $("secTitle").textContent = s.title;
    $("secSub").textContent = s.sub + ". Source: Indicators and Data Template, sheet Data (long).";
    const sel = $("issueSel");
    if (!sel.options.length) {
      M.issues.forEach(i => sel.add(new Option(F.issueLabel(i) + " issue", i)));
      sel.onchange = () => { S.issue = sel.value; F.store.set("issue", S.issue); render(); };
      $("simChk").checked = S.sim;
      $("simChk").onchange = e => { S.sim = e.target.checked; F.store.set(F.simKey(), S.sim); render(); };
      if (((F.M && F.M.simMode) === "remove") || !(F.M && F.M.rows.some(r => r.sim))) $("simChk").closest("label").hidden = true;
      $("printBtn").onclick = () => print();
    }
    sel.value = S.issue;
    const rs = secInds().map(d => nat(S.issue, d.id)).filter(Boolean);
    const sim = rs.filter(r => r.sim).length;
    const b = $("simBanner");
    if (sim) {
      b.hidden = false;
      b.innerHTML = `<b>${sim} of ${rs.length}</b> national values in this section for the ${F.issueLabel(S.issue)} issue are <b>simulated placeholders</b> until the real series are loaded. ` +
        (S.sim ? "They are shown with a hatched pattern and marked \"simulated\"." : "They are hidden. Tick \"Show simulated placeholders\" to see them.");
    } else b.hidden = true;
  }

  // ------------------------------------------------------------ hero
  function renderHero() {
    const inds = secInds(), rs = inds.map(d => ({ d, r: nat(S.issue, d.id) }));
    const counts = [0, 0, 0, 0, 0]; let ctx = 0, none = 0;
    rs.forEach(({ r }) => { const l = lv(r); if (l !== null && l !== undefined) counts[l]++; else if (r && visible(r) && /context|no level/i.test(r.lab || "")) ctx++; else none++; });
    const total = counts.reduce((a, b) => a + b, 0);
    $("mixTitle").textContent = `Levels in the ${F.issueLabel(S.issue)} issue`;
    $("mixNote").textContent = `${total} indicators with a level, ${ctx} context, ${none} without a value${S.sim ? "" : " (simulated hidden)"}.`;
    $("mix").innerHTML = total ? `<div class="mix">${counts.map((c, i) => c ? `<div style="flex:${c};background:${F.lvlColor(i)};color:${F.lvlInk(i)}" title="${c} at ${L[i]}">${c}</div>` : "").join("")}</div>` : `<p class="note">No levels for this issue.</p>`;
    $("mixKey").innerHTML = L.map((s, i) => `<span><i class="sw" style="background:${F.lvlColor(i)}"></i>${s} (${counts[i]})</span>`).join("");
    const worst = rs.filter(x => lv(x.r) !== null && lv(x.r) !== undefined).sort((a, b) => lv(b.r) - lv(a.r));
    $("headline").innerHTML = worst.length && lv(worst[0].r) >= 2
      ? `Highest: <b>${esc(worst[0].d.name)}</b> at ${L[lv(worst[0].r)]}${worst.filter(x => lv(x.r) >= 2).length > 1 ? `, and ${worst.filter(x => lv(x.r) >= 2).length - 1} more at Alert or worse` : ""}.`
      : `No indicator at Alert or worse.`;
    const dec = rs.filter(x => x.r && x.r.fin && visible(x.r));
    $("decisions").innerHTML = dec.length ? dec.map(({ d, r }) => `<div class="dec" data-id="${d.id}" tabindex="0"><div><b>${d.id}</b> ${esc(d.name)}</div>` +
      `<div class="dec-l">${r.sug && r.sug !== r.fin ? `<span class="was">${esc(r.sug)}</span> → ` : ""}${F.pill(r.lvl, r.fin)}</div>${r.why ? `<div class="why">${esc(r.why)}</div>` : ""}</div>`).join("")
      : `<div class="none">None in this issue: all levels are the suggested ones.</div>`;
    $("decisions").querySelectorAll(".dec").forEach(n => { n.onclick = () => select(n.dataset.id); });
    const pv = inds.filter(d => hasProv(d.id)).map(d => {
      const pr = provRows(S.issue, d.id).filter(visible);
      return { d, n: pr.filter(r => r.lvl !== null && r.lvl >= 2).length, tot: pr.filter(r => r.v !== null).length };
    });
    $("provSummary").innerHTML = pv.length ? pv.map(x => `<div class="prow" data-id="${x.d.id}" tabindex="0"><span><b>${x.d.id}</b> ${esc(x.d.name)}</span><span class="pn">${x.tot ? `${x.n}<small> / ${x.tot}</small>` : "n/a"}</span></div>`).join("")
      : `<div class="none">No indicator in this section is reported by province.</div>`;
    $("provSummary").querySelectorAll(".prow").forEach(n => { n.onclick = () => select(n.dataset.id); });
  }

  // ------------------------------------------------------------ timeline grid
  function renderTimeline() {
    $("tlLegend").innerHTML = F.levelLegend(`<span><i class="box" style="background:var(--stc)"></i>Context</span>`);
    let h = `<table class="tl"><tr><th class="rowh"></th>${M.issues.map(i => `<th class="${i === S.issue ? "sel" : ""}" data-issue="${i}">${F.issueLabel(i).replace(" 20", " ’")}</th>`).join("")}</tr>`;
    let grp = null;
    for (const d of secInds()) {
      if (d.group !== grp) { grp = d.group; h += `<tr class="grp"><th colspan="${M.issues.length + 1}">${esc(grp)}</th></tr>`; }
      h += `<tr class="${d.id === S.ind ? "on" : ""}"><th class="rowh" data-id="${d.id}" title="${esc(d.name)}"><span class="tid">${d.id}</span> ${esc(d.name.length > 46 ? d.name.slice(0, 45) + "…" : d.name)}</th>`;
      for (const i of M.issues) {
        const r = nat(i, d.id);
        const l = lv(r), ctx = r && visible(r) && l === null && /context|no level/i.test(r.lab || "") && r.v !== null;
        const bg = l !== null && l !== undefined ? F.lvlColor(l) : ctx ? "var(--stc)" : "transparent";
        const cls = ["c", r && r.sim && visible(r) ? "sim" : "", i === S.issue ? "cur" : "", !r || (l === null && !ctx) ? "empty" : ""].join(" ");
        const tt = r ? `${d.id} ${F.issueLabel(i)}: ${visible(r) ? (r.val || "no value") : "simulated (hidden)"}${r.lab ? ", " + r.lab : ""}${r.fin ? " (analysts)" : ""}${r.sim ? ", simulated" : ""}${r.st ? ", " + r.st : ""}` : "";
        h += `<td class="${cls}" data-id="${d.id}" data-issue="${i}" title="${esc(tt)}"><span style="background:${bg}">${r && r.fin && visible(r) ? "<i class=\"dot\"></i>" : ""}</span></td>`;
      }
      h += `</tr>`;
    }
    $("timeline").innerHTML = h + "</table>";
    $("timeline").querySelectorAll("td[data-id]").forEach(td => td.onclick = () => { S.issue = td.dataset.issue; F.store.set("issue", S.issue); S.ind = td.dataset.id; render(); scrollDetail(); });
    $("timeline").querySelectorAll("th[data-id]").forEach(th => th.onclick = () => select(th.dataset.id));
    $("timeline").querySelectorAll("th[data-issue]").forEach(th => th.onclick = () => { S.issue = th.dataset.issue; F.store.set("issue", S.issue); render(); });
  }

  // ------------------------------------------------------------ cards
  function renderBoard() {
    const host = $("board"); host.innerHTML = "";
    const groups = [...new Set(secInds().map(d => d.group))];
    for (const g of groups) {
      const sec = document.createElement("div"); sec.className = "grp-block";
      sec.innerHTML = `<h2 class="grp-h">${esc(g)}</h2>`;
      const grid = document.createElement("div"); grid.className = "cards";
      for (const d of secInds().filter(x => x.group === g)) {
        const r = nat(S.issue, d.id), card = document.createElement("div");
        card.className = "mcard" + (d.id === S.ind ? " active" : "") + (r && r.sim && visible(r) ? " is-sim" : "");
        card.tabIndex = 0; card.setAttribute("role", "button");
        const chips = [];
        if (r && r.fin && visible(r)) chips.push(`<span class="chip an" title="${esc(r.why || "Level set by the analysts")}">Analysts</span>`);
        if (r && r.sim) chips.push(`<span class="chip sim">Simulated</span>`);
        if (d.flag && d.flag !== "none") chips.push(`<span class="chip">${esc(d.flag)}</span>`);
        card.innerHTML = `<div class="mc-top"><span class="tid">${d.id}</span>${chips.join("")}</div><div class="mc-name">${esc(d.name)}</div>` +
          `<div class="mc-val">${esc(shortVal(r))}</div>` +
          `<div class="mc-foot">${F.pill(lv(r), r ? (visible(r) ? r.lab : "Hidden") : "No row")}<span class="spark"></span></div>` +
          `<div class="mc-st">${r ? esc([r.per, r.st].filter(Boolean).join(", ")) : ""}</div>`;
        F.sparkline(card.querySelector(".spark"), M.issues.map(i => vv(nat(i, d.id))), M.issues.map(i => lv(nat(i, d.id))));
        card.onclick = () => select(d.id);
        card.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(d.id); } };
        grid.appendChild(card);
      }
      sec.appendChild(grid); host.appendChild(sec);
    }
  }

  // ------------------------------------------------------------ detail
  function select(id) { S.ind = id; render(); scrollDetail(); }
  function scrollDetail() { $("detail").scrollIntoView({ behavior: "smooth", block: "start" }); }

  function renderDetail() {
    const d = IND[S.ind], r = nat(S.issue, d.id);
    const val = shortVal(r);
    $("dHead").innerHTML = `<div><div class="eyebrow">${d.id}, ${esc(d.group)}</div><div class="ttl">${esc(d.name)}</div><div class="sm">${esc(d.unit || "")}${d.stage ? ", stage: " + esc(d.stage) : ""}</div></div>` +
      `<div class="dh-r"><div class="big ${val.length > 14 ? "long" : ""}">${esc(val)}</div><div>${F.pill(lv(r), r ? (visible(r) ? r.lab : "Hidden") : "No row")}${r && r.fin && visible(r) ? ` <span class="chip an">Analysts</span>` : ""}${r && r.sim ? ` <span class="chip sim">Simulated</span>` : ""}</div></div>`;
    // level explanation
    let lvh = "";
    if (r && visible(r)) {
      if (r.fin) lvh = `<div class="lvbox"><div class="lvrow"><span>Suggested level (column S)</span><span>${F.pill(r.sug && L.includes(r.sug) ? L.indexOf(r.sug) : null, r.sug || "none")}</span></div>` +
        `<div class="lvrow"><span>Analysts' level (column T)</span><span>${F.pill(r.lvl, r.fin)}</span></div>` + (r.why ? `<div class="why">${esc(r.why)}</div>` : `<div class="why muted">No reason given in column U.</div>`) + `</div>`;
      else if (r.sug) lvh = `<div class="lvbox"><div class="lvrow"><span>Suggested level (column S), accepted</span><span>${F.pill(r.lvl, r.sug)}</span></div></div>`;
    }
    if (d.edges) lvh += bandScale(d, r);
    $("dLevel").innerHTML = lvh;
    const f = r ? [["Value (column H)", r.val], ["Number used (column I)", r.v !== null ? F.fmtNum(r.v, 3) : null], ["Second number (MoM / YoY)", r.v2 !== null ? F.fmtNum(r.v2, 3) : null],
      ["Reference period", r.per], ["Compared with", r.cmp], ["Previous value", r.pv], ["Change", r.chg !== null ? F.fmtNum(r.chg, 2) + (r.moe !== null ? ` (margin ±${F.fmtNum(r.moe, 2)}, ${r.sig === "yes" ? "significant" : "not significant"})` : "") : null],
      ["n", r.n !== null ? F.fmtNum(r.n, 0) : null], ["Data status", r.st], ["Data cut-off", r.cut], ["Simulated", r.sim ? "Yes: placeholder until the real series is loaded" : "No"], ["Note", r.note]] : [];
    $("dFacts").innerHTML = f.filter(x => x[1]).map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join("") || `<dt>Value</dt><dd>No row for this issue.</dd>`;
    const meth = [["How it is calculated", d.how], ["Unit, geography", d.unit], ["Comparator", d.comparator], ["Source", d.source], ["Frequency, lag", d.freq],
      ["Bands", d.edges ? L.map(s => `${s}: ${d[s] || ""}`).join("; ") : d.Normal], ["Metric used for the level", [d.metric, d.metric2].filter(Boolean).join("; second metric: ")],
      ["Hotspot flag", d.hotspot], ["Notes", d.notes], ["Bulletin source line", d.source_line]].filter(x => x[1]);
    $("dMethod").innerHTML = `<summary>Definition and method</summary><dl>${meth.map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join("")}</dl>`;

    // issue chart
    const rows = M.issues.map(i => nat(i, d.id));
    $("cIssueTitle").textContent = `Issue by issue${d.metric ? ": " + d.metric : ""}`;
    $("cIssueLegend").innerHTML = `<span><i class="box" style="background:var(--text-secondary)"></i>Filled dot: observed</span><span><i class="box" style="border:2px solid var(--text-secondary);background:transparent"></i>Hollow dot: simulated</span>` + (d.edges ? `<span>Background: status bands</span>` : "");
    F.lineChart($("cIssue"), {
      labels: M.issues.map(F.issueLabel), height: 230, aria: `${d.name} by issue`,
      series: [{ name: d.id, color: "var(--text-primary)", values: rows.map(vv), hollow: rows.map(x => x && x.sim), levels: rows.map(lv) }],
      bands: d.edges ? { edges: d.edges } : null, tipTitle: k => `${F.issueLabel(M.issues[k])} issue${rows[k] && rows[k].per ? ", " + rows[k].per : ""}`,
    });
    const w2 = $("cIssue2wrap"); w2.innerHTML = "";
    if (rows.some(x => x && x.v2 !== null)) {
      w2.innerHTML = `<h3>${esc(d.metric2 || "Second metric")}</h3><div id="cIssue2"></div>`;
      F.lineChart($("cIssue2"), { labels: M.issues.map(F.issueLabel), height: 180, series: [{ name: d.metric2 || "second metric", color: "var(--s1)", values: rows.map(x => (visible(x) ? x.v2 : null)), hollow: rows.map(x => x && x.sim) }], bands: d.edges2 ? { edges: d.edges2 } : null });
    }
    renderSeries(d);
    renderWeekly(d);
    renderProvinces(d);
  }

  function bandScale(d, r) {
    const e = d.edges, down = e[0] > e[3], v = r && visible(r) ? r.v : null;
    const lab = (x, i) => down ? `≤ ${F.fmtNum(x)}` : `≥ ${F.fmtNum(x)}`;
    return `<div class="bscale">${L.map((s, i) => `<div class="bs ${r && lv(r) === i ? "on" : ""}" style="background:${F.lvlColor(i)};color:${F.lvlInk(i)}"><b>${s}</b><span>${i === 0 ? (down ? `> ${F.fmtNum(e[0])}` : `< ${F.fmtNum(e[0])}`) : lab(e[i - 1], i)}</span></div>`).join("")}</div>` +
      `<p class="note">Bands for ${esc(d.metric || "the value")}${v !== null ? `: this issue ${F.fmtNum(v)}` : ""}${d.edges2 ? `; a second metric (${esc(d.metric2)}) can raise the level` : ""}.</p>`;
  }

  function renderSeries(d) {
    const host = $("cSeriesWrap"); host.innerHTML = "";
    const keys = [...new Set(M.series.filter(s => s.k === d.id || s.k.startsWith(d.id + "_")).map(s => s.k))];
    if (!keys.length) return;
    const main = M.series.filter(s => s.k === d.id);
    const months = [...new Set(main.map(s => s.m))].sort();
    if (!months.length) return;
    const series = keys.map((k, j) => {
      const suf = k.slice(d.id.length), isRef = /_lta|_ly/.test(suf);
      const byM = {};
      M.series.filter(s => s.k === k).forEach(s => { byM[isRef ? s.m.slice(5) : s.m] = s; });
      const vals = months.map(m => { const s = isRef ? byM[m.slice(5)] : byM[m]; return s && (S.sim || s.kind !== "simulated") ? s.v : null; });
      const hol = months.map(m => { const s = byM[m]; return s && s.kind && s.kind !== "real"; });
      return { name: SERIES_LABEL[suf] || suf.replace(/_/g, " ").trim(), color: suf === "" ? "var(--text-primary)" : isRef ? "var(--text-secondary)" : SCOL[j % 5], dash: isRef ? "5 4" : null, values: vals, hollow: suf === "" ? hol : null, points: !isRef, width: suf === "" ? 2.5 : 1.75 };
    });
    const unit = main[0] && main[0].unit ? main[0].unit : "";
    const src = main.find(s => s.src) ? main.find(s => s.src).src : "";
    host.innerHTML = `<h3>Monthly history (sheet Series)</h3><p class="note">${esc(unit)}${src ? ". Source: " + esc(src) : ""}. Hollow dots are estimated or simulated months; dashed lines are reference averages.</p><div class="legend" id="cSerLeg"></div><div id="cSer"></div>`;
    $("cSerLeg").innerHTML = series.map(s => `<span><i style="background:${s.color}${s.dash ? ";background:repeating-linear-gradient(90deg," + s.color + " 0 4px,transparent 4px 7px)" : ""}"></i>${esc(s.name)}</span>`).join("");
    F.lineChart($("cSer"), { labels: months.map(m => F.issueLabel(m)), series, height: 230, aria: `${d.name}, monthly history`, zero: false,
      tipTitle: i => { const s = main.find(x => x.m === months[i]); return F.issueLabel(months[i]) + (s && s.kind ? `, ${s.kind}` : ""); } });
  }

  function renderWeekly(d) {
    const host = $("cWeeklyWrap"); host.innerHTML = "";
    if (!["1.5c", "1.5d"].includes(d.id) || !M.weekly.length) return;
    const w = M.weekly.filter(x => (d.id === "1.5c" ? x.tot !== null : x.rf !== null));
    if (!w.length) return;
    const labels = w.map(x => x.d.slice(5).replace("-", "/") + "/" + x.d.slice(2, 4));
    const series = d.id === "1.5c"
      ? [{ name: "All dams with data", color: "var(--s1)", values: w.map(x => x.tot), points: false }, { name: "China (Xiaowan, Nuozhadu)", color: "var(--s2)", values: w.map(x => x.cn), points: false }]
      : [{ name: "Reverse flow to date", color: "var(--s3)", values: w.map(x => x.rf), points: false }];
    host.innerHTML = `<h3>Weekly (sheet Upstream weekly)</h3><p class="note">${d.id === "1.5c" ? "Usable storage, km³. Source: Mekong Dam Monitor." : "Accumulated reverse flow into the Tonle Sap, km³. Source: MRC weekly reports."}</p><div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join("")}</div><div id="cWk"></div>`;
    F.lineChart($("cWk"), { labels, series, height: 210, zero: false, aria: "Weekly series" });
  }

  function renderProvinces(d) {
    const host = $("provWrap"); host.innerHTML = "";
    if (!hasProv(d.id)) { host.style.display = "none"; return; }
    host.style.display = "";
    const pr = provRows(S.issue, d.id);
    const by = Object.fromEntries(pr.map(r => [r.g, r]));
    const hasL = pr.some(r => lv(r) !== null && lv(r) !== undefined);
    const vals = pr.map(vv).filter(v => v !== null);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const Q = ["var(--q1)", "var(--q2)", "var(--q3)", "var(--q4)", "var(--q5)"];
    const qc = v => Math.min(4, Math.floor(((v - lo) / ((hi - lo) || 1)) * 5));
    const cells = {};
    for (const code of Object.keys(F.TILES)) {
      const r = by[code];
      if (!r) continue;
      const v = vv(r), l = lv(r);
      const fill = v === null ? null : hasL && l !== null && l !== undefined ? F.lvlColor(l) : Q[qc(v)];
      const ink = v === null ? null : hasL && l !== null && l !== undefined ? F.lvlInk(l) : qc(v) >= 2 ? "#ffffff" : "#0b0b0b";
      cells[code] = { fill, ink, hatch: r.sim && visible(r), label: v !== null ? F.fmtNum(v) : r.sim && !S.sim ? "sim." : "",
        tip: `<b>${esc(r.gn || F.provinceName(code))}</b><div class="r"><span>Value</span><span>${esc(visible(r) ? (r.val || F.fmtNum(r.v)) : "simulated (hidden)")}</span></div>` +
          (visible(r) && r.lab ? `<div class="r"><span>Level</span><span>${esc(r.lab)}${r.fin ? " (analysts)" : ""}</span></div>` : "") + (r.why ? `<div>${esc(r.why)}</div>` : "") + (r.sim ? `<div class="r"><span>Simulated</span><span>yes</span></div>` : "") };
    }
    const geo = !!window.FSN_GEO;
    host.innerHTML = `<div class="chart-head"><h3>By province, ${F.issueLabel(S.issue)} issue</h3>${geo ? `<div class="seg" id="mapSeg"><button type="button" data-m="geo" aria-pressed="${S.mapMode === "geo"}">Map</button><button type="button" data-m="tile" aria-pressed="${S.mapMode === "tile"}">Tile grid</button></div>` : ""}</div>` +
      `<div class="legend">${hasL ? F.levelLegend() : [0, 1, 2, 3, 4].map(i => `<span><i class="box" style="background:${Q[i]}"></i>${F.fmtNum(lo + (hi - lo) * i / 5)} to ${F.fmtNum(lo + (hi - lo) * (i + 1) / 5)}</span>`).join("")}<span><i class="box" style="background:repeating-linear-gradient(45deg,var(--nodata) 0 3px,var(--hatch) 3px 4px)"></i>Simulated or no value</span></div>` +
      `<div class="prov-grid"><div id="pMap"></div><div><h3>Ranking</h3><div id="pBars"></div></div></div>` +
      `<h3>Province levels over time</h3><p class="note">Rows sorted by the selected issue. Hatched = simulated.</p><div class="scroll" id="pHeat"></div>`;
    if (geo) host.querySelectorAll("#mapSeg button").forEach(b => b.onclick = () => { S.mapMode = b.dataset.m; renderProvinces(d); });
    F.provinceMap($("pMap"), cells, { mode: geo ? S.mapMode : "tile", aria: `${d.name} by province`, maxWidth: 640 });
    // ranked bars (zero-based, works for negative values such as SPI)
    const rk = pr.filter(r => vv(r) !== null).sort((a, b) => vv(b) - vv(a));
    const bh = $("pBars"); bh.innerHTML = "";
    if (!rk.length) { bh.innerHTML = `<p class="note">No values for this issue.</p>`; }
    else {
      const W = bh.clientWidth || 360, rh = 17, lw = 118, rw = 58, H = rk.length * rh + 4;
      const a = Math.min(0, ...rk.map(vv)), b = Math.max(0, ...rk.map(vv));
      const x = v => lw + ((W - lw - rw) * (v - a)) / ((b - a) || 1);
      const svg = F.el("svg", { width: W, height: H, role: "img", "aria-label": "Provinces ranked" }, bh);
      F.el("line", { x1: x(0), x2: x(0), y1: 0, y2: H, stroke: "var(--axis)" }, svg);
      rk.forEach((r, i) => {
        const y0 = i * rh + 2, v = vv(r), l = lv(r);
        const t = F.el("text", { x: lw - 6, y: y0 + 11, "text-anchor": "end", style: "fill:var(--text-primary);font-size:10.5px" }, svg); t.textContent = r.gn || F.provinceName(r.g);
        const x1 = Math.min(x(0), x(v)), w = Math.abs(x(v) - x(0));
        F.el("rect", { x: x1, y: y0 + 2, width: Math.max(w, 1), height: rh - 5, rx: 3, fill: hasL && l !== null && l !== undefined ? F.lvlColor(l) : "var(--q4)", opacity: r.sim ? 0.75 : 1 }, svg);
        const tv = F.el("text", { x: W - 2, y: y0 + 11, "text-anchor": "end", class: "num", style: "fill:var(--text-primary);font-size:10.5px" }, svg); tv.textContent = F.fmtNum(v);
      });
    }
    // province x issue heat
    const provs = Object.keys(F.TILES).filter(c => M.rows.some(r => r.id === d.id && r.g === c))
      .sort((p, q) => (lv(by[q]) ?? -1) - (lv(by[p]) ?? -1) || (vv(by[q]) ?? -1e9) - (vv(by[p]) ?? -1e9));
    let h = `<table class="tl small"><tr><th class="rowh"></th>${M.issues.map(i => `<th class="${i === S.issue ? "sel" : ""}">${F.issueLabel(i).replace(" 20", " ’")}</th>`).join("")}</tr>`;
    for (const p of provs) {
      h += `<tr><th class="rowh">${esc(F.provinceName(p))}</th>`;
      for (const i of M.issues) {
        const r = IDX.get(`${i}|${d.id}|province|${p}`), l = lv(r), v = vv(r);
        const bg = l !== null && l !== undefined ? F.lvlColor(l) : v !== null && v !== undefined ? "var(--stc)" : "transparent";
        h += `<td class="c ${r && r.sim && visible(r) ? "sim" : ""} ${i === S.issue ? "cur" : ""} ${v === null || v === undefined ? "empty" : ""}" title="${esc(`${F.provinceName(p)}, ${F.issueLabel(i)}: ${r ? (visible(r) ? (r.val || "no value") : "simulated (hidden)") : "no row"}${r && r.lab ? ", " + r.lab : ""}`)}"><span style="background:${bg}"></span></td>`;
      }
      h += `</tr>`;
    }
    $("pHeat").innerHTML = h + "</table>";
  }

  function renderFoot() {
    $("foot").innerHTML = `Source: ${esc(M.source)} (sheets Complete Indicator List, Bands, Data (long), Series, Upstream weekly). Level shown = analysts' level (column T) where set, otherwise the suggested level (column S), recomputed from the bands when the cell is empty. ` +
      `Province maps use ${window.FSN_GEO ? "the province boundaries in data/boundaries.js" : "a schematic tile grid; add province boundaries with --boundaries for a real map"}. Built ${esc(M.generated)}.`;
  }

  function render() {
    if (!S.ind || !IND[S.ind] || IND[S.ind].section !== S.sec) {
      const rs = secInds().map(d => ({ d, l: lv(nat(S.issue, d.id)) })).sort((a, b) => (b.l ?? -1) - (a.l ?? -1));
      S.ind = rs.length ? rs[0].d.id : secInds()[0].id;
    }
    renderHead(); renderHero(); renderTimeline(); renderBoard(); renderDetail(); renderFoot(); writeHash();
  }
  readHash();
  addEventListener("hashchange", () => { const before = S.sec; readHash(); if (before !== S.sec) S.ind = null; readHash(); render(); });
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(renderDetail, 160); });
  render();
})();
