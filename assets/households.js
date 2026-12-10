/* Cambodia Household Food Security Monitor
   Reads window.FSN_DATA (data/fsn_data.js) and window.FSN_MON (data/monitor_data.js).
   No external libraries: works from a local folder and on GitHub Pages. */
(function () {
  "use strict";
  const F = window.FSN;
  const D = window.FSN_DATA;
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  if (!D || !D.rounds || !D.rounds.length) {
    document.querySelector("main").innerHTML = "<div class='card'><h2>No data yet</h2><p class='note'>Run fsn_pipeline.py to create data/fsn_data.js.</p></div>";
    return;
  }

  // ------------------------------------------------------------------ lookups
  const ST = D.status;                                   // ["Normal","Watch","Alert","High","Very High"]
  const ST_ICON = ["✓", "!", "!!", "▲", "▲▲"];
  const IND = Object.fromEntries(D.indicators.map(d => [d.id, d]));
  const MEAS = D.measures;
  const ZONES = D.zones;
  const ZCOL = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];
  const Q = ["var(--q1)", "var(--q2)", "var(--q3)", "var(--q4)", "var(--q5)"];
  const DIMS = ["Ecozone", "IDPoor", "Priority card", "Head of household", "Main livelihood"];
  const IDX = new Map();                                 // r|m|dim|g -> row
  for (const v of D.values) IDX.set(`${v.r}|${v.m}|${v.dim}|${v.g}`, v);
  const get = (r, m, dim = "National", g = "Cambodia") => IDX.get(`${r}|${m}|${dim}|${g}`) || null;
  const groupsOf = (r, m, dim) => D.values.filter(v => v.r === r && v.m === m && v.dim === dim);
  const ctxOf = id => Object.keys(MEAS).filter(k => k.startsWith(id + "."));
  const ext = (m, r) => D.external.find(e => e.m === m && (e.r === r || !e.r)) || null;
  // Indicators not measured by the survey (5.2a) come from Data (long) in the indicator template (window.FSN_MON):
  // the national row of the round's issue month, or the latest issue before it.
  const MON = window.FSN_MON || null;
  const GEO = window.FSN_GEO || null;
  // CSES baseline from cses_baseline.csv (data/baseline.js): national value and optional ecozone values
  const BASE = window.FSN_BASE || {};
  const baseOf = (id, zone) => { const b = BASE[id]; if (!b) return null; const x = zone ? (b.zones || {})[zone] : b; return x && x.v !== null && x.v !== undefined ? x : null; };
  const baseLab = b => `${b.src}${b.prelim ? " (preliminary)" : ""}`;
  function monRow(id, r) {
    if (!MON) return null;
    const iss = F.roundIssue(r);
    const rows = MON.rows.filter(x => x.id === id && x.gt === "national" && x.i && (!iss || x.i <= iss)).sort((a, b) => (a.i < b.i ? -1 : 1));
    return rows.length ? rows[rows.length - 1] : null;
  }
  const pctChg = v => (v === null || v === undefined ? "n/a" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%");

  const S = { round: D.rounds[D.rounds.length - 1], ind: "5.10a", dim: "Ecozone", zones: false, matrix: "Ecozone", mapMode: GEO ? "geo" : "tile" };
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
    if (ind && ind.external && (s === null || s === undefined)) return `<span class="pill na">No value</span>`;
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
  const SHORT = { "5.1a": "Shock: drought, flood, pest", "5.14a": "Income decreased", "5.15a": "FIES moderate or severe", "5.16a": "Food spending up a lot",
    "5.4a": "Poor + borderline FCS", "5.5a": "Low diversity", "5.6a": "Never vitamin A", "5.9a": "rCSI 19+", "5.10a": "LCS crisis + emergency", "5.17a": "Water access worse" };
  function mainValue(id, r) {
    const ind = IND[id];
    if (ind.external) {
      const mr = monRow(id, r);
      if (mr) return { v: mr.v, st: mr.lvl, mon: mr };
      const e = ext(id, r);
      return e ? { v: e.v, st: null, ext: e } : null;
    }
    const row = get(r, id);
    return row ? { v: row.v, st: row.st, n: row.n, se: row.se, raised: row.raised, official: !!row.of, src: row.of, proxy: !!row.proxy } : null;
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
    const stat = D.indicators.filter(d => d.status);
    const counts = [0, 0, 0, 0, 0]; let na = 0;
    for (const d of stat) { const mv = mainValue(d.id, S.round); (mv && mv.st !== null && mv.st !== undefined) ? counts[mv.st]++ : na++; }
    $("heroNote").textContent = `${stat.length} household indicators with status bands (5.2a from the indicator template, the rest from the survey). Each block is one indicator, coloured by its national status.`;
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
    $("topList").innerHTML = ranked.map(x => `<div class="toprow" tabindex="0" data-id="${x.d.id}"><span class="nm">${esc(shortName(x.d))}</span><span class="vl">${x.d.external ? pctChg(x.mv.v) : fmt(x.mv.v, x.d.id)}</span><span>${pill(x.mv.st)}</span><span class="delta">${x.d.id}</span></div>`).join("");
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
        const val = mv && mv.v !== null ? (d.external ? pctChg(mv.v) : fmt(mv.v, d.id)) : "n/a";
        const proxy = d.id === "5.15a" && mv && mv.proxy ? `<span class="delta" title="Raw score 4 or more of 8. Not the FAO Rasch estimate: enter it in fies_rasch.csv.">proxy</span>` : "";
        row.innerHTML = `<div><div class="id">${d.id}</div><div class="nm">${esc(shortName(d))}</div></div>` +
          `<div class="rt"><div class="vl">${val}</div>${proxy}</div>` +
          `<div class="sub">${pill(mv ? mv.st : null, d)}<span class="spark"></span></div>` +
          `<div class="sub" style="justify-content:flex-start">${d.external ? `<span class="delta">${mv && mv.mon ? esc(`Data (long), ${F.issueLabel(mv.mon.i)} issue`) : mv && mv.ext ? esc(mv.ext.label || "") : "Awaiting data"}</span>` : deltaHtml(d.id, S.round)}</div>`;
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
    $("showZones").parentElement.style.display = d.external ? "none" : "";
    $("dimSel").style.display = d.external ? "none" : "";
    const big = mv && mv.v !== null ? (d.external ? pctChg(mv.v) : fmt(mv.v, d.id)) : "n/a";
    const sub = [];
    if (mv && mv.mon) {
      sub.push(mv.mon.val ? String(mv.mon.val) : "");
      sub.push(`Data (long), ${F.issueLabel(mv.mon.i)} issue${mv.mon.per ? ", data " + mv.mon.per : ""}`);
      if (mv.mon.sim) sub.push("simulated placeholder");
    }
    if (mv && mv.n) sub.push(`n = ${mv.n.toLocaleString()}`);
    if (mv && mv.se) sub.push(`95% CI ${Math.max(0, mv.v - 1.96 * mv.se).toFixed(1)} to ${(mv.v + 1.96 * mv.se).toFixed(1)}`);
    if (mv && mv.raised) sub.push("raised to Alert: poor FCS alone is 5% or more");
    if (d.id === "5.15a" && mv && mv.proxy) sub.push("proxy: raw score 4 or more of 8; enter the FAO Rasch estimate in fies_rasch.csv");
    if (d.id === "5.15a" && mv && mv.official) sub.push(`official estimate: ${mv.src}`);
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
      const mr = d.external ? monRow(d.id, S.round) : null;
      host.innerHTML = `<p class="note" style="margin-top:14px">${d.external
        ? `Not measured by the household survey: value and status come from Data (long) in the indicator template${mr ? ` (${esc(F.issueLabel(mr.i))} issue, status <b>${esc(mr.lab || "n/a")}</b>${mr.why ? ": " + esc(mr.why) : ""})` : ", no row yet for this issue"}. Bands: ${ST.map(s => `${s}: ${esc(d[s] || "")}`).join("; ")}.`
        : "Context indicator: reported without a status band (team decision, 14 Oct 2026)."}</p>`;
      return;
    }
    const W = host.clientWidth || 420, H = 74, pad = 8;
    const e = d.edges, base = baseOf(d.id), prev = prevRound(S.round) ? get(prevRound(S.round), d.id) : null;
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
      const t = el("text", { x: x(base.v) + 4, y: 20, style: "font-size:10px" }, svg); t.textContent = `${base.src}: ${fmt(base.v, d.id)}`;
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
    note.innerHTML = `▼ this round${prev && prev.v !== null ? ", ○ previous round" : ""}${base ? `, dashed line = ${esc(baseLab(base))} baseline` : ""}.`;
    host.appendChild(note);
  }

  function renderContext(d) {
    const host = $("context");
    const ids = ctxOf(d.id);
    if (d.external) {
      const mr = monRow(d.id, S.round);
      if (mr) {
        const items = [["Value", mr.val], ["Reference period", mr.per], ["Detail", mr.cmp], ["Data status", mr.st], ["Note", mr.note]].filter(x => x[1]);
        host.innerHTML = items.map(x => `<div class="ctxrow"><span>${esc(x[0])}</span><span></span><span class="bl" style="grid-column:span 2">${esc(x[1])}</span></div>`).join("");
        return;
      }
      const e = ext(d.id, S.round);
      host.innerHTML = e ? `<div class="ctxrow"><span>${esc(e.label || d.name)}</span><span></span><span class="v">${e.v}</span><span class="bl">${esc(e.note || "")}</span></div>`
        : `<p class="note">No value yet. Add the ${esc(d.id)} row for this issue to Data (long) in the indicator template and rerun.</p>`;
      return;
    }
    if (!ids.length) { host.innerHTML = `<p class="note">No related measures.</p>`; return; }
    host.innerHTML = ids.map(m => {
      const r = get(S.round, m), t = MEAS[m].type, b = baseOf(m);
      const v = r ? r.v : null, w = t === "pct" && v !== null ? Math.min(100, v) : 0;
      return `<div class="ctxrow"><span>${esc(MEAS[m].label)}</span><div class="bar">${t === "pct" ? `<div style="width:${w}%"></div>` : ""}</div><span class="v">${fmt(v, m)}</span>` +
        (b ? `<span class="bl">${esc(baseLab(b))} baseline: ${fmt(b.v, m)}</span>` : "") + `</div>`;
    }).join("");
  }

  function renderMethod(d) {
    const rows = [["How it is calculated", d.how], ["Unit, geography", d.unit], ["Comparator", d.comparator], ["Questionnaire items", d.items],
      ["Frequency, lag", d.freq], ["Status bands", d.status ? ST.map(s => `${s}: ${d[s]}`).join("; ") : d.Normal], ["Data source", d.source],
      ["Decision matrix stage", d.stage], ["Hotspot flag", d.hotspot], ["Notes", d.notes]].filter(r => r[1]);
    let extra = "";
    if (d.id === "5.4a") extra = `<dt>This dashboard</dt><dd>Uses Cambodia cut-offs ${D.settings.fcs_cut[0]} and ${D.settings.fcs_cut[1]} (as in Data_Check.sps). The template asks the team to fix one set: results with 28/42 and 21/35 are shown under related measures.</dd>`;
    if (d.id === "5.10a") extra = `<dt>This dashboard</dt><dd>Uses LCS-FS: a household counts only if it used the strategies to buy food (G03), as for CARI and IPC. Households that did not cope to buy food are counted as not coping. The template definition above also describes the essential-needs version (LCS-EN); the dashboard does not show it.</dd>`;
    if (d.id === "5.1a") extra = `<dt>This dashboard</dt><dd>A household with two or three of these shocks is counted once, so 5.1a is smaller than the sum of the three shocks shown under related measures.</dd>`;
    if (d.external) extra = `<dt>This dashboard</dt><dd>Value and status are read from Data (long) in the indicator template: the national row of the issue month this survey round belongs to (survey_rounds.csv), or the latest earlier issue.</dd>`;
    $("method").innerHTML = `<summary>Method and definition (from the indicator template)</summary><dl>${rows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}${extra}</dl>`;
  }

  // trend with status bands and confidence ribbon
  function renderTrend(d) {
    const host = $("trend"); host.innerHTML = ""; $("trendLegend").innerHTML = "";
    $("trendTitle").textContent = `Trend across rounds`;
    if (d.external) {
      if (!MON) { host.innerHTML = `<p class="note">Indicator template data not loaded.</p>`; return; }
      $("trendTitle").textContent = "By issue (Data (long), indicator template)";
      const iss = MON.issues, rows = iss.map(i => MON.rows.find(x => x.id === d.id && x.gt === "national" && x.i === i) || null);
      const mi = (MON.indicators || []).find(x => x.id === d.id) || {};
      F.lineChart(host, { labels: iss.map(F.issueLabel), height: 230, aria: `${d.name} by issue`, zero: false,
        fmt: v => pctChg(v),
        series: [{ name: "% change", color: "var(--text-primary)", values: rows.map(x => (x ? x.v : null)), hollow: rows.map(x => x && x.sim), levels: rows.map(x => (x ? x.lvl : null)) }],
        bands: mi.edges ? { edges: mi.edges } : null,
        tipTitle: k => `${F.issueLabel(iss[k])} issue${rows[k] && rows[k].per ? ", data " + rows[k].per : ""}` });
      $("trendLegend").innerHTML = `<span>Hollow points are simulated placeholders in the template.</span>`;
      return;
    }
    const W = host.clientWidth || 600, H = 250, m = { t: 12, r: 16, b: 26, l: 44 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b, R = D.rounds;
    const nat = R.map(r => get(r, d.id));
    const zs = S.zones ? ZONES.map((z, j) => ({ z, c: ZCOL[j], v: R.map(r => { const x = get(r, d.id, "Ecozone", z); return x ? x.v : null; }) })) : [];
    const all = [...nat.map(x => x && x.v !== null ? x.v + 1.96 * (x.se || 0) : 0), ...zs.flatMap(s => s.v.filter(v => v !== null))];
    const base = baseOf(d.id);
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
      const t = el("text", { x: m.l + 6, y: y(base.v) - 5, style: "fill:var(--text-primary);font-size:10.5px" }, svg); t.textContent = `${baseLab(base)} baseline ${fmt(base.v, d.id)}`;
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
    if (!s.options.length) { for (const d of DIMS) s.add(new Option("By " + d.toLowerCase(), d)); s.onchange = () => { S.dim = s.value; renderBreakdown(IND[S.ind]); writeHash(); }; }
    s.value = S.dim;
  }
  function renderBreakdown(d) {
    const host = $("breakdown"); host.innerHTML = "";
    if (d.external) { $("dimNote").textContent = ""; host.innerHTML = `<p class="note">No breakdown for this indicator.</p>`; return; }
    const rows = groupsOf(S.round, d.id, S.dim);
    const shown = rows.filter(r => r.v !== null).sort((a, b) => b.v - a.v);
    const hidden = rows.filter(r => r.v === null);
    const anyZb = S.dim === "Ecozone" && ZONES.some(z => baseOf(d.id, z));
    const mixed = shown.some(r => r.proxy) && (shown.some(r => r.of) || (nat && nat.of));
    $("dimNote").textContent = `Dot = share of households, line = 95% confidence interval, dashed line = Cambodia.` + (anyZb ? " Hollow diamond = CSES baseline for the ecozone." : "") + (mixed ? " Hollow dot = raw-score proxy (no FAO Rasch value entered for that group): not comparable with the official values." : "") +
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
      const lab = el("text", { x: lw - 10, y: cy + 4, "text-anchor": "end", style: "fill:var(--text-primary);font-size:12px" }, svg);
      const nm = mixed && r.proxy ? r.name + " (proxy)" : r.name;
      lab.textContent = nm.length > 28 ? nm.slice(0, 27) + "…" : nm;
      if (r.se) el("line", { x1: x(r.v - 1.96 * r.se), x2: x(r.v + 1.96 * r.se), y1: cy, y2: cy, stroke: "var(--text-secondary)", "stroke-width": 2, "stroke-linecap": "round" }, svg);
      const zb = S.dim === "Ecozone" ? baseOf(d.id, r.g) : null;
      if (zb) el("path", { d: `M${x(zb.v)},${cy - 6} L${x(zb.v) + 6},${cy} L${x(zb.v)},${cy + 6} L${x(zb.v) - 6},${cy} Z`, fill: "none", stroke: "var(--text-primary)", "stroke-width": 1.5 }, svg);
      const dotFill = d.status ? stColor(r.st) : "var(--accent)";
      el("circle", mixed && r.proxy ? { cx: x(r.v), cy, r: 5.5, fill: "var(--surface-1)", stroke: dotFill, "stroke-width": 2.5 } : { cx: x(r.v), cy, r: 6.5, fill: dotFill, stroke: "var(--surface-1)", "stroke-width": 2 }, svg);
      const t = el("text", { x: W - 4, y: cy + 4, "text-anchor": "end", class: "num", style: "fill:var(--text-primary);font-weight:600" }, svg); t.textContent = fmt(r.v, d.id);
      const hit = el("rect", { x: 0, y: cy - rh / 2, width: W, height: rh, fill: "transparent" }, svg);
      hit.onmousemove = ev => showTip(`<b>${esc(r.name)}</b><div class="r"><span>Value</span><span>${fmt(r.v, d.id)}</span></div>` +
        (r.se ? `<div class="r"><span>95% CI</span><span>${Math.max(0, r.v - 1.96 * r.se).toFixed(1)} to ${(r.v + 1.96 * r.se).toFixed(1)}</span></div>` : "") +
        `<div class="r"><span>Interviews</span><span>${r.n}</span></div>` + (d.status ? `<div class="r"><span>Status</span><span>${r.st !== null ? ST[r.st] : "n/a"}</span></div>` : "") +
        (zb ? `<div class="r"><span>${esc(baseLab(zb))}</span><span>${fmt(zb.v, d.id)}</span></div>` : "") +
        (r.of ? `<div class="r"><span>Estimate</span><span>${esc(r.of)}</span></div>` : r.proxy ? `<div class="r"><span>Estimate</span><span>raw-score proxy</span></div>` : ""), ev);
      hit.onmouseleave = hideTip;
    });
  }

  // ------------------------------------------------------------------ map (ecozone values)
  // Provinces are coloured by their ecozone's result; each ecozone's value is written once, on one province.
  const ZONE_LABEL_AT = { "Phnom Penh": "KH12", "Plain": "KH03", "Tonle Sap": "KH06", "Plateau/Mountain": "KH10", "Coastal": "KH07" };
  function renderMap(d) {
    const host = $("map"); host.innerHTML = "";
    $("mapTitle").textContent = `By ecozone, ${F.roundLabel(S.round, true)}`;
    const seg = $("mapMode"); seg.innerHTML = "";
    if (d.external) { $("mapLegend").innerHTML = ""; host.innerHTML = `<p class="note">National indicator only.</p>`; return; }
    if (GEO) for (const [k, lab] of [["geo", "Map"], ["tile", "Tile grid"]]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = lab; b.setAttribute("aria-pressed", S.mapMode === k);
      b.onclick = () => { S.mapMode = k; renderMap(IND[S.ind]); }; seg.appendChild(b);
    }
    const zoneOf = (D.info[S.round] || {}).zone_of || {};
    const zr = Object.fromEntries(groupsOf(S.round, d.id, "Ecozone").map(r => [r.g, r]));
    const vals = Object.values(zr).filter(r => r.v !== null).map(r => r.v);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const qcls = v => Math.min(4, Math.floor(((v - lo) / ((hi - lo) || 1)) * 5));
    const fill = r => !r || r.v === null ? null : d.status ? stColor(r.st) : Q[qcls(r.v)];
    const ink = r => !r || r.v === null ? "var(--text-secondary)" : d.status ? stInk(r.st) : (qcls(r.v) >= 2 ? "#ffffff" : "#0b0b0b");
    const lg = d.status ? ST.map((s, i) => `<span><i class="box" style="background:${stColor(i)}"></i>${s}</span>`).join("")
      : [0, 1, 2, 3, 4].map(i => `<span><i class="box" style="background:${Q[i]}"></i>${fmt(lo + (hi - lo) * i / 5, d.id)} to ${fmt(lo + (hi - lo) * (i + 1) / 5, d.id)}</span>`).join("");
    // colours = status only; ecozone values as plain text (no swatches, so they are not read as zone colours)
    $("mapLegend").innerHTML = lg + `<span><i style="display:inline-block;width:18px;height:0;border-top:2.5px solid var(--text-primary);vertical-align:middle;margin-right:6px"></i>Ecozone border</span>` +
      `<span style="flex-basis:100%;height:0"></span><span class="note" style="margin:0">Ecozone values: ` +
      ZONES.map(z => { const r = zr[z]; return `${esc(z)} <b>${r && r.v !== null ? fmt(r.v, d.id) : "n/a"}</b>${d.status && r && r.st !== null && r.st !== undefined ? ` (${ST[r.st]})` : ""}`; }).join(" · ") + `</span>`;
    const cells = {};
    for (const [pc, t] of Object.entries(F.TILES)) {
      const z = zoneOf[pc], r = z ? zr[z] : null;
      const tip = `<b>${esc(z || t[2])}</b>` + (z ? `<div class="r"><span>Province</span><span>${esc(t[2])}</span></div>` : "") +
        (r ? (r.v !== null ? `<div class="r"><span>Value</span><span>${fmt(r.v, d.id)}</span></div>` +
          (r.se ? `<div class="r"><span>95% CI</span><span>${Math.max(0, r.v - 1.96 * r.se).toFixed(1)} to ${(r.v + 1.96 * r.se).toFixed(1)}</span></div>` : "") +
          (d.status ? `<div class="r"><span>Status</span><span>${r.st !== null ? ST[r.st] : ""}</span></div>` : "") : `<div>Not published</div>`) +
          `<div class="r"><span>Interviews</span><span>${r.n}</span></div>` + (r.proxy ? `<div class="r"><span>Estimate</span><span>raw-score proxy</span></div>` : r.of ? `<div class="r"><span>Estimate</span><span>${esc(r.of)}</span></div>` : "") : `<div>No interviews</div>`) +
        (z && baseOf(d.id, z) ? `<div class="r"><span>${esc(baseLab(baseOf(d.id, z)))}</span><span>${fmt(baseOf(d.id, z).v, d.id)}</span></div>` : "");
      const lab = z && ZONE_LABEL_AT[z] === pc && r && r.v !== null ? fmt(r.v, d.id) : "";
      cells[pc] = { fill: fill(r), ink: ink(r), label: lab, tip };
    }
    F.provinceMap(host, cells, { mode: GEO ? S.mapMode : "tile", aria: `${d.name} by ecozone`, maxWidth: 820, zoneBorders: true, groups: zoneOf });
    const note = document.createElement("p"); note.className = "note";
    note.textContent = "Each province is coloured by its ecozone's result (the survey is not large enough for province results). Hover for the ecozone's value, confidence interval and interviews.";
    host.appendChild(note);
  }

  // ------------------------------------------------------------------ matrix
  function renderMatrix() {
    const seg = $("matrixMode"); seg.innerHTML = "";
    for (const k of ["Ecozone", "IDPoor", "Head of household"]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = k; b.setAttribute("aria-pressed", S.matrix === k);
      b.onclick = () => { S.matrix = k; renderMatrix(); }; seg.appendChild(b);
    }
    const cols = D.indicators.filter(d => d.status && !d.external);
    const groups = [...new Map(groupsOf(S.round, cols[0].id, S.matrix).map(r => [r.g, r.name])).entries()]
      .sort((a, b) => S.matrix === "Ecozone" ? ZONES.indexOf(a[1]) - ZONES.indexOf(b[1]) : a[1].localeCompare(b[1]));
    let h = `<table class="matrix"><tr><th class="rowh"></th>${cols.map(d => `<th class="${d.id === S.ind ? "sel" : ""}" data-id="${d.id}" title="${esc(d.name)}">${d.id}<br>${esc(SHORT[d.id] || shortName(d))}</th>`).join("")}</tr>`;
    const rowHtml = (lab, dim, g, cls) => `<tr class="${cls || ""}"><th class="rowh">${esc(lab)}</th>` + cols.map(d => {
      const r = get(S.round, d.id, dim, g);
      if (!r || r.v === null) return `<td class="cell sup" data-id="${d.id}" title="Not published${r ? ": " + r.n + " interviews" : ""}">${r ? "n=" + r.n : ""}</td>`;
      return `<td class="cell" tabindex="0" data-id="${d.id}" style="background:${stColor(r.st)};color:${stInk(r.st)}" title="${esc(lab)}, ${esc(d.name)}: ${fmt(r.v, d.id)} (${r.st !== null ? ST[r.st] : ""}), n=${r.n}">${fmt(r.v, d.id)}</td>`;
    }).join("") + `</tr>`;
    h += rowHtml("Cambodia", "National", "Cambodia", "nat");
    for (const [g, nm] of groups) h += rowHtml(nm, S.matrix, g);
    $("matrix").innerHTML = h + "</table>";
    $("matrix").querySelectorAll("[data-id]").forEach(c => { c.onclick = () => select(c.dataset.id); c.onkeydown = e => { if (e.key === "Enter") select(c.dataset.id); }; });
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
      const c = change(x.d.id, r), b = baseOf(x.d.id);
      let s = `${MEAS[x.d.id].label}: ${fmt(x.mv.v, x.d.id)} of households (${ST[x.mv.st]})`;
      if (b) s += `, against ${fmt(b.v, x.d.id)} in the ${baseLab(b)} baseline`;
      if (c) s += c.sig ? `, ${c.d > 0 ? "up" : "down"} ${Math.abs(c.d).toFixed(1)} points since ${c.prev}` : `, no significant change since ${c.prev}`;
      if (x.d.id === "5.15a") s += x.mv.official ? ` (FAO Rasch method, ${x.mv.src})` : " (proxy from the raw FIES score; the FAO Rasch estimate is pending)";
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
    const zs = ["Cambodia", ...ZONES].map(z => ({ z, r: z === "Cambodia" ? get(S.round, "5.15a") : get(S.round, "5.15a", "Ecozone", z) }));
    const done = zs.filter(x => x.r && x.r.of);
    $("external").innerHTML = `<div class="ext"><span class="nm"><b>5.15a</b> FIES, FAO Rasch method</span><span class="vl">${done.length ? `${done.length} of 6 areas` : `<span class="pill na">Not entered</span>`}</span>` +
      `<span class="sm">${done.length ? "Entered for: " + done.map(x => esc(x.z)).join(", ") + ". Other areas show the raw-score proxy." : `Round ${esc(S.round)} shows the raw-score proxy (4 or more of 8 = moderate or severe). Run the FAO FIES app or RM.weights on Section H, put the prevalence in fies_rasch.csv, then rerun the pipeline.`}</span></div>`;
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
      `Confidence intervals use a design effect of ${D.settings.deff}. Groups with fewer than ${D.settings.min_n} interviews are not published. ${Object.keys(BASE).length ? `Baselines from cses_baseline.csv${Object.values(BASE).some(b => b.prelim) ? " (some preliminary)" : ""}. ` : ""}` +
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
