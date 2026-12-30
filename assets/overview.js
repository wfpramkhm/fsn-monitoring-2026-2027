/* Overview page: all sections for one issue, hotspots, key series, completeness. */
(function () {
  "use strict";
  const F = window.FSN, M = F.M, $ = F.$, esc = F.esc, L = F.LEVELS;
  const HH = window.FSN_DATA || null;
  F.page("0");
  if (!M) { document.querySelector("main").innerHTML = "<div class='card'><h2>No monitoring data yet</h2><p class='note'>Run monitor.py with the Indicators and Data Template.</p></div>"; return; }

  M.indicators = F.sortIndicators(M.indicators);   // order from indicator_order.csv
  const IND = Object.fromEntries(M.indicators.map(d => [d.id, d]));
  const IDX = new Map();
  for (const r of M.rows) IDX.set(`${r.i}|${r.id}|${r.gt}|${r.g}`, r);
  const nat = (i, id) => IDX.get(`${i}|${id}|national|KH`) || M.rows.find(r => r.i === i && r.id === id && r.gt === "national") || null;
  const S = { issue: F.defaultIssue(), sim: F.showSim(), mapMode: "geo" };
  const visible = r => r && (S.sim || !r.sim);
  const lv = r => (visible(r) ? r.lvl : null);
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("issue") && M.issues.includes(h.get("issue"))) S.issue = h.get("issue");

  // household survey round that belongs to an issue (round ends in the issue month)
  const surveyRound = i => {
    if (!HH || !HH.info) return null;
    return Object.keys(HH.info).find(r => F.roundIssue(r) === i) || null;
  };
  const surveyLevels = r => HH.indicators.filter(d => d.status && !d.external).map(d => {
    const v = HH.values.find(x => x.r === r && x.m === d.id && x.dim === "National");
    return { id: d.id, name: d.name, l: v ? v.st : null };
  });

  function sectionLevels(sec, i) {
    if (sec === "5") {
      const r = surveyRound(i);
      if (r) return { src: `survey round ${r}`, items: surveyLevels(r).map(x => ({ ...x, sim: false })) };
    }
    return { src: "Data (long)", items: M.indicators.filter(d => d.section === sec).map(d => { const r = nat(i, d.id); return { id: d.id, name: d.name, l: lv(r), sim: !!(r && r.sim), has: !!(r && r.v !== null && r.v !== undefined) || !!(r && r.lab && r.lab !== "Context (no level)") }; }) };
  }

  function renderControls() {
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
    const rs = M.rows.filter(r => r.i === S.issue && r.gt === "national");
    const sim = rs.filter(r => r.sim).length, b = $("simBanner");
    b.hidden = !sim;
    if (sim) b.innerHTML = `<b>${sim} of ${rs.length}</b> national values in the ${F.issueLabel(S.issue)} issue are <b>simulated placeholders</b>. ${S.sim ? "They are included and marked; untick \"Show simulated placeholders\" to see only observed data." : "They are hidden."}`;
  }

  function renderStages() {
    const host = $("stages"); host.innerHTML = "";
    for (const sec of ["1", "2", "3", "4", "5"]) {
      const s = M.sections[sec], lv5 = sectionLevels(sec, S.issue);
      const items = lv5.items, ls = items.map(x => x.l).filter(l => l !== null && l !== undefined);
      const counts = [0, 0, 0, 0, 0]; ls.forEach(l => counts[l]++);
      const top = ls.length ? Math.max(...ls) : null, alert = ls.filter(l => l >= 2).length;
      const worst = items.filter(x => x.l === top && top !== null).slice(0, 2);
      const a = document.createElement("a");
      a.className = "stage"; a.href = sec === "5" ? "households.html" : `section.html#s=${sec}&issue=${S.issue}`;
      a.innerHTML = `<div class="st-h"><span class="st-n">${sec}</span><span>${esc(s.title)}</span></div>` +
        `<div class="st-top">${top !== null ? F.pill(top) : `<span class="pill na">No levels</span>`}<span class="st-c">${alert ? `${alert} at Alert or worse` : "None at Alert or worse"}</span></div>` +
        (ls.length ? `<div class="mix thin">${counts.map((c, i) => c ? `<div style="flex:${c};background:${F.lvlColor(i)}" title="${c} at ${L[i]}"></div>` : "").join("")}</div>` : `<div class="mix thin empty"></div>`) +
        `<div class="st-w">${worst.map(w => `${esc(w.id)} ${esc(w.name.length > 52 ? w.name.slice(0, 51) + "…" : w.name)}`).join("<br>")}</div>` +
        `<div class="st-src">${ls.length} of ${items.length} indicators with a level. Source: ${esc(lv5.src)}</div>`;
      host.appendChild(a);
    }
  }

  function renderStageTime() {
    $("stLegend").innerHTML = F.levelLegend();
    let t = `<table class="tl big"><tr><th class="rowh"></th>${M.issues.map(i => `<th class="${i === S.issue ? "sel" : ""}" data-issue="${i}">${F.issueLabel(i).replace(" 20", " ’")}</th>`).join("")}</tr>`;
    for (const sec of ["1", "2", "3", "4", "5"]) {
      t += `<tr><th class="rowh"><span class="tid">${sec}</span> ${esc(M.sections[sec].title)}</th>`;
      for (const i of M.issues) {
        const x = sectionLevels(sec, i), ls = x.items.map(y => y.l).filter(l => l !== null && l !== undefined);
        const top = ls.length ? Math.max(...ls) : null, n = ls.filter(l => l >= 2).length;
        const simShare = x.items.length ? x.items.filter(y => y.sim).length / x.items.length : 0;
        t += `<td class="c ${simShare > 0.5 && S.sim ? "sim" : ""} ${i === S.issue ? "cur" : ""} ${top === null ? "empty" : ""}" data-issue="${i}" title="${esc(`${M.sections[sec].title}, ${F.issueLabel(i)}: highest ${top !== null ? L[top] : "none"}, ${n} at Alert or worse (${x.src})`)}">` +
          `<span style="background:${top !== null ? F.lvlColor(top) : "transparent"};color:${top !== null ? F.lvlInk(top) : "inherit"}">${top !== null ? n : ""}</span></td>`;
      }
      t += `</tr>`;
    }
    $("stageTime").innerHTML = t + "</table>";
    $("stageTime").querySelectorAll("[data-issue]").forEach(c => c.onclick = () => { S.issue = c.dataset.issue; F.store.set("issue", S.issue); render(); });
  }

  // ------------------------------------------------------------ hotspots
  const SURVEY_ZONE = { "Plain": "plains", "Tonle Sap": "tonle_sap", "Plateau/Mountain": "plateau_mountain", "Coastal": "coastal" };
  function flags() {
    const out = {};   // KHxx -> {hz:[], im:[]}
    const add = (code, kind, txt) => { (out[code] = out[code] || { hz: [], im: [] })[kind].push(txt); };
    const flagged = M.indicators.filter(d => d.flag && /^(HZ|IM)/.test(d.flag));
    const sr = surveyRound(S.issue);
    for (const d of flagged) {
      const kind = d.flag.startsWith("HZ") ? "hz" : "im";
      M.rows.filter(r => r.i === S.issue && r.id === d.id && r.gt === "province").forEach(r => {
        const l = lv(r); if (l !== null && l !== undefined && l >= 2) add(r.g, kind, `${d.flag} ${d.id} ${L[l]}${r.sim ? " (sim.)" : ""}`);
      });
      if (["5.4a", "5.9a"].includes(d.id)) {
        if (sr) {   // real survey values by ecozone
          HH.values.filter(v => v.r === sr && v.m === d.id && v.dim === "Ecozone" && v.st !== null && v.st >= 2).forEach(v => {
            (M.zones[SURVEY_ZONE[v.g]] || []).forEach(p => add("KH" + p, "im", `${d.flag} ${d.id} ${v.g} ${L[v.st]} (survey)`));
          });
        } else {
          M.rows.filter(r => r.i === S.issue && r.id === d.id && r.gt === "zone").forEach(r => {
            const l = lv(r); if (l !== null && l !== undefined && l >= 2) (M.zones[r.g] || []).forEach(p => add("KH" + p, "im", `${d.flag} ${d.id} ${r.gn} ${L[l]}${r.sim ? " (sim.)" : ""}`));
          });
        }
      }
    }
    return out;
  }
  function renderHot() {
    const fl = flags(), cells = {};
    const C = { both: ["var(--st3)", "#ffffff", "Hotspot"], hz: ["var(--s1)", "#ffffff", "Hazard flag only"], im: ["var(--s2)", "#0b0b0b", "Impact flag only"] };
    for (const code of Object.keys(F.TILES)) {
      const f = fl[code];
      const k = f ? (f.hz.length && f.im.length ? "both" : f.hz.length ? "hz" : "im") : null;
      cells[code] = { fill: k ? C[k][0] : "var(--surface-3)", ink: k ? C[k][1] : "var(--text-secondary)", label: f ? `${f.hz.length ? "H" + f.hz.length : ""}${f.hz.length && f.im.length ? " " : ""}${f.im.length ? "I" + f.im.length : ""}` : "",
        tip: `<b>${esc(F.provinceName(code))}</b>${k ? `<div>${C[k][2]}</div>` : "<div>No flag</div>"}${f ? [...f.hz, ...f.im].map(x => `<div class="r"><span>${esc(x)}</span></div>`).join("") : ""}` };
    }
    $("hotLegend").innerHTML = Object.values(C).map(c => `<span><i class="box" style="background:${c[0]}"></i>${c[2]}</span>`).join("") + `<span><i class="box" style="background:var(--surface-3)"></i>No flag</span><span>Label: H = hazard flags, I = impact flags</span>`;
    const seg = $("hotSeg"); seg.innerHTML = "";
    if (window.FSN_GEO) for (const [m, lab] of [["geo", "Map"], ["tile", "Tile grid"]]) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = lab; b.setAttribute("aria-pressed", S.mapMode === m); b.onclick = () => { S.mapMode = m; renderHot(); }; seg.appendChild(b);
    }
    F.provinceMap($("hotMap"), cells, { mode: window.FSN_GEO ? S.mapMode : "tile", maxWidth: 620, aria: "Province hotspot flags" });
    const hot = Object.entries(fl).filter(([, f]) => f.hz.length && f.im.length).sort((a, b) => (b[1].hz.length + b[1].im.length) - (a[1].hz.length + a[1].im.length));
    const more = hot.length > 8 ? hot.length - 8 : 0;
    $("hotList").innerHTML = hot.length ? `<p class="note">${hot.length} of 25 provinces are hotspots in this issue${more ? `; the 8 with most flags are listed` : ""}.</p>` + hot.slice(0, 8).map(([c, f]) => `<div class="hot"><span class="flag">Hotspot</span><span><b>${esc(F.provinceName(c))}</b><br><span class="delta">${esc([...f.hz, ...f.im].join("; "))}</span></span></div>`).join("")
      : `<div class="none">No province has both a hazard and an impact flag in this issue.</div>`;
  }

  function renderComplete() {
    let t = "";
    for (const sec of ["1", "2", "3", "4", "5"]) {
      const inds = M.indicators.filter(d => d.section === sec);
      let obs = 0, sim = 0, none = 0;
      const sr = sec === "5" ? surveyRound(S.issue) : null;
      if (sr) obs = inds.length;
      else inds.forEach(d => { const r = nat(S.issue, d.id); const has = r && (r.v !== null || (r.lab && L.includes(r.lab))); if (!has) none++; else if (r.sim) sim++; else obs++; });
      const n = inds.length, pc = x => (x / n) * 100;
      t += `<div class="comp"><span class="cl">${sec} ${esc(M.sections[sec].title)}</span><div class="cbar"><div style="width:${pc(obs)}%;background:var(--st0)" title="Observed ${obs}"></div><div style="width:${pc(sim)}%;background:repeating-linear-gradient(45deg,var(--st1) 0 4px,var(--surface-1) 4px 7px)" title="Simulated ${sim}"></div><div style="width:${pc(none)}%;background:var(--surface-3)" title="No value ${none}"></div></div><span class="cn">${obs}/${n}${sr ? " (survey)" : ""}</span></div>`;
    }
    $("complete").innerHTML = t + `<div class="legend" style="margin-top:8px"><span><i class="box" style="background:var(--st0)"></i>Observed</span><span><i class="box" style="background:repeating-linear-gradient(45deg,var(--st1) 0 4px,var(--surface-1) 4px 7px)"></i>Simulated</span><span><i class="box" style="background:var(--surface-3)"></i>No value yet</span></div>`;
  }

  function renderSmalls() {
    const host = $("smalls"); host.innerHTML = "";
    for (const id of ["1.4a", "2.1a", "2.5a", "3.1a", "4.1a"]) {
      const main = M.series.filter(s => s.k === id).sort((a, b) => a.m.localeCompare(b.m));
      if (!main.length) continue;
      const months = main.map(s => s.m);
      const ser = [{ name: IND[id] ? IND[id].name : id, color: "var(--text-primary)", values: main.map(s => (S.sim || s.kind !== "simulated" ? s.v : null)), hollow: main.map(s => s.kind !== "real"), width: 2.25, r: 3.5 }];
      const lta = M.series.filter(s => s.k === id + "_lta" || s.k === id + "_lta1");
      if (lta.length) { const by = Object.fromEntries(lta.map(s => [s.m.slice(5), s.v])); ser.push({ name: "Average", color: "var(--text-secondary)", dash: "5 4", values: months.map(m => by[m.slice(5)] ?? null), points: false, width: 1.5 }); }
      const box = document.createElement("div"); box.className = "small";
      box.innerHTML = `<a class="sm-h" href="section.html#s=${id[0]}&i=${id}"><span class="tid">${id}</span> ${esc(IND[id] ? IND[id].name : id)}</a><div class="sm-u">${esc(main[0].unit || "")}</div><div class="sm-c"></div>`;
      host.appendChild(box);
      F.lineChart(box.querySelector(".sm-c"), { labels: months.map(F.issueLabel), series: ser, height: 170, zero: false, aria: `${id} history`,
        tipTitle: i => `${F.issueLabel(months[i])}, ${main[i].kind || ""}` });
    }
  }

  function render() {
    renderControls(); renderStages(); renderStageTime(); renderHot(); renderComplete(); renderSmalls();
    $("foot").innerHTML = `Sources: ${esc(M.source)} (Data (long), Series) and the household phone survey (section 5, when a round falls in the issue month). Built ${esc(M.generated)}. ` +
      `Simulated rows are placeholders in the template until real data are loaded; they are marked everywhere and can be hidden.`;
    history.replaceState(null, "", `#issue=${S.issue}`);
  }
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { renderHot(); renderSmalls(); }, 160); });
  window.addEventListener("fsn-theme", () => {});
  render();
})();
