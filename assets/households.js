/* Cambodia Household Food Security Monitor
   Reads window.FSN_DATA (data/fsn_data.js) and window.FSN_GEO (data/boundaries.js).
   No external libraries: works from a local folder and on GitHub Pages. */
(function () {
  "use strict";
  const F = window.FSN;
  const D = window.FSN_DATA;
  const GEO = window.FSN_GEO || null;
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  if (!D || !D.rounds || !D.rounds.length) {
    document.querySelector("main").innerHTML = "<div class='card'><h2>No data yet</h2><p class='note'>Run fsn_pipeline.py to create data/fsn_data.js.</p></div>";
    return;
  }

  D.indicators = F.sortIndicators(D.indicators);   // order from indicator_order.csv

  // ------------------------------------------------------------------ lookups
  const ST = D.status;                                   // ["Normal","Watch","Alert","High","Very High"]
  const ST_ICON = ["✓", "!", "!!", "▲", "▲▲"];
  const IND = Object.fromEntries(D.indicators.map(d => [d.id, d]));
  const MEAS = D.measures;
  const ZONES = D.zones;
  const ZCOL = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];
  const Q = ["var(--q1)", "var(--q2)", "var(--q3)", "var(--q4)", "var(--q5)"];
  const DIMS = ["Ecozone", "Province", "IDPoor", "Priority card", "Head of household", "Main livelihood"];
  const IDX = new Map();                                 // r|m|dim|g -> row
  for (const v of D.values) IDX.set(`${v.r}|${v.m}|${v.dim}|${v.g}`, v);
  const get = (r, m, dim = "National", g = "Cambodia") => IDX.get(`${r}|${m}|${dim}|${g}`) || null;
  const groupsOf = (r, m, dim) => D.values.filter(v => v.r === r && v.m === m && v.dim === dim);
  const ctxOf = id => Object.keys(MEAS).filter(k => k.startsWith(id + "."));
  const ext = (m, r) => D.external.find(e => e.m === m && (e.r === r || !e.r)) || null;

  const S = { round: D.rounds[D.rounds.length - 1], ind: "5.10a", dim: "Ecozone", zones: false, mapMode: GEO ? "geo" : "tile", matrix: "Ecozone", sortCol: null, sortDir: -1, hl: null, colOrder: "template" };
  readHash();

  // ------------------------------------------------------------------ helpers
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function fmt(v, m) {
    if (v === null || v === undefined || Number.isNaN(v)) return "n/a";
    const t = MEAS[m] ? MEAS[m].type : "pct";
    if (t === "median") return Math.round(v).toLocaleString("en-US");
    if (t === "mean") return v.toFixed(1);
    return (v < 10 ? v.toFixed(1) : v.toFixed(1)) + "%";
  }
  const stColor = s => (s === null || s === undefined ? "var(--stc)" : `var(--st${s})`);
  const stInk = s => (s === null || s === undefined ? "#ffffff" : `var(--st${s}-ink)`);
  function pill(s, ind) {
    if (ind && ind.external) return `<span class="pill na">Other source</span>`;
    if (ind && !ind.status) return `<span class="pill ctx">Context only</span>`;
    if (s === null || s === undefined) return `<span class="pill na">Not published</span>`;
    return `<span class="pill" style="background:${stColor(s)};color:${stInk(s)}"><span class="ic">${ST_ICON[s]}</span>${ST[s]}</span>`;
  }
  function prevRound(r) { const i = D.rounds.indexOf(r); return i > 0 ? D.rounds[i - 1] : null; }
  function change(m, r, dim = "National", g = "Cambodia") {
    const p = prevRound(r); if (!p) return null;
    const a = get(r, m, dim, g), b = get(p, m, dim, g);
    if (!a || !b || a.v === null || b.v === null) return null;
    const d = a.v - b.v;
    const moe = a.se !== null && b.se !== null ? 1.96 * Math.sqrt(a.se * a.se + b.se * b.se) : null;
    return { d, moe, sig: moe !== null ? Math.abs(d) > moe : null, prev: p };
  }
  function deltaHtml(m, r) {
    const c = change(m, r);
    if (!c) return `<span class="delta">First round</span>`;
    const unit = MEAS[m].type === "pct" ? " pts" : "";
    const up = c.d > 0;
    const cls = c.sig ? (up ? "worse" : "better") : "";
    const word = c.sig ? "significant" : "within margin";
    return `<span class="delta ${cls}" title="Change since ${c.prev}; 95% margin of error ±${c.moe ? c.moe.toFixed(1) : "?"}">${up ? "▲" : "▼"} ${Math.abs(c.d).toFixed(1)}${unit} vs ${c.prev}, ${word}</span>`;
  }
  const tip = $("tip");
  function showTip(html, ev) {
    tip.innerHTML = html; tip.style.display = "block";
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function hideTip() { tip.style.display = "none"; }
  function nice(m) {                                     // axis top that is a whole number of round ticks
    if (!(m > 0)) return 1;
    const raw = m / 4, p = Math.pow(10, Math.floor(Math.log10(raw)));
    let step = 10 * p;
    for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= raw) { step = f * p; break; }
    return Math.ceil(m / step - 1e-9) * step;
  }
  function ticks(top) {
    const raw = top / 4, p = Math.pow(10, Math.floor(Math.log10(raw)));
    let step = 10 * p;
    for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= raw - 1e-9) { step = f * p; break; }
    const out = []; for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v * 100) / 100); return out;
  }
  const SHORT = { "5.1a": "Shock: drought, flood, pest", "5.14a": "Income decreased", "5.15a": "FIES 4+ (proxy)", "5.16a": "Food spending up a lot",
    "5.4a": "Poor + borderline FCS", "5.5a": "Low diversity", "5.6a": "Never vitamin A", "5.9a": "rCSI 19+", "5.10a": "LCS-EN crisis + emergency", "5.10b": "LCS-FS crisis + emergency", "5.17a": "Water access worse" };
  function mainValue(id, r) {
    const ind = IND[id];
    if (ind.external) {
      const e = ext(id, r) || ext(id + ".official", r);
      return e ? { v: e.v, st: null, ext: e } : null;
    }
    if (id === "5.15a") {                                  // official Rasch estimate replaces the proxy when supplied
      const e = ext("5.15a.official", r);
      const p = get(r, "5.15a");
      if (e) return { v: e.v, st: statusOf(e.v, ind.edges), official: true, n: p ? p.n : null };
    }
    const row = get(r, id);
    return row ? { v: row.v, st: row.st, n: row.n, se: row.se, raised: row.raised } : null;
  }
  function statusOf(v, edges) {
    if (v === null || v === undefined || !edges) return null;
    return edges.filter(e => v >= e).length;
  }

  // ------------------------------------------------------------------ hash state
  function readHash() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get("r") && D.rounds.includes(h.get("r"))) S.round = h.get("r");
    if (h.get("i") && IND[h.get("i")]) S.ind = h.get("i");
    if (h.get("d") && DIMS.includes(h.get("d"))) S.dim = h.get("d");
  }
  function writeHash() { history.replaceState(null, "", `#r=${S.round}&i=${S.ind}&d=${encodeURIComponent(S.dim)}`); }

  // ------------------------------------------------------------------ header + meta
  function renderRounds() {
    const host = $("rounds"); host.innerHTML = "";
    for (const r of D.rounds) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = F.roundLabel(r); b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", r === S.round);
      b.title = D.info[r] ? D.info[r].dates : r;
      b.onclick = () => { S.round = r; renderAll(); };
      host.appendChild(b);
    }
  }
  function renderMeta() {
    const i = D.info[S.round] || {};
    const w = i.weighted ? `<span class="badge">Weighted</span>` : `<span class="badge warn" title="The template asks for weights by province and phone-ownership strata. Add a 'weight' column to the dataset to apply them.">! Unweighted</span>`;
    $("meta").innerHTML = `<span>Round <b>${S.round}</b>, <b>${esc(F.issueLabel(F.roundIssue(S.round)))}</b> issue</span><span>Interviews <b>${esc(i.dates || "")}</b></span>` +
      `<span><b>${(i.n || 0).toLocaleString()}</b> households (phone survey)</span>${w}` +
      `<span class="badge" title="Groups with fewer interviews are not published">Groups shown if n ≥ ${D.settings.min_n}</span>` +
      `<span>Updated ${esc(D.generated)}</span>`;
  }

  // ------------------------------------------------------------------ hero
  function renderHero() {
    const stat = D.indicators.filter(d => d.status && !d.external);
    const counts = [0, 0, 0, 0, 0]; let na = 0;
    for (const d of stat) { const mv = mainValue(d.id, S.round); (mv && mv.st !== null && mv.st !== undefined) ? counts[mv.st]++ : na++; }
    $("heroNote").textContent = `${stat.length} household indicators with status bands. Each block is one indicator, coloured by its national status.`;
    const mix = document.createElement("div"); mix.className = "mix";
    counts.forEach((c, s) => {
      if (!c) return;
      const b = document.createElement("div");
      b.style.flex = c; b.style.background = stColor(s); b.style.color = stInk(s);
      b.textContent = c; b.title = `${c} indicator${c > 1 ? "s" : ""} at ${ST[s]}`;
      mix.appendChild(b);
    });
    $("statusMix").innerHTML = ""; $("statusMix").appendChild(mix);
    $("statusKey").innerHTML = ST.map((s, i) => `<span><i class="sw" style="background:${stColor(i)}"></i>${s} (${counts[i]})</span>`).join("") +
      (na ? `<span><i class="sw" style="border:1px dashed var(--axis)"></i>No data (${na})</span>` : "");

    const b0 = bulletin();
    $("headline").textContent = b0.slice(0, 2).join(" ");
    const ranked = stat.map(d => ({ d, mv: mainValue(d.id, S.round) })).filter(x => x.mv && x.mv.st !== null)
      .sort((a, b) => b.mv.st - a.mv.st || b.mv.v - a.mv.v).slice(0, 4);
    $("topList").innerHTML = ranked.map(x => `<div class="toprow" tabindex="0" data-id="${x.d.id}"><span class="nm">${esc(shortName(x.d))}</span><span class="vl">${fmt(x.mv.v, x.d.id)}</span><span>${pill(x.mv.st)}</span><span class="delta">${x.d.id}</span></div>`).join("");
    $("topList").querySelectorAll(".toprow").forEach(n => { n.onclick = () => select(n.dataset.id); n.onkeydown = e => { if (e.key === "Enter") select(n.dataset.id); }; });

    const hot = [];
    for (const z of ZONES) {
      const why = ["5.4a", "5.9a"].map(id => ({ id, r: get(S.round, id, "Ecozone", z) })).filter(x => x.r && x.r.st !== null && x.r.st >= 2);
      if (why.length) hot.push({ z, why });
    }
    $("hotList").innerHTML = hot.length ? hot.map(h => `<div class="hot"><span class="flag">IM6</span><span><b>${esc(h.z)}</b><br><span class="delta">${h.why.map(w => `${w.id} ${fmt(w.r.v, w.id)} (${ST[w.r.st]})`).join(", ")}</span></span></div>`).join("")
      : `<div class="none">No ecozone flagged this round.</div>`;
  }
  function shortName(d) {
    const m = MEAS[d.id]; return m ? m.label : d.name;
  }

  // ------------------------------------------------------------------ board
  function renderBoard() {
    const host = $("board"); host.innerHTML = "";
    const themes = [...new Set(D.indicators.map(d => d.theme))];
    for (const t of themes) {
      const card = document.createElement("div"); card.className = "theme";
      card.innerHTML = `<h2>${esc(t)}</h2>`;
      for (const d of D.indicators.filter(x => x.theme === t)) {
        const mv = mainValue(d.id, S.round);
        const row = document.createElement("div");
        row.className = "row" + (d.id === S.ind ? " active" : ""); row.tabIndex = 0;
        row.setAttribute("role", "button"); row.setAttribute("aria-label", `${d.id} ${d.name}`);
        const val = mv && mv.v !== null ? fmt(mv.v, d.id) : "n/a";
        const proxy = d.id === "5.15a" && !(mv && mv.official) ? `<span class="delta" title="Raw score 4 or more. Not the FAO Rasch estimate.">proxy</span>` : "";
        row.innerHTML = `<div><div class="id">${d.id}</div><div class="nm">${esc(shortName(d))}</div></div>` +
          `<div class="rt"><div class="vl">${val}</div>${proxy}</div>` +
          `<div class="sub">${pill(mv ? mv.st : null, d)}<span class="spark"></span></div>` +
          `<div class="sub" style="justify-content:flex-start">${d.external ? `<span class="delta">${mv ? esc(mv.ext.label || "") : "Awaiting data"}</span>` : deltaHtml(d.id, S.round)}</div>`;
        if (!d.external) sparkline(row.querySelector(".spark"), d.id);
        row.onclick = () => select(d.id);
        row.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(d.id); } };
        card.appendChild(row);
      }
      host.appendChild(card);
    }
  }
  function sparkline(host, m) {
    const vals = D.rounds.map(r => { const x = get(r, m); return x ? x.v : null; });
    const W = 84, H = 22, n = vals.length;
    const svg = el("svg", { width: W, height: H, "aria-hidden": "true" }, host);
    const ok = vals.filter(v => v !== null);
    if (!ok.length) return;
    const mx = Math.max(...ok, 1), x = i => (n === 1 ? W - 4 : 3 + (i * (W - 7)) / (n - 1)), y = v => H - 3 - (v / mx) * (H - 6);
    let d = ""; vals.forEach((v, i) => { if (v !== null) d += (d ? "L" : "M") + x(i) + "," + y(v); });
    if (n > 1) el("path", { d, fill: "none", stroke: "var(--text-secondary)", "stroke-width": 1.5, "stroke-linejoin": "round" }, svg);
    const li = vals.length - 1 - [...vals].reverse().findIndex(v => v !== null);
    el("circle", { cx: x(li), cy: y(vals[li]), r: 3, fill: "var(--text-primary)" }, svg);
  }

  // ------------------------------------------------------------------ detail
  function select(id) {
    S.ind = id; renderBoard(); renderDetail(); renderMatrix(); writeHash();
    $("detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function renderDetail() {
    const d = IND[S.ind], mv = mainValue(d.id, S.round);
    const big = mv && mv.v !== null ? (d.external ? mv.v.toFixed(1) : fmt(mv.v, d.id)) : "n/a";
    const sub = [];
    if (mv && mv.n) sub.push(`n = ${mv.n.toLocaleString()}`);
    if (mv && mv.se) sub.push(`95% CI ${Math.max(0, mv.v - 1.96 * mv.se).toFixed(1)} to ${(mv.v + 1.96 * mv.se).toFixed(1)}`);
    if (mv && mv.raised) sub.push("raised to Alert: poor FCS alone is 5% or more");
    if (d.id === "5.15a" && !(mv && mv.official)) sub.push("proxy: raw score 4 or more, replace with the FAO Rasch estimate when available");
    $("detailHead").innerHTML = `<div><div class="eyebrow">${d.id}, ${esc(d.theme)}</div><div class="ttl">${esc(d.name)}</div><div class="sm">${esc(d.unit || "")}${d.comparator ? ", compared by " + esc(d.comparator.toLowerCase()) : ""}</div></div>` +
      `<div><div class="big">${big}</div><div style="text-align:right;margin-top:6px">${pill(mv ? mv.st : null, d)}</div><div class="sm" style="text-align:right;margin-top:4px">${sub.map(esc).join("<br>")}</div></div>`;
    renderGauge(d, mv);
    renderContext(d);
    renderMethod(d);
    renderTrend(d);
    renderDimSel();
    renderBreakdown(d);
    renderMap(d);
  }

  function renderGauge(d, mv) {
    const host = $("gauge"); host.innerHTML = "";
    if (d.external || !d.status) {
      host.innerHTML = `<p class="note" style="margin-top:14px">${d.external ? "This indicator comes from market and wage data, not the household survey." : "Context indicator: reported without a status band (team decision, 14 Oct 2026)."}</p>`;
      return;
    }
    const W = host.clientWidth || 420, H = 74, pad = 8;
    const e = d.edges, base = D.baseline[d.id], prev = prevRound(S.round) ? get(prevRound(S.round), d.id) : null;
    const top = Math.max(e[3] * 1.3, mv && mv.v ? mv.v * 1.12 : 0, base ? base.v * 1.1 : 0);
    const x = v => pad + ((W - 2 * pad) * Math.min(v, top)) / top;
    const svg = el("svg", { width: W, height: H, role: "img", "aria-label": `Status scale for ${d.id}` }, host);
    const stops = [0, ...e, top];
    for (let i = 0; i < 5; i++) {
      el("rect", { x: x(stops[i]) + (i ? 1 : 0), y: 26, width: Math.max(0, x(stops[i + 1]) - x(stops[i]) - (i ? 1 : 0)), height: 14, fill: stColor(i), rx: i === 0 || i === 4 ? 4 : 0 }, svg);
      const t = el("text", { x: (x(stops[i]) + x(stops[i + 1])) / 2, y: 56, "text-anchor": "middle", style: "font-size:10.5px" }, svg);
      t.textContent = ST[i];
      if (i) { const tt = el("text", { x: x(stops[i]), y: 70, "text-anchor": "middle", class: "num", style: "font-size:10px" }, svg); tt.textContent = stops[i] + "%"; }
    }
    if (base) {
      el("line", { x1: x(base.v), x2: x(base.v), y1: 22, y2: 44, stroke: "var(--text-primary)", "stroke-width": 1.5, "stroke-dasharray": "2 2" }, svg);
      const t = el("text", { x: x(base.v) + 4, y: 20, style: "font-size:10px" }, svg); t.textContent = `CSES 2025: ${base.v}%`;
    }
    if (prev && prev.v !== null) el("circle", { cx: x(prev.v), cy: 33, r: 5, fill: "none", stroke: "var(--text-primary)", "stroke-width": 1.5 }, svg);
    if (mv && mv.v !== null) {
      const cx = x(mv.v);
      el("path", { d: `M${cx - 7},6 L${cx + 7},6 L${cx},18 Z`, fill: "var(--text-primary)" }, svg);
      const t = el("text", { x: Math.min(Math.max(cx, 30), W - 30), y: base && Math.abs(x(base.v) - cx) < 90 ? 4 : 4, "text-anchor": "middle", style: "fill:var(--text-primary);font-weight:700;font-size:11px", dy: "-0.2em" }, svg);
      t.textContent = ""; // value already shown in header; marker only
      el("line", { x1: cx, x2: cx, y1: 18, y2: 44, stroke: "var(--text-primary)", "stroke-width": 2 }, svg);
    }
    const note = document.createElement("p"); note.className = "note";
    note.innerHTML = `▼ this round${prev && prev.v !== null ? ", ○ previous round" : ""}${base ? ", dashed line = CSES 2025 baseline (preliminary)" : ""}.`;
    host.appendChild(note);
  }

  function renderContext(d) {
    const host = $("context");
    const ids = ctxOf(d.id);
    if (d.external) {
      const e = ext(d.id, S.round);
      host.innerHTML = e ? `<div class="ctxrow"><span>${esc(e.label || d.name)}</span><span></span><span class="v">${e.v}</span><span class="bl">${esc(e.note || "")}</span></div>`
        : `<p class="note">No value yet. Add a row to <code>data/external_indicators.csv</code>: <code>5.2a,${S.round},value,label,note</code>.</p>`;
      return;
    }
    if (!ids.length) { host.innerHTML = `<p class="note">No related measures.</p>`; return; }
    host.innerHTML = ids.map(m => {
      const r = get(S.round, m), t = MEAS[m].type, b = D.baseline[m];
      const v = r ? r.v : null, w = t === "pct" && v !== null ? Math.min(100, v) : 0;
      return `<div class="ctxrow"><span>${esc(MEAS[m].label)}</span><div class="bar">${t === "pct" ? `<div style="width:${w}%"></div>` : ""}</div><span class="v">${fmt(v, m)}</span>` +
        (b ? `<span class="bl">CSES 2025 baseline: ${b.v}%</span>` : "") + `</div>`;
    }).join("");
  }

  function renderMethod(d) {
    const rows = [["How it is calculated", d.how], ["Unit, geography", d.unit], ["Comparator", d.comparator], ["Questionnaire items", d.items],
      ["Frequency, lag", d.freq], ["Status bands", d.status ? ST.map(s => `${s}: ${d[s]}`).join("; ") : d.Normal], ["Data source", d.source],
      ["Decision matrix stage", d.stage], ["Hotspot flag", d.hotspot], ["Notes", d.notes]].filter(r => r[1]);
    let extra = "";
    if (d.id === "5.4a") extra = `<dt>This dashboard</dt><dd>Uses Cambodia cut-offs ${D.settings.fcs_cut[0]} and ${D.settings.fcs_cut[1]} (as in Data_Check.sps). The template asks the team to fix one set: results with 28/42 and 21/35 are shown under related measures.</dd>`;
    if (d.id === "5.10a") extra = `<dt>This dashboard</dt><dd>Status uses LCS-EN. LCS-FS (coping to buy food) is shown under related measures.</dd>`;
    $("method").innerHTML = `<summary>Method and definition (from the indicator template)</summary><dl>${rows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}${extra}</dl>`;
  }

  // trend with status bands and confidence ribbon
  function renderTrend(d) {
    const host = $("trend"); host.innerHTML = ""; $("trendLegend").innerHTML = "";
    $("trendTitle").textContent = `Trend across rounds`;
    if (d.external) { host.innerHTML = `<p class="note">Trend appears once values are added for several months.</p>`; return; }
    const W = host.clientWidth || 600, H = 250, m = { t: 12, r: 16, b: 26, l: 44 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b, R = D.rounds;
    const nat = R.map(r => get(r, d.id));
    const zs = S.zones ? ZONES.map((z, j) => ({ z, c: ZCOL[j], v: R.map(r => { const x = get(r, d.id, "Ecozone", z); return x ? x.v : null; }) })) : [];
    const all = [...nat.map(x => x && x.v !== null ? x.v + 1.96 * (x.se || 0) : 0), ...zs.flatMap(s => s.v.filter(v => v !== null))];
    const base = D.baseline[d.id];
    const ymax = nice(Math.max(...all, base ? base.v : 0, d.status ? d.edges[1] : 0) * 1.1);
    const x = i => m.l + (R.length === 1 ? iw / 2 : (i * iw) / (R.length - 1));
    const y = v => m.t + ih - (Math.min(v, ymax) / ymax) * ih;
    const svg = el("svg", { width: W, height: H, role: "img", "aria-label": `${d.name}, trend` }, host);
    if (d.status) {
      const st = [0, ...d.edges, Infinity];
      for (let i = 0; i < 5; i++) {
        if (st[i] >= ymax) break;
        const y0 = y(Math.min(st[i + 1], ymax)), y1 = y(st[i]);
        el("rect", { x: m.l, y: y0, width: iw, height: y1 - y0, fill: stColor(i), opacity: "var(--band-alpha)", style: "opacity: var(--band-alpha)" }, svg);
        if (y1 - y0 >= 14) { const t = el("text", { x: W - m.r - 4, y: y0 + 12, "text-anchor": "end", style: "font-size:10px" }, svg); t.textContent = ST[i]; }
      }
    }
    for (const v of ticks(ymax)) {
      const k = v;
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: k ? "var(--grid)" : "var(--axis)" }, svg);
      const t = el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", class: "num" }, svg);
      t.textContent = MEAS[d.id].type === "pct" ? v + "%" : v;
    }
    R.forEach((r, i) => { const t = el("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, svg); t.textContent = F.roundLabel(r); });
    if (base) {
      el("line", { x1: m.l, x2: W - m.r, y1: y(base.v), y2: y(base.v), stroke: "var(--text-primary)", "stroke-dasharray": "3 3", "stroke-width": 1 }, svg);
      const t = el("text", { x: m.l + 6, y: y(base.v) - 5, style: "fill:var(--text-primary);font-size:10.5px" }, svg); t.textContent = `CSES 2025 baseline ${base.v}%`;
    }
    // CI ribbon
    const pts = nat.map((p, i) => p && p.v !== null ? { i, v: p.v, se: p.se || 0 } : null).filter(Boolean);
    if (pts.length > 1) {
      const up = pts.map(p => `${x(p.i)},${y(p.v + 1.96 * p.se)}`), dn = pts.slice().reverse().map(p => `${x(p.i)},${y(Math.max(0, p.v - 1.96 * p.se))}`);
      el("path", { d: "M" + up.join("L") + "L" + dn.join("L") + "Z", fill: "var(--text-primary)", opacity: 0.08 }, svg);
    } else if (pts.length === 1) {
      const p = pts[0];
      el("line", { x1: x(p.i), x2: x(p.i), y1: y(p.v + 1.96 * p.se), y2: y(Math.max(0, p.v - 1.96 * p.se)), stroke: "var(--text-primary)", "stroke-width": 2, opacity: 0.35 }, svg);
    }
    for (const s of zs) line(svg, s.v, s.c, x, y, 1.75, 3.5);
    line(svg, nat.map(p => p ? p.v : null), "var(--text-primary)", x, y, 2.5, 5);
    if (R.length === 1) { const t = el("text", { x: m.l + 8, y: m.t + 14 }, svg); t.textContent = W > 520 ? "Lines appear from the second round. Bar = 95% confidence interval." : "Lines appear from round 2"; }
    $("trendLegend").innerHTML = `<span><i style="background:var(--text-primary)"></i>Cambodia</span>` + zs.map(s => `<span><i style="background:${s.c}"></i>${esc(s.z)}</span>`).join("") +
      (pts.length ? `<span><i class="box" style="background:var(--text-primary);opacity:.15"></i>95% CI</span>` : "");
    const cross = el("line", { y1: m.t, y2: m.t + ih, stroke: "var(--axis)", visibility: "hidden" }, svg);
    const hit = el("rect", { x: m.l - 10, y: m.t, width: iw + 20, height: ih, fill: "transparent" }, svg);
    hit.onmousemove = ev => {
      const bx = svg.getBoundingClientRect().left; let bi = 0, bd = 1e9;
      R.forEach((r, i) => { const dd = Math.abs(ev.clientX - bx - x(i)); if (dd < bd) { bd = dd; bi = i; } });
      cross.setAttribute("x1", x(bi)); cross.setAttribute("x2", x(bi)); cross.setAttribute("visibility", "visible");
      const n = nat[bi];
      let html = `<b>${esc(F.roundLabel(R[bi], true))}${D.info[R[bi]] ? ", interviews " + esc(D.info[R[bi]].dates) : ""}</b>`;
      if (n) html += `<div class="r"><span>Cambodia</span><span>${fmt(n.v, d.id)}${n.st !== null && n.st !== undefined ? ", " + ST[n.st] : ""}</span></div>`;
      zs.forEach(s => { if (s.v[bi] !== null) html += `<div class="r"><span><i class="sw" style="background:${s.c};display:inline-block;margin-right:6px"></i>${esc(s.z)}</span><span>${fmt(s.v[bi], d.id)}</span></div>`; });
      showTip(html, ev);
    };
    hit.onmouseleave = () => { cross.setAttribute("visibility", "hidden"); hideTip(); };
  }
  function line(svg, vals, color, x, y, sw, r) {
    let d = "", pen = false;
    vals.forEach((v, i) => { if (v === null) { pen = false; return; } d += (pen ? "L" : "M") + x(i) + "," + y(v); pen = true; });
    if (d) el("path", { d, fill: "none", stroke: color, "stroke-width": sw, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    vals.forEach((v, i) => { if (v !== null) el("circle", { cx: x(i), cy: y(v), r, fill: color, stroke: "var(--surface-1)", "stroke-width": 2 }, svg); });
  }

  // breakdown dot + CI
  function renderDimSel() {
    const s = $("dimSel");
    if (!s.options.length) { for (const d of DIMS) s.add(new Option("By " + d.toLowerCase(), d)); s.onchange = () => { S.dim = s.value; S.hl = null; renderBreakdown(IND[S.ind]); renderMatrix(); writeHash(); }; }
    s.value = S.dim;
  }
  function renderBreakdown(d) {
    const host = $("breakdown"); host.innerHTML = "";
    if (d.external) { $("dimNote").textContent = ""; host.innerHTML = `<p class="note">No breakdown for this indicator.</p>`; return; }
    const rows = groupsOf(S.round, d.id, S.dim);
    const shown = rows.filter(r => r.v !== null).sort((a, b) => b.v - a.v);
    const hidden = rows.filter(r => r.v === null);
    $("dimNote").textContent = `Dot = share of households, line = 95% confidence interval, dashed line = Cambodia.` +
      (hidden.length ? ` Not shown (fewer than ${D.settings.min_n} interviews): ${hidden.map(r => `${r.name} (${r.n})`).join(", ")}.` : "");
    if (!shown.length) { host.innerHTML = `<p class="note">No group has enough interviews.</p>`; return; }
    const nat = get(S.round, d.id);
    const W = host.clientWidth || 600, rh = 26, lw = Math.min(190, W * 0.36), rw = 64, H = shown.length * rh + 24;
    const mx = nice(Math.max(...shown.map(r => r.v + 1.96 * (r.se || 0)), nat ? nat.v : 0) * 1.05);
    const x = v => lw + ((W - lw - rw) * Math.min(Math.max(v, 0), mx)) / mx;
    const svg = el("svg", { width: W, height: H, role: "img", "aria-label": `${d.name} by ${S.dim}` }, host);
    for (const v of ticks(mx)) {
      const k = v;
      el("line", { x1: x(v), x2: x(v), y1: 0, y2: H - 18, stroke: k ? "var(--grid)" : "var(--axis)" }, svg);
      const t = el("text", { x: x(v), y: H - 4, "text-anchor": "middle", class: "num" }, svg); t.textContent = MEAS[d.id].type === "pct" ? v + "%" : v;
    }
    if (nat && nat.v !== null) el("line", { x1: x(nat.v), x2: x(nat.v), y1: 0, y2: H - 18, stroke: "var(--text-primary)", "stroke-dasharray": "3 3" }, svg);
    shown.forEach((r, i) => {
      const cy = i * rh + rh / 2 + 2;
      const isHl = S.hl !== null && r.g === S.hl;
      if (isHl) el("rect", { x: 0, y: cy - rh / 2 + 1, width: W, height: rh - 2, rx: 6, fill: "var(--surface-3)" }, svg);
      const lab = el("text", { x: lw - 10, y: cy + 4, "text-anchor": "end", style: `fill:var(--text-primary);font-size:12px;${isHl ? "font-weight:700" : ""}` }, svg);
      lab.textContent = r.name.length > 28 ? r.name.slice(0, 27) + "…" : r.name;
      if (r.se) el("line", { x1: x(r.v - 1.96 * r.se), x2: x(r.v + 1.96 * r.se), y1: cy, y2: cy, stroke: "var(--text-secondary)", "stroke-width": 2, "stroke-linecap": "round" }, svg);
      el("circle", { cx: x(r.v), cy, r: isHl ? 8 : 6.5, fill: d.status ? stColor(r.st) : "var(--accent)", stroke: isHl ? "var(--text-primary)" : "var(--surface-1)", "stroke-width": 2 }, svg);
      const t = el("text", { x: W - 4, y: cy + 4, "text-anchor": "end", class: "num", style: "fill:var(--text-primary);font-weight:600" }, svg); t.textContent = fmt(r.v, d.id);
      const hit = el("rect", { x: 0, y: cy - rh / 2, width: W, height: rh, fill: "transparent" }, svg);
      hit.onmousemove = ev => showTip(`<b>${esc(r.name)}</b><div class="r"><span>Value</span><span>${fmt(r.v, d.id)}</span></div>` +
        (r.se ? `<div class="r"><span>95% CI</span><span>${Math.max(0, r.v - 1.96 * r.se).toFixed(1)} to ${(r.v + 1.96 * r.se).toFixed(1)}</span></div>` : "") +
        `<div class="r"><span>Interviews</span><span>${r.n}</span></div>` + (d.status ? `<div class="r"><span>Status</span><span>${r.st !== null ? ST[r.st] : "n/a"}</span></div>` : ""), ev);
      hit.onmouseleave = hideTip;
    });
  }

  // ------------------------------------------------------------------ map
  const TILES = {
    KH22: [1, 0, "Oddar Meanchey"], KH13: [2, 0, "Preah Vihear"], KH19: [3, 0, "Stung Treng"], KH16: [4, 0, "Ratanak Kiri"],
    KH01: [0, 1, "Banteay Meanchey"], KH17: [1, 1, "Siem Reap"], KH06: [2, 1, "Kampong Thom"], KH10: [3, 1, "Kratie"], KH11: [4, 1, "Mondul Kiri"],
    KH24: [0, 2, "Pailin"], KH02: [1, 2, "Battambang"], KH04: [2, 2, "Kampong Chhnang"], KH03: [3, 2, "Kampong Cham"], KH25: [4, 2, "Tboung Khmum"],
    KH15: [1, 3, "Pursat"], KH05: [2, 3, "Kampong Speu"], KH12: [3, 3, "Phnom Penh"], KH14: [4, 3, "Prey Veng"], KH20: [5, 3, "Svay Rieng"],
    KH09: [1, 4, "Koh Kong"], KH07: [2, 4, "Kampot"], KH08: [3, 4, "Kandal"], KH21: [3, 5, "Takeo"], KH18: [1, 5, "Preah Sihanouk"], KH23: [2, 5, "Kep"],
  };
  function renderMap(d) {
    const host = $("map"); host.innerHTML = "";
    $("mapTitle").textContent = `By province, ${F.roundLabel(S.round, true)}`;
    const seg = $("mapMode"); seg.innerHTML = "";
    if (GEO) for (const [k, lab] of [["geo", "Map"], ["tile", "Tile grid"]]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = lab; b.setAttribute("aria-pressed", S.mapMode === k);
      b.onclick = () => { S.mapMode = k; renderMap(IND[S.ind]); }; seg.appendChild(b);
    }
    if (d.external) { $("mapLegend").innerHTML = ""; host.innerHTML = `<p class="note">National indicator only.</p>`; return; }
    const rows = groupsOf(S.round, d.id, "Province"), by = Object.fromEntries(rows.map(r => [r.g, r]));
    const vals = rows.filter(r => r.v !== null).map(r => r.v);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const qcls = v => Math.min(4, Math.floor(((v - lo) / ((hi - lo) || 1)) * 5));
    const fill = r => !r || r.v === null ? null : d.status ? stColor(r.st) : Q[qcls(r.v)];
    const ink = r => !r || r.v === null ? "var(--text-secondary)" : d.status ? stInk(r.st) : (qcls(r.v) >= 2 ? "#ffffff" : "#0b0b0b");
    const lg = d.status ? ST.map((s, i) => `<span><i class="box" style="background:${stColor(i)}"></i>${s}</span>`).join("")
      : [0, 1, 2, 3, 4].map(i => `<span><i class="box" style="background:${Q[i]}"></i>${fmt(lo + (hi - lo) * i / 5, d.id)} to ${fmt(lo + (hi - lo) * (i + 1) / 5, d.id)}</span>`).join("");
    $("mapLegend").innerHTML = lg + `<span><i class="box" style="background:repeating-linear-gradient(45deg,var(--nodata) 0 3px,var(--hatch) 3px 4px)"></i>Not published (n &lt; ${D.settings.min_n})</span>`;
    const tipHtml = (pc, nm) => {
      const r = by[pc];
      return r ? `<b>${esc(r.name)}</b>` + (r.v !== null ? `<div class="r"><span>Value</span><span>${fmt(r.v, d.id)}</span></div>` + (d.status ? `<div class="r"><span>Status</span><span>${r.st !== null ? ST[r.st] : ""}</span></div>` : "") : `<div>Not published: ${r.n} interviews (fewer than ${D.settings.min_n})</div>`) + `<div class="r"><span>Interviews</span><span>${r.n}</span></div>`
        : `<b>${esc(nm || pc)}</b>No interviews`;
    };
    const cells = {};
    for (const [pc, t] of Object.entries(F.TILES)) {
      const r = by[pc];
      cells[pc] = { fill: fill(r), ink: ink(r), label: r ? (r.v !== null ? fmt(r.v, d.id) : `n=${r.n}`) : "", tip: tipHtml(pc, t[2]) };
    }
    F.provinceMap(host, cells, { mode: GEO ? S.mapMode : "tile", aria: `${d.name} by province`, maxWidth: 820 });
  }

  // ------------------------------------------------------------------ matrix
  function renderMatrix() {
    const seg = $("matrixMode"); seg.innerHTML = "";
    for (const k of ["Ecozone", "Province", "IDPoor", "Head of household"]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = k; b.setAttribute("aria-pressed", S.matrix === k);
      b.onclick = () => { S.matrix = k; S.hl = null; renderMatrix(); }; seg.appendChild(b);
    }
    $("matrixTitle").textContent = `Decision matrix: status by ${S.matrix.toLowerCase()}, ${F.roundLabel(S.round, true)}`;
    const co = $("colOrder"); co.innerHTML = "";
    for (const [k, lab] of [["template", "Template order"], ["severe", "Most severe first"]]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = lab; b.setAttribute("aria-pressed", S.colOrder === k);
      b.onclick = () => { S.colOrder = k; renderMatrix(); }; co.appendChild(b);
    }
    let cols = D.indicators.filter(d => d.status && !d.external);
    if (S.colOrder === "severe") {
      const nat = id => get(S.round, id) || {};
      cols = cols.slice().sort((a, b) => ((nat(b.id).st ?? -1) - (nat(a.id).st ?? -1)) || ((nat(b.id).v ?? -1) - (nat(a.id).v ?? -1)));
    }
    let groups = [...new Map(groupsOf(S.round, cols[0].id, S.matrix).map(r => [r.g, r.name])).entries()]
      .sort((a, b) => S.matrix === "Ecozone" ? ZONES.indexOf(a[1]) - ZONES.indexOf(b[1]) : a[1].localeCompare(b[1]));
    if (S.sortCol) {
      const val = g => { const r = get(S.round, S.sortCol, S.matrix, g); return r && r.v !== null ? r.v : null; };
      groups = groups.sort((a, b) => {
        const va = val(a[0]), vb = val(b[0]);
        if (va === null && vb === null) return 0;
        if (va === null) return 1;          // not published rows always last
        if (vb === null) return -1;
        return S.sortDir < 0 ? vb - va : va - vb;
      });
    }
    const arrow = id => (S.sortCol === id ? (S.sortDir < 0 ? " ▼" : " ▲") : "");
    let h = `<table class="matrix"><tr><th class="rowh">${S.sortCol ? `<span class="sorthint">sorted by ${S.sortCol}</span>` : ""}</th>${cols.map(d =>
      `<th class="${d.id === S.ind ? "sel" : ""} ${d.id === S.sortCol ? "sorted" : ""}" data-sort="${d.id}" tabindex="0" title="Sort by ${esc(d.name)}" aria-sort="${d.id === S.sortCol ? (S.sortDir < 0 ? "descending" : "ascending") : "none"}">${d.id}${arrow(d.id)}<br>${esc(SHORT[d.id] || shortName(d))}</th>`).join("")}</tr>`;
    const rowHtml = (lab, dim, g, cls) => `<tr class="${cls || ""}${dim === S.dim && g === S.hl ? " hl" : ""}"><th class="rowh">${esc(lab)}</th>` + cols.map(d => {
      const r = get(S.round, d.id, dim, g);
      const at = `data-id="${d.id}" data-dim="${esc(dim)}" data-g="${esc(g)}"`;
      if (!r || r.v === null) return `<td class="cell sup" ${at} title="Not published${r ? ": " + r.n + " interviews" : ""}">${r ? "n=" + r.n : ""}</td>`;
      return `<td class="cell${d.id === S.ind ? " selcol" : ""}" tabindex="0" ${at} style="background:${stColor(r.st)};color:${stInk(r.st)}" title="${esc(lab)}, ${esc(d.name)}: ${fmt(r.v, d.id)} (${r.st !== null ? ST[r.st] : ""}), n=${r.n}">${fmt(r.v, d.id)}</td>`;
    }).join("") + `</tr>`;
    h += rowHtml("Cambodia", "National", "Cambodia", "nat");
    for (const [g, nm] of groups) h += rowHtml(nm, S.matrix, g);
    $("matrix").innerHTML = h + "</table>";
    // cell: open the indicator, broken down by the matrix grouping, with this group highlighted
    $("matrix").querySelectorAll("td[data-id]").forEach(c => {
      const go = () => {
        S.ind = c.dataset.id;
        if (c.dataset.dim !== "National") { S.dim = c.dataset.dim; S.hl = c.dataset.g; } else S.hl = null;
        renderBoard(); renderDetail(); renderMatrix(); writeHash();
        $("detail").scrollIntoView({ behavior: "smooth", block: "start" });
      };
      c.onclick = go; c.onkeydown = e => { if (e.key === "Enter") go(); };
    });
    // heading: sort rows (high to low, low to high, original order)
    $("matrix").querySelectorAll("th[data-sort]").forEach(th => {
      const go = () => {
        const id = th.dataset.sort;
        if (S.sortCol !== id) { S.sortCol = id; S.sortDir = -1; }
        else if (S.sortDir < 0) S.sortDir = 1;
        else S.sortCol = null;
        S.ind = id; renderBoard(); renderDetail(); renderMatrix(); writeHash();
      };
      th.onclick = go; th.onkeydown = e => { if (e.key === "Enter") go(); };
    });
  }

  // ------------------------------------------------------------------ bulletin, CSV, external, QC
  function bulletin() {
    const r = S.round, i = D.info[r] || {};
    const stat = D.indicators.filter(d => d.status && !d.external).map(d => ({ d, mv: mainValue(d.id, r) })).filter(x => x.mv && x.mv.v !== null);
    stat.sort((a, b) => b.mv.st - a.mv.st || b.mv.v - a.mv.v);
    const sev = stat.filter(x => x.mv.st >= 2);
    const p = [];
    p.push(`In round ${r} (${F.issueLabel(F.roundIssue(r))} issue; interviews ${i.dates || ""}), ${(i.n || 0).toLocaleString()} households were interviewed by phone. ` +
      (sev.length ? `${sev.length} of ${stat.length} household indicators are at Alert or worse nationally.` : `No household indicator is at Alert or worse nationally.`));
    for (const x of sev) {
      const c = change(x.d.id, r), b = D.baseline[x.d.id];
      let s = `${MEAS[x.d.id].label}: ${fmt(x.mv.v, x.d.id)} of households (${ST[x.mv.st]})`;
      if (b) s += `, against ${b.v}% in the CSES 2025 baseline`;
      if (c) s += c.sig ? `, ${c.d > 0 ? "up" : "down"} ${Math.abs(c.d).toFixed(1)} points since ${c.prev}` : `, no significant change since ${c.prev}`;
      if (x.d.id === "5.15a" && !x.mv.official) s += " (proxy from the raw FIES score; the FAO Rasch estimate is pending)";
      p.push(s + ".");
    }
    const hot = ZONES.filter(z => ["5.4a", "5.9a"].some(id => { const g = get(r, id, "Ecozone", z); return g && g.st !== null && g.st >= 2; }));
    if (hot.length) p.push(`Impact hotspot (IM6): ${hot.join(", ")}.`);
    const ok = stat.filter(x => x.mv.st <= 1).map(x => MEAS[x.d.id].label.toLowerCase());
    if (ok.length) p.push(`Within Normal or Watch: ${ok.join("; ")}.`);
    if (!i.weighted) p.push(`Figures are unweighted; read national values with care.`);
    return p;
  }
  function renderBulletin() {
    const p = bulletin();
    $("bulletin").innerHTML = p.map(s => `<p>${esc(s)}</p>`).join("");
    $("copyBtn").onclick = () => {
      const t = p.join("\n\n");
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => flash($("copyBtn"), "Copied"), () => {
        const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); flash($("copyBtn"), "Copied");
      });
    };
    $("csvBtn").onclick = () => {
      const rows = D.values.filter(v => v.r === S.round);
      const head = "round,indicator,measure,breakdown,group,value,se,n,status\n";
      const body = rows.map(v => [v.r, v.m.split(".").slice(0, 2).join("."), `"${(MEAS[v.m] || {}).label || v.m}"`, v.dim, `"${v.name}"`, v.v ?? "", v.se ?? "", v.n, v.st !== null && v.st !== undefined ? ST[v.st] : ""].join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + head + body], { type: "text/csv" }));
      a.download = `FSN_section5_${S.round}.csv`; a.click();
    };
  }
  function flash(b, t) { const o = b.textContent; b.textContent = t; setTimeout(() => (b.textContent = o), 1400); }

  function renderExternal() {
    const items = [
      { id: "5.2a", lab: IND["5.2a"] ? IND["5.2a"].name : "Wage-to-food index" },
      { id: "5.15a.official", lab: "FIES moderate or severe, FAO Rasch method (replaces the proxy)" },
    ];
    $("external").innerHTML = items.map(it => {
      const e = ext(it.id, S.round);
      return `<div class="ext"><span class="nm"><b>${it.id.split(".").slice(0, 2).join(".")}</b> ${esc(it.lab)}</span><span class="vl">${e ? e.v : `<span class="pill na">Awaiting data</span>`}</span>` +
        `<span class="sm">${e ? esc(e.note || "") : (it.id === "5.2a" ? "Source: WFP mVAM basket and MAFF AMO unskilled wage. Status on the fall vs the same month last year." : "Run the FAO FIES app or RM.weights on Section H and enter the prevalence.")}</span></div>`;
    }).join("");
  }
  function renderQC() {
    const rows = D.qc.filter(q => q.Round === S.round);
    if (!rows.length) { $("qc").innerHTML = `<p class="note">No QC record for this round.</p>`; return; }
    const r0 = rows[0], N = r0.N, top = rows.filter(q => q.Cases > 0).sort((a, b) => b.Cases - a.Cases).slice(0, 4);
    $("qc").innerHTML = `<div class="qcgrid"><div><div class="t">With an error</div><div class="v">${r0["Cases with error"]}</div></div><div><div class="t">With a warning</div><div class="v">${r0["Cases with warning"]}</div></div><div><div class="t">Checks triggered</div><div class="v">${rows.filter(q => q.Cases > 0).length}/${rows.length}</div></div></div>` +
      `<p class="note">Most frequent: ${top.map(q => `${esc(q.Check)} (${q.Cases})`).join("; ")}. Full lists are in the QC report.</p>`;
  }

  function renderFoot() {
    $("foot").innerHTML = `Source: WFP and FAO Joint FSN Risk Monitoring, household phone survey, Cambodia. Indicator definitions and status bands: Joint FSN Indicators and Data Template, Section 5. ` +
      `Confidence intervals use a design effect of ${D.settings.deff}. Groups with fewer than ${D.settings.min_n} interviews are not published. CSES 2025 baselines are preliminary. ` +
      `This page is rebuilt by fsn_pipeline.py each round. Link to the current view: copy the address bar (it keeps the round, indicator and breakdown).`;
  }

  // ------------------------------------------------------------------ main
  function renderAll() {
    renderRounds(); renderMeta(); renderHero(); renderBoard(); renderDetail(); renderMatrix(); renderBulletin(); renderExternal(); renderQC(); renderFoot(); writeHash();
  }
  $("showZones").onchange = e => { S.zones = e.target.checked; renderTrend(IND[S.ind]); };
  $("printBtn").onclick = () => print();
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { renderDetail(); }, 150); });
  addEventListener("hashchange", () => { readHash(); renderAll(); });
  renderAll();
})();
