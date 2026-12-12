(() => {
  "use strict";

  const DATA = window.APP_DATA;
  const CAT = DATA.categories;
  const METRICS = DATA.metrics;
  const MONTHS = DATA.months;
  // Row format: [attack_type, industry, outcome, month_idx, severity, response_time_min, target_system, tool, user_role, location, mitigation, duration_min]
  const ROWS = DATA.rows;

  const REQUIRED_CSV_COLS = [
    "attack_type",
    "target_system",
    "security_tools_used",
    "user_role",
    "location",
    "industry",
    "mitigation_method",
    "attack_duration_min",
    "attack_severity",
    "response_time_min",
    "timestamp",
  ];

  const SVG_NS = "http://www.w3.org/2000/svg";
  const tooltipEl = document.getElementById("chart-tooltip");

  function el(tag, attrs = {}, text = "") {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    return node;
  }

  function showTooltip(evt, html) {
    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove("hidden");
    const pad = 12;
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    if (x + tooltipEl.offsetWidth > window.innerWidth - 12) {
      x = evt.clientX - tooltipEl.offsetWidth - pad;
    }
    if (y + tooltipEl.offsetHeight > window.innerHeight - 12) {
      y = evt.clientY - tooltipEl.offsetHeight - pad;
    }
    tooltipEl.style.left = `${x}px`;
    tooltipEl.style.top = `${y}px`;
  }

  function hideTooltip() {
    tooltipEl.classList.add("hidden");
  }

  // ------------------------------------------------------------------ Empirical Naive Bayes Model
  function buildEstimator() {
    const n = ROWS.length;
    let successes = 0;

    // Categorical features mapped to row index in tuple
    const catCols = [
      { name: "attack_type", rowIdx: 0, values: CAT.attack_type },
      { name: "industry", rowIdx: 1, values: CAT.industry },
      { name: "target_system", rowIdx: 6, values: CAT.target_system },
      { name: "security_tools_used", rowIdx: 7, values: CAT.security_tools_used },
      { name: "user_role", rowIdx: 8, values: CAT.user_role },
      { name: "location", rowIdx: 9, values: CAT.location },
      { name: "mitigation_method", rowIdx: 10, values: CAT.mitigation_method },
    ];

    const counts = {};
    for (const col of catCols) {
      counts[col.name] = col.values.map(() => [0, 0]); // [fail, success]
    }
    // Engineered binary flags from sample
    const fastResp = [[0, 0], [0, 0]];
    const highSev = [[0, 0], [0, 0]];
    const longAtk = [[0, 0], [0, 0]];

    for (let i = 0; i < n; i++) {
      const r = ROWS[i];
      const o = r[2];
      successes += o;
      for (const col of catCols) {
        counts[col.name][r[col.rowIdx]][o]++;
      }
      fastResp[r[5] <= 60 ? 1 : 0][o]++;
      highSev[r[4] >= 8 ? 1 : 0][o]++;
      longAtk[r[11] >= 150 ? 1 : 0][o]++;
    }

    const failures = n - successes;
    const priorLogOdds = Math.log((successes + 1) / (failures + 1));

    const idxMaps = {};
    for (const col of catCols) {
      idxMaps[col.name] = new Map(col.values.map((v, i) => [v, i]));
    }

    function predict(sample) {
      let logOdds = priorLogOdds;
      const alpha = 5; // gentle Laplace smoothing

      for (const col of catCols) {
        const idx = idxMaps[col.name].get(sample[col.name]);
        if (idx === undefined) continue;
        const [f, s] = counts[col.name][idx];
        const pS = (s + alpha) / (successes + alpha * col.values.length);
        const pF = (f + alpha) / (failures + alpha * col.values.length);
        logOdds += Math.log(pS / pF);
      }

      const bins = [
        [fastResp, Number(sample.response_time_min) <= 60 ? 1 : 0],
        [highSev, Number(sample.attack_severity) >= 8 ? 1 : 0],
        [longAtk, Number(sample.attack_duration_min) >= 150 ? 1 : 0],
      ];
      for (const [table, b] of bins) {
        const [f, s] = table[b];
        const pS = (s + alpha) / (successes + alpha * 2);
        const pF = (f + alpha) / (failures + alpha * 2);
        logOdds += Math.log(pS / pF);
      }

      return 1 / (1 + Math.exp(-logOdds));
    }

    return { predict };
  }

  const estimator = buildEstimator();

  function engineerFeatures(dateStr, hour, duration, severity, response) {
    const dt = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date(2026, 11, 12);
    const jsDay = Number.isNaN(dt.getTime()) ? 0 : dt.getDay();
    const dayOfWeek = (jsDay + 6) % 7; // Monday = 0
    const month = Number.isNaN(dt.getTime()) ? 12 : dt.getMonth() + 1;
    const isWeekend = dayOfWeek >= 5 ? 1 : 0;
    const isNight = hour >= 22 || hour <= 5 ? 1 : 0;
    const responseRatio = response / Math.max(duration, 1);
    const fastResponse = response <= 60 ? 1 : 0;
    const highSeverity = severity >= 8 ? 1 : 0;
    const longAttack = duration >= 150 ? 1 : 0;
    return {
      hour,
      day_of_week: dayOfWeek,
      month,
      is_weekend: isWeekend,
      is_night: isNight,
      response_ratio: responseRatio,
      fast_response: fastResponse,
      high_severity: highSeverity,
      long_attack: longAttack,
    };
  }

  // ------------------------------------------------------------------ Tabs
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");
  let dashboardRendered = false;

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      tabPanels.forEach((p) => {
        p.classList.toggle("active", p.id === `tab-${target}`);
      });
      if (target === "dashboard" && !dashboardRendered) {
        renderDashboard();
        dashboardRendered = true;
      }
    });
  });

  // ------------------------------------------------------------------ Tab 1: Predict
  function populateSelect(id, options) {
    const sel = document.getElementById(id);
    sel.innerHTML = "";
    options.forEach((opt) => {
      const o = document.createElement("option");
      o.value = opt;
      o.textContent = opt;
      sel.appendChild(o);
    });
  }

  populateSelect("f-attack-type", CAT.attack_type);
  populateSelect("f-target-system", CAT.target_system);
  populateSelect("f-industry", CAT.industry);
  populateSelect("f-location", CAT.location);
  populateSelect("f-user-role", CAT.user_role);
  populateSelect("f-tool", CAT.security_tools_used);
  populateSelect("f-mitigation", CAT.mitigation_method);

  const sliderBindings = [
    ["f-duration", "v-duration"],
    ["f-severity", "v-severity"],
    ["f-response", "v-response"],
    ["f-hour", "v-hour"],
  ];
  sliderBindings.forEach(([inputId, labelId]) => {
    const inp = document.getElementById(inputId);
    const lbl = document.getElementById(labelId);
    inp.addEventListener("input", () => {
      lbl.textContent = inp.value;
      updateFeatureChips();
    });
  });
  document.getElementById("f-date").addEventListener("input", updateFeatureChips);

  function updateFeatureChips() {
    const duration = Number(document.getElementById("f-duration").value);
    const severity = Number(document.getElementById("f-severity").value);
    const response = Number(document.getElementById("f-response").value);
    const dateStr = document.getElementById("f-date").value;
    const hour = Number(document.getElementById("f-hour").value);
    const f = engineerFeatures(dateStr, hour, duration, severity, response);

    const chips = [
      ["day_of_week", f.day_of_week],
      ["month", f.month],
      ["is_weekend", f.is_weekend],
      ["is_night", f.is_night],
      ["response_ratio", f.response_ratio.toFixed(2)],
      ["fast_response", f.fast_response],
      ["high_severity", f.high_severity],
      ["long_attack", f.long_attack],
    ];
    const container = document.getElementById("feature-chips");
    container.innerHTML = `<span class="muted" style="align-self:center;margin-right:4px;">Engineered features:</span>` +
      chips.map(([k, v]) => `<span class="feat-chip">${k}:<b>${v}</b></span>`).join("");
  }
  updateFeatureChips();

  function arcPath(cx, cy, r, startDeg, endDeg) {
    const toRad = (d) => (Math.PI * d) / 180;
    const x1 = cx + r * Math.cos(toRad(startDeg));
    const y1 = cy - r * Math.sin(toRad(startDeg));
    const x2 = cx + r * Math.cos(toRad(endDeg));
    const y2 = cy - r * Math.sin(toRad(endDeg));
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  }

  function renderGauge(prob) {
    const svg = document.getElementById("gauge-svg");
    svg.innerHTML = "";
    const cx = 180;
    const cy = 175;
    const r = 128;
    const pct = Math.max(0, Math.min(100, prob * 100));

    // Title
    svg.appendChild(
      el("text", { x: cx, y: 24, "text-anchor": "middle", fill: "#cbd5e1", "font-size": 15, "font-weight": 600 },
        "Chance the attack succeeds")
    );

    // Background zone arcs (180 -> 0 degrees)
    const zones = [
      { from: 0, to: 40, color: "#DFF0D8" },
      { from: 40, to: 60, color: "#FCF8E3" },
      { from: 60, to: 100, color: "#F2DEDE" },
    ];
    zones.forEach((z) => {
      const startDeg = 180 - (z.from / 100) * 180;
      const endDeg = 180 - (z.to / 100) * 180;
      svg.appendChild(el("path", {
        d: arcPath(cx, cy, r, startDeg, endDeg),
        fill: "none",
        stroke: z.color,
        "stroke-width": 26,
        opacity: 0.9,
      }));
    });

    // Active value bar
    const valEndDeg = 180 - (pct / 100) * 180;
    const barColor = prob >= 0.5 ? "#C44E52" : "#55A868";
    if (pct > 0.2) {
      svg.appendChild(el("path", {
        d: arcPath(cx, cy, r, 180, valEndDeg),
        fill: "none",
        stroke: barColor,
        "stroke-width": 12,
        "stroke-linecap": "round",
      }));
    }

    // Needle
    const rad = (Math.PI * valEndDeg) / 180;
    const nx = cx + (r - 18) * Math.cos(rad);
    const ny = cy - (r - 18) * Math.sin(rad);
    svg.appendChild(el("line", {
      x1: cx, y1: cy, x2: nx, y2: ny,
      stroke: "#e2e8f0", "stroke-width": 3, "stroke-linecap": "round",
    }));
    svg.appendChild(el("circle", { cx, cy, r: 6, fill: "#e2e8f0" }));

    // Ticks
    [0, 25, 50, 75, 100].forEach((t) => {
      const deg = 180 - (t / 100) * 180;
      const tr = (Math.PI * deg) / 180;
      const tx = cx + (r + 24) * Math.cos(tr);
      const ty = cy - (r + 24) * Math.sin(tr);
      svg.appendChild(el("text", {
        x: tx, y: ty + 4, "text-anchor": "middle", fill: "#94a3b8", "font-size": 11,
      }, `${t}%`));
    });

    // Center percentage readout
    svg.appendChild(el("text", {
      x: cx, y: cy - 32, "text-anchor": "middle", fill: "#f8fafc", "font-size": 34, "font-weight": 700,
    }, `${pct.toFixed(1)}%`));
  }

  function runPrediction() {
    const sample = {
      attack_type: document.getElementById("f-attack-type").value,
      target_system: document.getElementById("f-target-system").value,
      industry: document.getElementById("f-industry").value,
      location: document.getElementById("f-location").value,
      user_role: document.getElementById("f-user-role").value,
      security_tools_used: document.getElementById("f-tool").value,
      mitigation_method: document.getElementById("f-mitigation").value,
      attack_duration_min: Number(document.getElementById("f-duration").value),
      attack_severity: Number(document.getElementById("f-severity").value),
      response_time_min: Number(document.getElementById("f-response").value),
    };
    const prob = estimator.predict(sample);
    const isSuccess = prob >= 0.5;

    document.getElementById("predict-result").classList.remove("hidden");
    renderGauge(prob);

    const outEl = document.getElementById("res-outcome");
    outEl.textContent = isSuccess ? "Success" : "Failure";
    outEl.className = `kpi-value outcome-badge ${isSuccess ? "outcome-success" : "outcome-failure"}`;
    document.getElementById("res-prob").textContent = `${(prob * 100).toFixed(1)}%`;

    document.getElementById("res-unsure").classList.toggle("hidden", !(prob >= 0.4 && prob <= 0.6));
  }

  document.getElementById("predict-form").addEventListener("submit", (e) => {
    e.preventDefault();
    runPrediction();
  });

  document.getElementById("btn-randomize").addEventListener("click", () => {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    document.getElementById("f-attack-type").value = pick(CAT.attack_type);
    document.getElementById("f-target-system").value = pick(CAT.target_system);
    document.getElementById("f-industry").value = pick(CAT.industry);
    document.getElementById("f-location").value = pick(CAT.location);
    document.getElementById("f-user-role").value = pick(CAT.user_role);
    document.getElementById("f-tool").value = pick(CAT.security_tools_used);
    document.getElementById("f-mitigation").value = pick(CAT.mitigation_method);
    const dur = 1 + Math.floor(Math.random() * 300);
    const sev = 1 + Math.floor(Math.random() * 10);
    const res = 1 + Math.floor(Math.random() * 180);
    const hr = Math.floor(Math.random() * 24);
    document.getElementById("f-duration").value = dur;
    document.getElementById("v-duration").textContent = dur;
    document.getElementById("f-severity").value = sev;
    document.getElementById("v-severity").textContent = sev;
    document.getElementById("f-response").value = res;
    document.getElementById("v-response").textContent = res;
    document.getElementById("f-hour").value = hr;
    document.getElementById("v-hour").textContent = hr;
    updateFeatureChips();
    runPrediction();
  });

  // Batch CSV
  document.getElementById("batch-required-caption").textContent =
    "Your CSV needs these columns: " + REQUIRED_CSV_COLS.join(", ");

  let lastBatchCsv = null;

  function parseCsvLine(line) {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  }

  function csvEscape(val) {
    const s = String(val ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  document.getElementById("csv-upload").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    const errEl = document.getElementById("batch-error");
    const sumEl = document.getElementById("batch-summary");
    const tableWrap = document.getElementById("batch-table-wrap");
    const dlBtn = document.getElementById("btn-download-csv");

    errEl.classList.add("hidden");
    tableWrap.classList.add("hidden");
    dlBtn.disabled = true;
    sumEl.textContent = "";
    lastBatchCsv = null;

    if (!file) return;
    document.getElementById("csv-upload-label").textContent = file.name;

    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      const lines = raw.split("\n").filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        errEl.textContent = "The uploaded CSV has no data rows.";
        errEl.classList.remove("hidden");
        return;
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.trim());
      const missing = REQUIRED_CSV_COLS.filter((c) => !headers.includes(c));
      if (missing.length > 0) {
        errEl.textContent = `Missing columns: ${missing.join(", ")}`;
        errEl.classList.remove("hidden");
        return;
      }

      const maxRows = Math.min(lines.length - 1, 50000);
      const outHeaders = [...headers, "success_probability", "predicted_outcome"];
      const csvLines = [outHeaders.map(csvEscape).join(",")];
      const previewRows = [];

      for (let i = 1; i <= maxRows; i++) {
        const vals = parseCsvLine(lines[i]);
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h] = vals[idx] ?? "";
        });
        const prob = estimator.predict(obj);
        const pRounded = prob.toFixed(4);
        const outcome = prob >= 0.5 ? "Success" : "Failure";
        const rowOut = [...headers.map((h) => obj[h]), pRounded, outcome];
        csvLines.push(rowOut.map(csvEscape).join(","));
        if (previewRows.length < 100) previewRows.push(rowOut);
      }

      lastBatchCsv = csvLines.join("\n");
      dlBtn.disabled = false;
      sumEl.textContent = `Processed ${maxRows.toLocaleString()} row(s). Showing first ${previewRows.length} below.`;

      const thead = document.querySelector("#batch-table thead");
      const tbody = document.querySelector("#batch-table tbody");
      thead.innerHTML = `<tr>${outHeaders.map((h) => `<th>${h}</th>`).join("")}</tr>`;
      tbody.innerHTML = previewRows
        .map((r) => `<tr>${r.map((c) => `<td>${String(c).replace(/</g, "&lt;")}</td>`).join("")}</tr>`)
        .join("");
      tableWrap.classList.remove("hidden");
    };
    reader.readAsText(file);
  });

  document.getElementById("btn-download-csv").addEventListener("click", () => {
    if (!lastBatchCsv) return;
    const blob = new Blob([lastBatchCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "predictions.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // ------------------------------------------------------------------ Tab 2: Dashboard
  const selectedIndustries = new Set();
  const selectedAttacks = new Set();

  function buildFilterChips(containerId, items, setRef) {
    const box = document.getElementById(containerId);
    box.innerHTML = "";
    items.forEach((label, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = label;
      btn.addEventListener("click", () => {
        if (setRef.has(idx)) {
          setRef.delete(idx);
          btn.classList.remove("selected");
        } else {
          setRef.add(idx);
          btn.classList.add("selected");
        }
        renderDashboard();
      });
      box.appendChild(btn);
    });
  }

  buildFilterChips("filter-industry", CAT.industry, selectedIndustries);
  buildFilterChips("filter-attack", CAT.attack_type, selectedAttacks);

  document.getElementById("clear-industry").addEventListener("click", () => {
    selectedIndustries.clear();
    document.querySelectorAll("#filter-industry .chip").forEach((c) => c.classList.remove("selected"));
    renderDashboard();
  });
  document.getElementById("clear-attack").addEventListener("click", () => {
    selectedAttacks.clear();
    document.querySelectorAll("#filter-attack .chip").forEach((c) => c.classList.remove("selected"));
    renderDashboard();
  });

  function rdYlGn(val, min = 40, max = 60) {
    const t = Math.max(0, Math.min(1, (val - min) / (max - min)));
    // 0 -> Red (#d73027), 0.5 -> Yellow (#fee08b), 1 -> Green (#1a9850)
    let r, g, b;
    if (t < 0.5) {
      const k = t * 2;
      r = Math.round(215 + (254 - 215) * k);
      g = Math.round(48 + (224 - 48) * k);
      b = Math.round(39 + (139 - 39) * k);
    } else {
      const k = (t - 0.5) * 2;
      r = Math.round(254 + (26 - 254) * k);
      g = Math.round(224 + (152 - 224) * k);
      b = Math.round(139 + (80 - 139) * k);
    }
    return `rgb(${r},${g},${b})`;
  }

  function renderDashboard() {
    const useInd = selectedIndustries.size > 0;
    const useAtk = selectedAttacks.size > 0;

    let count = 0;
    let succ = 0;
    let respSum = 0;

    const atkTotal = new Array(CAT.attack_type.length).fill(0);
    const atkSucc = new Array(CAT.attack_type.length).fill(0);
    const monthCounts = new Array(MONTHS.length).fill(0);
    const sevCounts = new Array(10).fill(0);
    const heatTotal = CAT.attack_type.map(() => new Array(CAT.industry.length).fill(0));
    const heatSucc = CAT.attack_type.map(() => new Array(CAT.industry.length).fill(0));

    for (let i = 0; i < ROWS.length; i++) {
      const r = ROWS[i];
      if (useAtk && !selectedAttacks.has(r[0])) continue;
      if (useInd && !selectedIndustries.has(r[1])) continue;
      count++;
      succ += r[2];
      respSum += r[5];
      atkTotal[r[0]]++;
      atkSucc[r[0]] += r[2];
      monthCounts[r[3]]++;
      if (r[4] >= 1 && r[4] <= 10) sevCounts[r[4] - 1]++;
      heatTotal[r[0]][r[1]]++;
      heatSucc[r[0]][r[1]] += r[2];
    }

    document.getElementById("dash-count").textContent = count.toLocaleString();
    document.getElementById("dash-rate").textContent = count ? `${((succ / count) * 100).toFixed(1)}%` : "—";
    document.getElementById("dash-resp").textContent = count ? `${Math.round(respSum / count)} min` : "—";

    renderBarChart(atkTotal, atkSucc);
    renderLineChart(monthCounts);
    renderHistogram(sevCounts);
    renderHeatmap(heatTotal, heatSucc);
  }

  function renderBarChart(totals, succs) {
    const box = document.getElementById("chart-bar");
    box.innerHTML = "";
    const items = CAT.attack_type
      .map((label, i) => ({
        label,
        total: totals[i],
        rate: totals[i] ? (succs[i] / totals[i]) * 100 : 0,
      }))
      .filter((d) => d.total > 0);

    if (!items.length) {
      box.innerHTML = `<p class="muted">No data for current filter.</p>`;
      return;
    }

    const W = 560, H = 300;
    const m = { t: 20, r: 16, b: 86, l: 44 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const maxY = Math.max(60, Math.ceil(Math.max(...items.map((d) => d.rate)) / 10) * 10);

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` });
    const yScale = (v) => m.t + ih - (v / maxY) * ih;

    // Gridlines
    for (let v = 0; v <= maxY; v += 10) {
      const y = yScale(v);
      svg.appendChild(el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#223047", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: m.l - 8, y: y + 4, "text-anchor": "end", fill: "#93a4bd", "font-size": 10 }, `${v}%`));
    }

    // Bars
    const step = iw / items.length;
    const bw = Math.min(48, step * 0.68);
    items.forEach((d, i) => {
      const x = m.l + i * step + (step - bw) / 2;
      const y = yScale(d.rate);
      const h = m.t + ih - y;
      const rect = el("rect", {
        x, y, width: bw, height: Math.max(1, h), rx: 4,
        fill: "#38bdf8", opacity: 0.9, style: "cursor:pointer",
      });
      rect.addEventListener("mousemove", (e) => {
        rect.setAttribute("opacity", "1");
        showTooltip(e, `<b>${d.label}</b><br/>Success rate: ${d.rate.toFixed(1)}%<br/>Attacks: ${d.total.toLocaleString()}`);
      });
      rect.addEventListener("mouseleave", () => {
        rect.setAttribute("opacity", "0.9");
        hideTooltip();
      });
      svg.appendChild(rect);

      const lx = x + bw / 2;
      const ly = m.t + ih + 12;
      svg.appendChild(el("text", {
        x: lx, y: ly, fill: "#cbd5e1", "font-size": 10,
        "text-anchor": "end", transform: `rotate(-36 ${lx} ${ly})`,
      }, d.label));
    });

    // 50% dashed red reference line
    const y50 = yScale(50);
    svg.appendChild(el("line", {
      x1: m.l, y1: y50, x2: W - m.r, y2: y50,
      stroke: "#ef4444", "stroke-width": 2, "stroke-dasharray": "6 4",
    }));
    svg.appendChild(el("text", { x: W - m.r - 4, y: y50 - 6, "text-anchor": "end", fill: "#fca5a5", "font-size": 10 }, "50%"));

    box.appendChild(svg);
  }

  function renderLineChart(monthCounts) {
    const box = document.getElementById("chart-line");
    box.innerHTML = "";
    const W = 560, H = 300;
    const m = { t: 20, r: 20, b: 64, l: 50 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const maxV = Math.max(10, Math.max(...monthCounts));
    const yMax = Math.ceil(maxV * 1.12);

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` });
    const yScale = (v) => m.t + ih - (v / yMax) * ih;
    const xScale = (i) => m.l + (MONTHS.length === 1 ? iw / 2 : (i / (MONTHS.length - 1)) * iw);

    for (let g = 0; g <= 4; g++) {
      const v = Math.round((yMax * g) / 4);
      const y = yScale(v);
      svg.appendChild(el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#223047", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: m.l - 8, y: y + 4, "text-anchor": "end", fill: "#93a4bd", "font-size": 10 }, v.toLocaleString()));
    }

    const pts = monthCounts.map((v, i) => `${xScale(i)},${yScale(v)}`).join(" ");
    svg.appendChild(el("polyline", { points: pts, fill: "none", stroke: "#38bdf8", "stroke-width": 2.5 }));

    monthCounts.forEach((v, i) => {
      const cx = xScale(i);
      const cy = yScale(v);
      const dot = el("circle", { cx, cy, r: 4.5, fill: "#0ea5e9", stroke: "#e0f2fe", "stroke-width": 1.5, style: "cursor:pointer" });
      dot.addEventListener("mousemove", (e) => showTooltip(e, `<b>${MONTHS[i]}</b><br/>Attacks: ${v.toLocaleString()}`));
      dot.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(dot);

      if (i % 2 === 0 || MONTHS.length <= 8) {
        svg.appendChild(el("text", {
          x: cx, y: m.t + ih + 16, "text-anchor": "end", fill: "#cbd5e1", "font-size": 9.5,
          transform: `rotate(-32 ${cx} ${m.t + ih + 16})`,
        }, MONTHS[i]));
      }
    });

    box.appendChild(svg);
  }

  function renderHistogram(sevCounts) {
    const box = document.getElementById("chart-hist");
    box.innerHTML = "";
    const W = 560, H = 300;
    const m = { t: 20, r: 16, b: 44, l: 50 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const maxV = Math.max(10, Math.max(...sevCounts));
    const yMax = Math.ceil(maxV * 1.12);

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` });
    const yScale = (v) => m.t + ih - (v / yMax) * ih;

    for (let g = 0; g <= 4; g++) {
      const v = Math.round((yMax * g) / 4);
      const y = yScale(v);
      svg.appendChild(el("line", { x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: "#223047", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: m.l - 8, y: y + 4, "text-anchor": "end", fill: "#93a4bd", "font-size": 10 }, v.toLocaleString()));
    }

    const step = iw / 10;
    const bw = step * 0.78;
    sevCounts.forEach((v, i) => {
      const x = m.l + i * step + (step - bw) / 2;
      const y = yScale(v);
      const rect = el("rect", {
        x, y, width: bw, height: Math.max(1, m.t + ih - y), rx: 3,
        fill: "#818cf8", opacity: 0.9, style: "cursor:pointer",
      });
      rect.addEventListener("mousemove", (e) => showTooltip(e, `<b>Severity ${i + 1}</b><br/>Count: ${v.toLocaleString()}`));
      rect.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(rect);
      svg.appendChild(el("text", { x: x + bw / 2, y: m.t + ih + 16, "text-anchor": "middle", fill: "#cbd5e1", "font-size": 11 }, String(i + 1)));
    });
    svg.appendChild(el("text", { x: m.l + iw / 2, y: H - 6, "text-anchor": "middle", fill: "#93a4bd", "font-size": 11 }, "Attack Severity (1–10)"));

    box.appendChild(svg);
  }

  function renderHeatmap(heatTotal, heatSucc) {
    const box = document.getElementById("chart-heat");
    box.innerHTML = "";

    const rowIdx = CAT.attack_type.map((_, i) => i).filter((i) => heatTotal[i].some((v) => v > 0));
    const colIdx = CAT.industry.map((_, j) => j).filter((j) => rowIdx.some((i) => heatTotal[i][j] > 0));

    if (!rowIdx.length || !colIdx.length) {
      box.innerHTML = `<p class="muted">No data for current filter.</p>`;
      return;
    }

    const W = 580, H = 310;
    const m = { t: 16, r: 16, b: 74, l: 128 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const cw = iw / colIdx.length;
    const ch = ih / rowIdx.length;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}` });

    rowIdx.forEach((ri, rPos) => {
      const y = m.t + rPos * ch;
      svg.appendChild(el("text", {
        x: m.l - 8, y: y + ch / 2 + 4, "text-anchor": "end", fill: "#cbd5e1", "font-size": 9.8,
      }, CAT.attack_type[ri]));

      colIdx.forEach((ci, cPos) => {
        const x = m.l + cPos * cw;
        const tot = heatTotal[ri][ci];
        if (tot === 0) {
          svg.appendChild(el("rect", { x: x + 1, y: y + 1, width: cw - 2, height: ch - 2, fill: "#1e293b", rx: 2 }));
          return;
        }
        const pct = (heatSucc[ri][ci] / tot) * 100;
        const rect = el("rect", {
          x: x + 1, y: y + 1, width: cw - 2, height: ch - 2,
          fill: rdYlGn(pct, 40, 60), rx: 2, style: "cursor:pointer",
        });
        rect.addEventListener("mousemove", (e) => {
          showTooltip(e, `<b>${CAT.attack_type[ri]}</b> &times; <b>${CAT.industry[ci]}</b><br/>Success rate: ${pct.toFixed(1)}%<br/>Attacks: ${tot.toLocaleString()}`);
        });
        rect.addEventListener("mouseleave", hideTooltip);
        svg.appendChild(rect);

        const textColor = pct > 44 && pct < 56 ? "#0f172a" : "#ffffff";
        svg.appendChild(el("text", {
          x: x + cw / 2, y: y + ch / 2 + 3.5, "text-anchor": "middle",
          fill: textColor, "font-size": Math.min(10, Math.max(8, cw * 0.2)), "font-weight": 600,
          "pointer-events": "none",
        }, pct.toFixed(1)));
      });
    });

    colIdx.forEach((ci, cPos) => {
      const lx = m.l + cPos * cw + cw / 2;
      const ly = m.t + ih + 12;
      svg.appendChild(el("text", {
        x: lx, y: ly, fill: "#cbd5e1", "font-size": 9.8,
        "text-anchor": "end", transform: `rotate(-36 ${lx} ${ly})`,
      }, CAT.industry[ci]));
    });

    box.appendChild(svg);
  }

  // ------------------------------------------------------------------ Tab 3: Model Info
  document.getElementById("mi-final-model").textContent = METRICS.final_model;

  const miMetrics = document.getElementById("mi-metrics");
  miMetrics.innerHTML = Object.entries(METRICS.test_metrics)
    .map(([k, v]) => `
      <div class="kpi-card">
        <span class="kpi-label">${k.replace(/_/g, " ")}</span>
        <span class="kpi-value">${Number(v).toFixed(3)}</span>
      </div>
    `)
    .join("");

  document.getElementById("mi-caption").textContent =
    `Baseline accuracy (guessing): ${Number(METRICS.baseline_accuracy).toFixed(2)}. ` +
    `Shuffled-label test p-value: ${METRICS.permutation_test_p_value}.`;

  const settingsEl = document.getElementById("mi-settings");
  settingsEl.innerHTML = Object.entries(METRICS.best_settings || {})
    .map(([k, v]) => `<div class="setting-item"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");

  document.getElementById("mi-conclusion").textContent = METRICS.conclusion;

  let cvRows = [...METRICS.cv_results];
  let sortCol = "cv_roc_auc";
  let sortAsc = false;

  function renderCvTable() {
    cvRows.sort((a, b) => {
      const av = a[sortCol], bv = b[sortCol];
      if (typeof av === "string") return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      return sortAsc ? av - bv : bv - av;
    });
    const tbody = document.querySelector("#cv-table tbody");
    tbody.innerHTML = cvRows.map((r) => {
      const barPct = Math.max(0, Math.min(100, (r.cv_roc_auc - 0.45) / 0.1 * 100));
      return `
        <tr>
          <td><strong>${r.model}</strong></td>
          <td>${Number(r.cv_accuracy).toFixed(4)}</td>
          <td>${Number(r.cv_accuracy_std).toFixed(4)}</td>
          <td>${Number(r.cv_roc_auc).toFixed(4)}</td>
          <td>
            <div class="auc-bar-wrap">
              <div class="auc-bar-track">
                <div class="auc-bar-fill" style="width:${barPct.toFixed(1)}%;background:${r.cv_roc_auc >= 0.5 ? '#38bdf8' : '#f59e0b'}"></div>
              </div>
              <span class="muted">${(r.cv_roc_auc - 0.5 >= 0 ? "+" : "") + (r.cv_roc_auc - 0.5).toFixed(4)}</span>
            </div>
          </td>
        </tr>`;
    }).join("");
  }

  document.querySelectorAll("#cv-table th[data-col]").forEach((th) => {
    th.addEventListener("click", () => {
      const col = th.dataset.col;
      if (sortCol === col) sortAsc = !sortAsc;
      else {
        sortCol = col;
        sortAsc = col === "model";
      }
      renderCvTable();
    });
  });
  renderCvTable();

  // Trigger an initial prediction so the Predict tab looks alive immediately?
  // Keep it matching app.py where clicking "Predict outcome" runs it, or run once smoothly on load.
  runPrediction();
})();
