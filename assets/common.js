/* Shared parts of the Cambodia Food Security Monitor: navigation, theme, tooltip,
   level colours, line charts with status bands, and province maps. No external libraries. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const M = window.FSN_MON || null;
  const LEVELS = ["Normal", "Watch", "Alert", "High", "Very High"];
  const ICON = ["✓", "!", "!!", "▲", "▲▲"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const store = {
    get(k, d) { try { const v = localStorage.getItem("fsn-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("fsn-" + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };

  // theme first, so the page does not flash
  const THEMES = ["auto", "light", "dark"];
  function applyTheme(t) { if (t === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", t); }
  applyTheme(store.get("theme", "auto"));

  const $ = id => document.getElementById(id);
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function fmtNum(v, digits) {
    if (v === null || v === undefined || Number.isNaN(v)) return "n/a";
    const a = Math.abs(v);
    if (a >= 1000) return Math.round(v).toLocaleString("en-US");
    const d = digits !== undefined ? digits : a >= 100 ? 0 : a >= 10 ? 1 : 2;
    return v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: d });
  }
  const issueLabel = i => { if (!i) return ""; const [y, m] = i.split("-"); return `${MONTHS[+m - 1]} ${y}`; };
  const lvlColor = l => (l === null || l === undefined ? "var(--stc)" : `var(--st${l})`);
  const lvlInk = l => (l === null || l === undefined ? "#ffffff" : `var(--st${l}-ink)`);
  function pill(l, label) {
    if (l === null || l === undefined) {
      if (label && /context|no level/i.test(label)) return `<span class="pill ctx">${esc(label === "No level" ? "No level" : "Context")}</span>`;
      return `<span class="pill na">${esc(label || "No value")}</span>`;
    }
    return `<span class="pill" style="background:${lvlColor(l)};color:${lvlInk(l)}"><span class="ic">${ICON[l]}</span>${LEVELS[l]}</span>`;
  }

  // ---------------- tooltip
  let tip;
  function showTip(html, ev) {
    if (!tip) { tip = document.createElement("div"); tip.className = "tip"; tip.setAttribute("role", "tooltip"); document.querySelector(".viz-root").appendChild(tip); }
    tip.innerHTML = html; tip.style.display = "block";
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = Math.max(4, x) + "px"; tip.style.top = Math.max(4, y) + "px";
  }
  function hideTip() { if (tip) tip.style.display = "none"; }

  // ---------------- navigation
  const NAV = [["0", "Overview", "index.html"], ["1", "1 Climate and water", "section.html#s=1"], ["2", "2 Agriculture", "section.html#s=2"],
    ["3", "3 Macro and prices", "section.html#s=3"], ["4", "4 Food basket", "section.html#s=4"], ["5", "5 Households", "households.html"]];
  function page(id) {
    const top = $("top");
    if (!top) return;
    const t = store.get("theme", "auto");
    top.innerHTML = `<div class="wrap top-in"><a class="brand" href="index.html"><span class="eyebrow">Joint FSN Risk Monitoring</span><span class="brand-t">Cambodia Food Security Monitor</span></a>` +
      `<nav class="nav" aria-label="Sections">${NAV.map(([k, lab, href]) => `<a href="${href}" data-k="${k}" class="${k === id ? "on" : ""}" ${k === id ? 'aria-current="page"' : ""}>${lab}</a>`).join("")}</nav>` +
      `<button type="button" class="ghost" id="themeBtn" title="Switch light or dark">Theme: ${t[0].toUpperCase() + t.slice(1)}</button></div>`;
    $("themeBtn").onclick = () => {
      const n = THEMES[(THEMES.indexOf(store.get("theme", "auto")) + 1) % 3];
      store.set("theme", n); applyTheme(n); $("themeBtn").textContent = "Theme: " + n[0].toUpperCase() + n.slice(1);
      window.dispatchEvent(new Event("fsn-theme"));
    };
    top.querySelectorAll(".nav a[data-k]").forEach(a => {
      const k = a.dataset.k;
      if (k >= "1" && k <= "4") a.onclick = ev => { if (location.pathname.endsWith("section.html")) { ev.preventDefault(); location.hash = "s=" + k; } };
    });
  }
  function setActive(id) { document.querySelectorAll(".nav a").forEach(a => { const on = a.dataset.k === id; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }); }

  // ---------------- issue + simulated settings shared across pages
  function defaultIssue() {
    if (!M) return null;
    const saved = store.get("issue", null);
    if (saved && M.issues.includes(saved)) return saved;
    const now = new Date(), cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const past = M.issues.filter(i => i <= cur);
    return past.length ? past[past.length - 1] : M.issues[M.issues.length - 1];
  }
  const simMode = () => (M && M.simMode) || "show";
  const simKey = () => (simMode() === "hide" ? "simH" : "sim");
  const showSim = () => simMode() === "remove" ? false : store.get(simKey(), simMode() !== "hide");
  // hide the "Show simulated placeholders" box when nothing simulated is left
  document.addEventListener("DOMContentLoaded", () => {
    const c = document.getElementById("simChk");
    if (c && M && (simMode() === "remove" || !M.rows.some(r => r.sim))) { const l = c.closest("label"); if (l) l.hidden = true; }
  });

  // ---------------- scales
  function niceTicks(lo, hi, count) {
    if (!(hi > lo)) { hi = lo + 1; }
    const raw = (hi - lo) / (count || 4), p = Math.pow(10, Math.floor(Math.log10(raw)));
    let step = 10 * p;
    for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= raw) { step = f * p; break; }
    const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, out = [];
    for (let v = a; v <= b + step / 2; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }

  /* Line chart. opt = { labels:[], series:[{name,color,values,dash,width,hollow:[bool],levels:[lvl]}], bands:{edges,dir},
     height, fmt, tipTitle(i), ref:[{v,label}], aria, xEvery } */
  function lineChart(host, opt) {
    host.innerHTML = "";
    const W = host.clientWidth || 600, H = opt.height || 240, m = { t: 14, r: 18, b: 26, l: 52 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b, L = opt.labels, n = L.length;
    const fmt = opt.fmt || (v => fmtNum(v));
    const vals = opt.series.flatMap(s => s.values.filter(v => v !== null && v !== undefined && !Number.isNaN(v)));
    if (!vals.length) { host.innerHTML = `<p class="note">No values yet for this chart.</p>`; return; }
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (opt.bands && opt.bands.edges) { const e = opt.bands.edges; lo = Math.min(lo, e[0], e[1]); hi = Math.max(hi, e[0], e[1]); }
    (opt.ref || []).forEach(r => { lo = Math.min(lo, r.v); hi = Math.max(hi, r.v); });
    if (opt.zero !== false && lo > 0 && lo < hi * 0.6) lo = 0;
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1;
    lo = lo === 0 ? 0 : lo >= 0 && lo - pad < 0 ? 0 : lo - pad; hi += pad;
    const tk = niceTicks(lo, hi, 4); lo = tk[0]; hi = tk[tk.length - 1];
    const ip = 10;   // inner padding so end points are not cut
    const x = i => m.l + ip + (n === 1 ? (iw - 2 * ip) / 2 : (i * (iw - 2 * ip)) / (n - 1));
    const y = v => m.t + ih - ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * ih;
    const svg = el("svg", { width: W, height: H, role: "img", "aria-label": opt.aria || "Chart" }, host);
    if (opt.bands && opt.bands.edges) {
      const e = opt.bands.edges, down = e[0] > e[e.length - 1];
      for (let i = 0; i < 5; i++) {
        let a, b;
        if (!down) { a = i === 0 ? -Infinity : e[i - 1]; b = i === 4 ? Infinity : e[i]; } else { a = i === 4 ? -Infinity : e[i]; b = i === 0 ? Infinity : e[i - 1]; }
        const ya = y(Math.max(a, lo)), yb = y(Math.min(b, hi));
        if (Math.max(a, lo) >= Math.min(b, hi)) continue;
        el("rect", { x: m.l, y: yb, width: iw, height: ya - yb, fill: lvlColor(i), style: "opacity:var(--band-alpha)" }, svg);
        if (ya - yb >= 13) { const t = el("text", { x: W - m.r - 4, y: yb + 11, "text-anchor": "end", style: "font-size:10px" }, svg); t.textContent = LEVELS[i]; }
      }
    }
    tk.forEach(v => {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: v === 0 ? "var(--axis)" : "var(--grid)" }, svg);
      const t = el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end", class: "num" }, svg); t.textContent = fmt(v, true);
    });
    const every = opt.xEvery || Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
    const lw = lab => lab.length * 6 + 8, picks = [];
    L.forEach((lab, i) => {
      const last = i === n - 1;
      if (!(i % every === 0 || last)) return;
      const anchor = last && n > 1 ? "end" : i === 0 && n > 1 ? "start" : "middle";
      const cx = anchor === "end" ? x(i) + ip : anchor === "start" ? x(i) - ip : x(i);
      const left = anchor === "end" ? cx - lw(lab) : anchor === "start" ? cx : cx - lw(lab) / 2;
      while (picks.length && picks[picks.length - 1].right > left) { if (last) picks.pop(); else return; }
      picks.push({ lab, cx, anchor, right: left + lw(lab) });
    });
    picks.forEach(p => { const t = el("text", { x: p.cx, y: H - 6, "text-anchor": p.anchor }, svg); t.textContent = p.lab; });
    (opt.ref || []).forEach(r => {
      el("line", { x1: m.l, x2: W - m.r, y1: y(r.v), y2: y(r.v), stroke: "var(--text-primary)", "stroke-dasharray": "3 3" }, svg);
      const t = el("text", { x: m.l + 6, y: y(r.v) - 5, style: "fill:var(--text-primary);font-size:10.5px" }, svg); t.textContent = r.label;
    });
    for (const s of opt.series) {
      let d = "", pen = false;
      s.values.forEach((v, i) => { if (v === null || v === undefined || Number.isNaN(v)) { pen = false; return; } d += (pen ? "L" : "M") + x(i) + "," + y(v); pen = true; });
      if (d) el("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 2, "stroke-dasharray": s.dash || null, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      if (s.points !== false) s.values.forEach((v, i) => {
        if (v === null || v === undefined || Number.isNaN(v)) return;
        const hollow = s.hollow && s.hollow[i];
        const fill = s.levels ? lvlColor(s.levels[i]) : s.color;
        el("circle", { cx: x(i), cy: y(v), r: s.r || 4.5, fill: hollow ? "var(--surface-1)" : fill, stroke: hollow ? fill : "var(--surface-1)", "stroke-width": hollow ? 2 : 2 }, svg);
      });
    }
    const cross = el("line", { y1: m.t, y2: m.t + ih, stroke: "var(--axis)", visibility: "hidden" }, svg);
    const hit = el("rect", { x: m.l - 10, y: m.t, width: iw + 20, height: ih, fill: "transparent" }, svg);
    hit.addEventListener("mousemove", ev => {
      const bx = svg.getBoundingClientRect().left; let bi = 0, bd = 1e9;
      for (let i = 0; i < n; i++) { const dd = Math.abs(ev.clientX - bx - x(i)); if (dd < bd) { bd = dd; bi = i; } }
      cross.setAttribute("x1", x(bi)); cross.setAttribute("x2", x(bi)); cross.setAttribute("visibility", "visible");
      let h = `<b>${esc(opt.tipTitle ? opt.tipTitle(bi) : L[bi])}</b>`;
      opt.series.forEach(s => {
        const v = s.values[bi]; if (v === null || v === undefined || Number.isNaN(v)) return;
        h += `<div class="r"><span><i class="sw" style="background:${s.color}"></i> ${esc(s.name)}</span><span>${fmt(v)}${s.levels && s.levels[bi] !== null && s.levels[bi] !== undefined ? ", " + LEVELS[s.levels[bi]] : ""}${s.hollow && s.hollow[bi] ? " (sim.)" : ""}</span></div>`;
      });
      showTip(h, ev);
    });
    hit.addEventListener("mouseleave", () => { cross.setAttribute("visibility", "hidden"); hideTip(); });
  }

  // ---------------- province map (tile grid, or real boundaries from data/boundaries.js)
  const TILES = {
    KH22: [1, 0, "Oddar Meanchey"], KH13: [2, 0, "Preah Vihear"], KH19: [3, 0, "Stung Treng"], KH16: [4, 0, "Ratanak Kiri"],
    KH01: [0, 1, "Banteay Meanchey"], KH17: [1, 1, "Siem Reap"], KH06: [2, 1, "Kampong Thom"], KH10: [3, 1, "Kratie"], KH11: [4, 1, "Mondul Kiri"],
    KH24: [0, 2, "Pailin"], KH02: [1, 2, "Battambang"], KH04: [2, 2, "Kampong Chhnang"], KH03: [3, 2, "Kampong Cham"], KH25: [4, 2, "Tboung Khmum"],
    KH15: [1, 3, "Pursat"], KH05: [2, 3, "Kampong Speu"], KH12: [3, 3, "Phnom Penh"], KH14: [4, 3, "Prey Veng"], KH20: [5, 3, "Svay Rieng"],
    KH09: [1, 4, "Koh Kong"], KH07: [2, 4, "Kampot"], KH08: [3, 4, "Kandal"], KH21: [3, 5, "Takeo"], KH18: [1, 5, "Preah Sihanouk"], KH23: [2, 5, "Kep"],
  };
  // ---- point icons for overlay layers (icon column in layers.csv); s = full width in px
  const ICONS = ["circle", "square", "diamond", "triangle", "cross", "star", "school", "hospital", "pin"];
  function iconPath(icon, x, y, s) {
    const h = s / 2, f = v => v.toFixed(1);
    switch (icon) {
      case "square": return `M${f(x - h)},${f(y - h)}h${f(s)}v${f(s)}h${f(-s)}z`;
      case "diamond": return `M${f(x)},${f(y - h * 1.2)}L${f(x + h * 1.2)},${f(y)}L${f(x)},${f(y + h * 1.2)}L${f(x - h * 1.2)},${f(y)}z`;
      case "triangle": return `M${f(x)},${f(y - h * 1.15)}L${f(x + h * 1.15)},${f(y + h * .85)}L${f(x - h * 1.15)},${f(y + h * .85)}z`;
      case "cross": { const t = s / 3; return `M${f(x - t / 2)},${f(y - h)}h${f(t)}v${f(h - t / 2)}h${f(h - t / 2)}v${f(t)}h${f(-(h - t / 2))}v${f(h - t / 2)}h${f(-t)}v${f(-(h - t / 2))}h${f(-(h - t / 2))}v${f(-t)}h${f(h - t / 2)}z`; }
      case "star": { let d = ""; for (let i = 0; i < 10; i++) { const r = i % 2 ? h * .45 : h * 1.15, a = -Math.PI / 2 + i * Math.PI / 5; d += (i ? "L" : "M") + f(x + r * Math.cos(a)) + "," + f(y + r * Math.sin(a)); } return d + "z"; }
      case "school": // house with a door cut out
        return `M${f(x - h)},${f(y + h)}V${f(y - h * .15)}L${f(x)},${f(y - h * 1.1)}L${f(x + h)},${f(y - h * .15)}V${f(y + h)}z` +
               `M${f(x - h * .28)},${f(y + h)}V${f(y + h * .2)}h${f(h * .56)}V${f(y + h)}z`;
      case "hospital": { // square with a cross cut out
        const t = s * .22, a = s * .32;
        return `M${f(x - h)},${f(y - h)}h${f(s)}v${f(s)}h${f(-s)}z` +
               `M${f(x - t / 2)},${f(y - a)}v${f(a - t / 2)}h${f(-(a - t / 2))}v${f(t)}h${f(a - t / 2)}v${f(a - t / 2)}h${f(t)}v${f(-(a - t / 2))}h${f(a - t / 2)}v${f(-t)}h${f(-(a - t / 2))}v${f(-(a - t / 2))}z`; }
      case "pin": return `M${f(x)},${f(y)}L${f(x - h * .8)},${f(y - h * 1.3)}A${f(h * .9)},${f(h * .9)} 0 1 1 ${f(x + h * .8)},${f(y - h * 1.3)}z`;
      default: return `M${f(x - h)},${f(y)}a${f(h)},${f(h)} 0 1,0 ${f(s)},0a${f(h)},${f(h)} 0 1,0 ${f(-s)},0z`; // circle
    }
  }
  const DEF_ICON = { school: "school", health: "hospital", other: "diamond" };
  const DEF_SIZE = { school: 6, health: 7, other: 6 };
  const layerIcon = l => (ICONS.includes(l.icon) ? l.icon : DEF_ICON[l.style] || "circle");

  // ---- overlay layers (roads, water, schools, health facilities ...) from data/layers.js
  function drawLayers(svg, P, LAY) {
    const on = store.get("layers", {});
    const order = { water: 0, other: 1, road: 2, school: 3, health: 4 };
    const vis = LAY.filter(l => (on[l.id] !== undefined ? on[l.id] : l.show)).sort((a, b) => (order[a.style] ?? 1) - (order[b.style] ?? 1));
    if (!vis.length) return;
    const g = el("g", { class: "overlays" }, svg);
    const path = rings => rings.map(r => r.map(([a, b], i) => { const [x, y] = P(a, b); return (i ? "L" : "M") + x.toFixed(1) + "," + y.toFixed(1); }).join("")).join("");
    for (const l of vis) {
      const lg = el("g", { class: "ov " + l.style }, g);
      if (l.color) lg.style.setProperty("--ov-c", l.color);
      let lines = "", polys = "";
      const pts = [];
      for (const f of l.features) {
        if (f.t === "LineString") lines += path([f.c]);
        else if (f.t === "MultiLineString") lines += path(f.c);
        else if (f.t === "Polygon") polys += path(f.c) + "Z";
        else if (f.t === "MultiPolygon") f.c.forEach(p => { polys += path(p) + "Z"; });
        else if (f.t === "Point") pts.push([f.c, f]);
        else if (f.t === "MultiPoint") f.c.forEach(c => pts.push([c, f]));
      }
      if (polys) el("path", { d: polys, class: "ovfill", "fill-rule": "evenodd", "pointer-events": "none" }, lg);
      if (lines) el("path", { d: lines, class: "ovline", fill: "none", "pointer-events": "none" }, lg);
      if (pts.length) {
        const pg = el("g", { class: "ovpts" }, lg);
        for (const [c, f] of pts) {
          const [x, y] = P(c[0], c[1]);
          const m = el("path", { d: iconPath(layerIcon(l), x, y, l.size || DEF_SIZE[l.style] || 6), class: "pt", "fill-rule": "evenodd" }, pg);
          m.dataset.n = f.n || ""; m.dataset.k = f.k || "";
        }
        pg.addEventListener("mousemove", ev => {
          const t = ev.target; if (!t.dataset || t.dataset.n === undefined) return;
          showTip(`<b>${esc(t.dataset.n || l.label)}</b><div>${esc(l.label)}${t.dataset.k ? ", " + esc(t.dataset.k) : ""}</div>`, ev);
        });
        pg.addEventListener("mouseleave", hideTip);
      }
    }
  }

  // ---- label placement on real boundaries
  function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); }
  function thin(r, max) { if (r.length <= max) return r; const k = Math.ceil(r.length / max), o = []; for (let i = 0; i < r.length; i += k) o.push(r[i]); return o; }
  function inside(pt, rings) {   // even-odd over all rings (holes excluded)
    let c = false;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > pt[1]) !== (r[j][1] > pt[1]) && pt[0] < ((r[j][0] - r[i][0]) * (pt[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    }
    return c;
  }
  function edgeDist(pt, rings) {
    let m = Infinity;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j], [bx, by] = r[i], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l)) : 0;
      const ex = ax + t * dx - pt[0], ey = ay + t * dy - pt[1]; m = Math.min(m, ex * ex + ey * ey);
    }
    return Math.sqrt(m);
  }
  // visual centre: the point inside the largest part that is farthest from its edges (grid search, two refinements)
  function visualCentre(polysScr) {
    let best = null, area = 0;
    for (const p of polysScr) { const a = ringArea(p[0]) - p.slice(1).reduce((s, r) => s + ringArea(r), 0); if (a > area) { area = a; best = p; } }
    if (!best) return null;
    const rings = best.map(r => thin(r, 260));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    rings[0].forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0, top = { p: [cx, cy], d: -1 };
    for (let pass = 0; pass < 3; pass++) {
      const n = 14;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
        const pt = [cx - w / 2 + (w * i) / n, cy - h / 2 + (h * j) / n];
        if (!inside(pt, rings)) continue;
        const dd = edgeDist(pt, rings);
        if (dd > top.d) top = { p: pt, d: dd };
      }
      cx = top.p[0]; cy = top.p[1]; w /= 4; h /= 4;
    }
    return top.d < 0 ? { p: [(x0 + x1) / 2, (y0 + y1) / 2], r: 0, area } : { p: top.p, r: top.d, area };
  }
  const SHORT_NAMES = { "Banteay Meanchey": "B. Meanchey", "Oddar Meanchey": "O. Meanchey", "Preah Sihanouk": "Sihanouk", "Ratanak Kiri": "Ratanakiri",
    "Mondul Kiri": "Mondulkiri", "Kampong Chhnang": "K. Chhnang", "Kampong Speu": "K. Speu", "Kampong Thom": "K. Thom", "Kampong Cham": "K. Cham", "Tboung Khmum": "Tbong Khmum" };
  function placeLabels(svg, items, W, H) {
    const lay = items.map(it => {
      const vc = visualCentre(it.scr); if (!vc) return null;
      const name = SHORT_NAMES[TILES[it.code] ? TILES[it.code][2] : it.code] || (TILES[it.code] ? TILES[it.code][2] : it.code);
      const fs = Math.max(9, Math.min(12, Math.sqrt(vc.area) / 11));
      const val = it.c && it.c.label ? it.c.label : "";
      const w = Math.max(name.length * fs * 0.56, val.length * (fs + 1) * 0.6) + 6, h = (val ? 2.25 : 1.2) * fs + 4;
      return { ...it, vc, name, val, fs, w, h, fits: vc.r * 2 >= h * 1.1 && vc.r * 3.2 >= w };
    }).filter(Boolean).sort((a, b) => b.vc.area - a.vc.area);
    const placed = [];
    const box = (x, y, l) => ({ x0: x - l.w / 2, x1: x + l.w / 2, y0: y - l.h / 2, y1: y + l.h / 2 });
    const hit = b => b.x0 < 2 || b.x1 > W - 2 || b.y0 < 2 || b.y1 > H - 2 || placed.some(q => !(b.x1 < q.x0 || b.x0 > q.x1 || b.y1 < q.y0 || b.y0 > q.y1));
    const g = el("g", { "pointer-events": "none", class: "maplabels" }, svg);
    for (const l of lay) {
      const [ax, ay] = l.vc.p;
      let pos = null;
      const tries = l.fits ? [[0, 0], [0, -l.h * 0.35], [0, l.h * 0.35]] : [];   // too small: always place outside with a leader
      for (const k of [1, 1.6, 2.3, 3.1]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) tries.push([dx * (l.w / 2 + 14) * k * 0.7, dy * (l.h / 2 + 10) * k * 0.8]);
      for (const [dx, dy] of tries) { const b = box(ax + dx, ay + dy, l); if (!hit(b)) { pos = [ax + dx, ay + dy, b]; break; } }
      if (!pos) pos = [ax, ay, box(ax, ay, l)];
      placed.push(pos[2]);
      const moved = !l.fits || Math.hypot(pos[0] - ax, pos[1] - ay) > 6;
      const ink = moved ? "var(--text-primary)" : (l.c && l.c.fill ? (l.c.ink || "#ffffff") : "var(--text-secondary)");
      const halo = moved ? "var(--surface-1)" : (l.c && l.c.fill ? l.c.fill : "var(--surface-1)");
      if (moved) {
        el("line", { x1: ax, y1: ay, x2: pos[0], y2: pos[1] + (pos[1] > ay ? -l.h / 2 : l.h / 2) * 0.9, stroke: "var(--text-secondary)", "stroke-width": 1 }, g);
        el("circle", { cx: ax, cy: ay, r: 2, fill: "var(--text-primary)" }, g);
      }
      const ty = l.val ? pos[1] - l.fs * 0.25 : pos[1] + l.fs * 0.35;
      const t1 = el("text", { x: pos[0], y: ty, "text-anchor": "middle", style: `fill:${ink};font-size:${l.fs}px;paint-order:stroke;stroke:${halo};stroke-width:2.6px;stroke-linejoin:round` }, g);
      t1.textContent = l.name;
      if (l.val) {
        const t2 = el("text", { x: pos[0], y: ty + l.fs * 1.12, "text-anchor": "middle", class: "num", style: `fill:${ink};font-size:${l.fs + 1}px;font-weight:700;paint-order:stroke;stroke:${halo};stroke-width:2.6px;stroke-linejoin:round` }, g);
        t2.textContent = l.val;
      }
    }
  }

  /* cells: { KHxx: {fill, ink, label, tip, hatch} } ; opt: {mode:'tile'|'geo', maxWidth, onClick(code), labels} */
  function provinceMap(host, cells, opt) {
    opt = opt || {};
    host.innerHTML = "";
    const GEO = window.FSN_GEO || null;
    const LAY = (window.FSN_LAYERS || []).filter(l => l.features && l.features.length);
    const geoMode = !!GEO && opt.mode !== "tile";
    if (geoMode && LAY.length && opt.layers !== false) {
      const on = store.get("layers", {});
      const bar = document.createElement("div"); bar.className = "layerbar";
      LAY.forEach(l => {
        const vis = on[l.id] !== undefined ? on[l.id] : l.show;
        const lab = document.createElement("label"); lab.className = "lchip" + (vis ? " on" : "");
        const isPt = l.features.some(f => f.t === "Point" || f.t === "MultiPoint");
        const sym = isPt
          ? `<svg class="lsym ov ${l.style}" viewBox="0 0 14 14"${l.color ? ` style="--ov-c:${esc(l.color)}"` : ""}><path class="pt" fill-rule="evenodd" d="${iconPath(layerIcon(l), 7, 7.5, 10)}"/></svg>`
          : `<span class="lsym ${l.style}"${l.color ? ` style="background:${esc(l.color)}"` : ""}></span>`;
        lab.innerHTML = `<input type="checkbox" ${vis ? "checked" : ""}>${sym}${esc(l.label)}`;
        lab.querySelector("input").onchange = e => { const o = store.get("layers", {}); o[l.id] = e.target.checked; store.set("layers", o); provinceMap(host, cells, opt); };
        bar.appendChild(lab);
      });
      host.appendChild(bar);
    }
    const W = Math.min(host.clientWidth || 700, opt.maxWidth || 760);
    const svg = el("svg", { width: W, role: "img", "aria-label": opt.aria || "Map of provinces" }, host);
    svg.style.display = "block"; svg.style.margin = "0 auto";
    const defs = el("defs", {}, svg);
    const pid = "hatch" + Math.random().toString(36).slice(2, 7);
    const pat = el("pattern", { id: pid, width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 6, height: 6, fill: "var(--nodata)" }, pat);
    el("line", { x1: 0, y1: 0, x2: 0, y2: 6, stroke: "var(--hatch)", "stroke-width": 1.5 }, pat);
    const bind = (g, code, name) => {
      const c = cells[code];
      g.addEventListener("mousemove", ev => showTip(c && c.tip ? c.tip : `<b>${esc(name || code)}</b>No value`, ev));
      g.addEventListener("mouseleave", hideTip);
      if (opt.onClick) { g.style.cursor = "pointer"; g.addEventListener("click", () => opt.onClick(code)); }
    };
    if (GEO && opt.mode !== "tile") {
      const feats = GEO.features || [], kx = Math.cos(12.5 * Math.PI / 180);
      const pcOf = f => { for (const v of Object.values(f.properties || {})) { const mm = String(v).match(/^KH(\d{2})$/); if (mm) return "KH" + mm[1]; } return null; };
      const polys = f => !f.geometry ? [] : f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      feats.forEach(f => polys(f).forEach(p => p.forEach(r => r.forEach(([a, b]) => { x0 = Math.min(x0, a * kx); x1 = Math.max(x1, a * kx); y0 = Math.min(y0, -b); y1 = Math.max(y1, -b); }))));
      const s = (W - 8) / (x1 - x0), H = (y1 - y0) * s + 8;
      svg.setAttribute("height", H);
      const P = (a, b) => [(a * kx - x0) * s + 4, (-b - y0) * s + 4];
      const lab = [];
      feats.forEach(f => {
        const code = pcOf(f), c = cells[code]; let d = "";
        const scr = polys(f).map(p => p.map(r => r.map(([a, b]) => P(a, b))));
        scr.forEach(p => p.forEach(r => { d += r.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + "," + y.toFixed(1)).join("") + "Z"; }));
        const g = el("g", { tabindex: 0 }, svg);
        el("path", { d, fill: c && c.fill ? c.fill : `url(#${pid})`, stroke: "var(--surface-1)", "stroke-width": 0.9, "fill-rule": "evenodd" }, g);
        if (c && c.hatch) el("path", { d, fill: `url(#${pid})`, opacity: 0.55, "pointer-events": "none" }, g);
        bind(g, code, f.properties && (f.properties.ADM1_EN || f.properties.name));
        if (opt.labels !== false && code) lab.push({ code, c, scr });
      });
      if (opt.layers !== false) drawLayers(svg, P, LAY);
      placeLabels(svg, lab, W, H);
      return;
    }
    const cols = 6, gap = 5, cw = Math.min(124, (W - gap * (cols - 1)) / cols), ch = Math.round(cw * 0.6), H = 6 * ch + 5 * gap;
    svg.setAttribute("height", H);
    const ox = (W - (cols * cw + (cols - 1) * gap)) / 2;
    for (const [code, [cx, cy, nm]] of Object.entries(TILES)) {
      const c = cells[code], x = ox + cx * (cw + gap), y = cy * (ch + gap), g = el("g", { tabindex: 0 }, svg);
      el("rect", { x, y, width: cw, height: ch, rx: 8, fill: c && c.fill ? c.fill : `url(#${pid})` }, g);
      if (c && c.hatch) el("rect", { x, y, width: cw, height: ch, rx: 8, fill: `url(#${pid})`, opacity: 0.55, "pointer-events": "none" }, g);
      const ink = c && c.fill ? (c.ink || "#ffffff") : "var(--text-secondary)";
      const nmS = cw < 104 ? nm.replace("Kampong", "K.").replace("Banteay Meanchey", "B. Meanchey").replace("Oddar Meanchey", "O. Meanchey").replace("Preah Sihanouk", "Sihanouk").replace("Ratanak Kiri", "Ratanakiri") : nm;
      const t1 = el("text", { x: x + 7, y: y + 15, style: `fill:${ink};font-size:${cw < 90 ? 9.5 : 10.5}px` }, g); t1.textContent = nmS;
      if (c && c.label) { const t2 = el("text", { x: x + 7, y: y + ch - 8, class: "num", style: `fill:${ink};font-size:${cw < 90 ? 12 : 14}px;font-weight:700` }, g); t2.textContent = c.label; }
      bind(g, code, nm);
    }
  }
  const provinceName = code => (TILES[code] ? TILES[code][2] : code);

  function levelLegend(extra) {
    return LEVELS.map((s, i) => `<span><i class="box" style="background:${lvlColor(i)}"></i>${s}</span>`).join("") + (extra || "");
  }
  function sparkline(host, vals, levels) {
    const W = 92, H = 24, n = vals.length, ok = vals.filter(v => v !== null);
    const svg = el("svg", { width: W, height: H, "aria-hidden": "true" }, host);
    if (!ok.length) return;
    const lo = Math.min(...ok), hi = Math.max(...ok), rng = hi - lo || 1;
    const x = i => (n === 1 ? W / 2 : 4 + (i * (W - 8)) / (n - 1)), y = v => H - 4 - ((v - lo) / rng) * (H - 8);
    let d = "", pen = false;
    vals.forEach((v, i) => { if (v === null) { pen = false; return; } d += (pen ? "L" : "M") + x(i) + "," + y(v); pen = true; });
    el("path", { d, fill: "none", stroke: "var(--text-secondary)", "stroke-width": 1.4, "stroke-linejoin": "round" }, svg);
    vals.forEach((v, i) => { if (v !== null && levels) el("circle", { cx: x(i), cy: y(v), r: 2.4, fill: lvlColor(levels[i]) }, svg); });
  }

  // survey round -> issue month, from survey_rounds.csv (data/settings.js); fallback: month of the last interview
  function roundIssue(r) {
    const set = window.FSN_SET && window.FSN_SET.rounds && window.FSN_SET.rounds[r];
    if (set) return set.issue;
    const hh = window.FSN_DATA; const d = hh && hh.info && hh.info[r] ? hh.info[r].dates || "" : "";
    return d ? d.slice(-10, -3) : null;
  }
  function roundLabel(r, long) {
    const set = window.FSN_SET && window.FSN_SET.rounds && window.FSN_SET.rounds[r];
    const lab = set ? set.label : issueLabel(roundIssue(r));
    return lab ? (long ? `${r} (${lab})` : `${r} ${lab}`) : r;
  }

  // display order from indicator_order.csv (data/settings.js); indicators not listed keep the template order, after the listed ones
  function sortIndicators(list) {
    const ord = (window.FSN_SET && window.FSN_SET.order) || [];
    if (!ord.length) return list;
    const pos = new Map(ord.map((id, i) => [id, i]));
    return list.map((d, i) => ({ d, i })).sort((a, b) => {
      const pa = pos.has(a.d.id) ? pos.get(a.d.id) : 1e6 + a.i, pb = pos.has(b.d.id) ? pos.get(b.d.id) : 1e6 + b.i;
      return pa - pb;
    }).map(x => x.d);
  }

  window.FSN = { roundIssue, roundLabel, sortIndicators, M, LEVELS, ICON, $, el, esc, fmtNum, issueLabel, lvlColor, lvlInk, pill, showTip, hideTip, page, setActive,
    store, defaultIssue, showSim, simKey, lineChart, provinceMap, provinceName, levelLegend, sparkline, niceTicks, TILES };
})();
