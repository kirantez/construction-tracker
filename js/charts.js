/**
 * Zero-Dependency SVG Visualization Engine
 */
window.TrackerCharts = (function () {
  var tooltipBound = false;
  var PAL = function () { return (window.APP_CONFIG && window.APP_CONFIG.PALETTE) || ["#3b82f6"]; };

  function initTooltips() {
    if (tooltipBound) return;
    tooltipBound = true;
    var tooltip = document.getElementById("chartTooltip");
    if (!tooltip) return;

    function show(e) {
      var target = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!target) { tooltip.classList.remove("visible"); return; }
      tooltip.innerHTML = target.getAttribute("data-tip");
      tooltip.classList.add("visible");
      var pad = 14, cx = e.clientX, cy = e.clientY;
      var left = cx + pad, top = cy + pad;
      var r = tooltip.getBoundingClientRect();
      if (left + r.width > window.innerWidth - 10) left = cx - r.width - pad;
      if (top + r.height > window.innerHeight - 10) top = cy - r.height - pad;
      tooltip.style.left = Math.max(8, left) + "px";
      tooltip.style.top = Math.max(8, top) + "px";
    }
    document.addEventListener("mousemove", show);
    document.addEventListener("click", show);
    document.addEventListener("scroll", function () { tooltip.classList.remove("visible"); }, true);
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function compact(val, config) {
    var n = Number(val) || 0;
    try {
      return new Intl.NumberFormat((config && config.currencyLocale) || "en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);
    } catch (e) {
      if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + "M";
      if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + "K";
      return String(Math.round(n));
    }
  }

  function empty(el, msg) { el.innerHTML = '<div class="empty-chart">' + esc(msg) + "</div>"; }
  function trunc(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function colorFor(i) { var p = PAL(); return p[i % p.length]; }
  var GRID = "var(--border)";

  /* ---------- KPI helpers ---------- */
  function sparkline(el, values, color) {
    if (!el) return;
    if (!values || values.length < 2) { el.innerHTML = ""; return; }
    var W = 120, H = 34, max = Math.max.apply(null, values.concat([1])), min = 0;
    var pts = values.map(function (v, i) {
      var x = (i / (values.length - 1)) * W;
      var y = H - 3 - ((v - min) / (max - min || 1)) * (H - 8);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    var id = "sg" + Math.floor(Math.random() * 1e6);
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + color + '" stop-opacity="0.35"/><stop offset="100%" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon fill="url(#' + id + ')" points="0,' + H + " " + pts.join(" ") + " " + W + "," + H + '"/>' +
      '<polyline fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(" ") + '"/></svg>';
  }

  function miniBar(el, pct, color) {
    if (!el) return;
    var w = Math.max(0, Math.min(100, pct || 0));
    el.innerHTML = '<div class="progress-bg"><div class="progress-fill" style="width:' + w.toFixed(1) + "%;background:" + color + ';"></div></div>';
  }

  function ringGauge(score, color, label) {
    var r = 24, c = 2 * Math.PI * r, s = Math.max(0, Math.min(100, score));
    var dash = (s / 100) * c;
    return '<div class="ring-wrap"><svg viewBox="0 0 62 62">' +
      '<circle cx="31" cy="31" r="' + r + '" fill="none" stroke="var(--track)" stroke-width="7"/>' +
      '<circle cx="31" cy="31" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + " " + c.toFixed(1) + '" transform="rotate(-90 31 31)"/>' +
      '<text x="31" y="35" text-anchor="middle" font-size="13" font-weight="800" style="fill:var(--text)">' + Math.round(s) + "</text></svg>" +
      '<div class="ring-label">' + esc(label) + "</div></div>";
  }

  /* ---------- Horizontal bars with a shared scale ---------- */
  function renderBudgetForecastChart(el, a, fmt, cfg) {
    if (!el) return;
    var rows = [
      { label: "Estimate", val: a.totalEst, color: "#94a3b8" },
      { label: "Spent", val: a.totalSpent, color: "#3b82f6" },
      { label: "Forecast", val: a.forecastTotal, color: "#f59e0b" },
      { label: "Total Funds", val: a.totalFunds, color: "#22c55e" }
    ];
    var max = Math.max.apply(null, rows.map(function (r) { return r.val; }).concat([1]));
    if (rows.every(function (r) { return r.val <= 0; })) { empty(el, "Enter estimates and fund limits in Google Sheets."); return; }
    var W = 760, rowH = 44, pad = { t: 10, r: 90, b: 10, l: 100 }, H = pad.t + pad.b + rows.length * rowH;
    var pw = W - pad.l - pad.r, svg = "";
    rows.forEach(function (r, i) {
      var y = pad.t + i * rowH, w = Math.max(r.val > 0 ? 3 : 0, (r.val / max) * pw);
      svg += '<g class="svg-interactive" data-tip="' + esc("<strong>" + esc(r.label) + "</strong><br>" + fmt(r.val)) + '">' +
        '<text x="' + (pad.l - 10) + '" y="' + (y + 25) + '" text-anchor="end" font-size="12" font-weight="600">' + esc(r.label) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 9) + '" width="' + w.toFixed(1) + '" height="22" rx="6" fill="' + r.color + '"/>' +
        '<text x="' + (pad.l + w + 8) + '" y="' + (y + 25) + '" font-size="11" font-weight="700">' + esc(compact(r.val, cfg)) + "</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Budget vs forecast vs funds">' + svg + "</svg>";
  }

  /* ---------- Runway line with forecast & funds ---------- */
  function renderRunwayTrendChart(el, series, a, fmt, cfg) {
    if (!el) return;
    if (!series || !series.length) { empty(el, "Log transactions to plot your spend trajectory."); return; }
    var W = 760, H = 290, pad = { t: 20, r: 20, b: 40, l: 62 };
    var pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    var maxY = Math.max(series[series.length - 1].cumulative, a.primaryEst, a.forecastTotal, a.totalFunds, 1);
    var yFor = function (v) { return pad.t + ph - (v / maxY) * ph; };
    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + ph - (g / 4) * ph;
      grid += '<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y.toFixed(1) + '" stroke="' + GRID + '" stroke-dasharray="3,3"/>' +
        '<text x="' + (pad.l - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="10">' + esc(compact(maxY * g / 4, cfg)) + "</text>";
    }
    var tl = "";
    [{ v: a.primaryEst, c: "#6366f1", d: "5,4", l: "Primary" }, { v: a.forecastTotal, c: "#f59e0b", d: "7,3", l: "Forecast" }, { v: a.totalFunds, c: "#22c55e", d: "2,3", l: "Total Funds" }]
      .forEach(function (t) {
        if (!(t.v > 0)) return;
        var ty = yFor(t.v).toFixed(1);
        tl += '<line class="svg-interactive" x1="' + pad.l + '" y1="' + ty + '" x2="' + (W - pad.r) + '" y2="' + ty + '" stroke="' + t.c + '" stroke-width="1.8" stroke-dasharray="' + t.d + '" data-tip="' + esc("<strong>" + esc(t.l) + "</strong><br>" + fmt(t.v)) + '"/>';
      });
    var pts = [], dots = "", labels = "", step = series.length > 8 ? Math.ceil(series.length / 7) : 1;
    series.forEach(function (s, i) {
      var x = series.length === 1 ? pad.l + pw / 2 : pad.l + (i / (series.length - 1)) * pw, y = yFor(s.cumulative);
      pts.push(x.toFixed(1) + "," + y.toFixed(1));
      var tip = "<strong>" + esc(s.date) + "</strong><br>Day: " + fmt(s.spend) + " (" + s.count + ")<br>Cumulative: " + fmt(s.cumulative) + (a.totalFunds > 0 ? "<br>Funds left: " + fmt(a.totalFunds - s.cumulative) : "");
      dots += '<circle class="svg-interactive" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.5" fill="#3b82f6" stroke="var(--surface)" stroke-width="2" data-tip="' + esc(tip) + '"/>';
      if (i % step === 0 || i === series.length - 1) labels += '<text x="' + x.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="10">' + esc(s.label) + "</text>";
    });
    var line = "";
    if (series.length > 1) {
      line = '<defs><linearGradient id="rwg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b82f6" stop-opacity="0.25"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0.01"/></linearGradient></defs>' +
        '<polygon fill="url(#rwg)" points="' + pad.l + "," + (pad.t + ph) + " " + pts.join(" ") + " " + (pad.l + pw) + "," + (pad.t + ph) + '"/>' +
        '<polyline fill="none" stroke="#3b82f6" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="' + pts.join(" ") + '"/>';
    }
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Cumulative spend runway">' + grid + tl + line + dots + labels + "</svg>";
  }

  /* ---------- Weekly bars ---------- */
  function renderWeeklyChart(el, weeks, fmt, cfg) {
    if (!el) return;
    if (!weeks || !weeks.length) { empty(el, "Weekly spend appears once transactions are logged."); return; }
    var W = 760, H = 250, pad = { t: 20, r: 16, b: 38, l: 56 };
    var pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    var max = Math.max.apply(null, weeks.map(function (w) { return w.spend; }).concat([1]));
    var slot = pw / weeks.length, bw = Math.min(40, Math.max(8, slot * 0.6));
    var grid = "", bars = "", labels = "", step = weeks.length > 12 ? Math.ceil(weeks.length / 10) : 1;
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + ph - (g / 4) * ph;
      grid += '<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y.toFixed(1) + '" stroke="' + GRID + '" stroke-dasharray="3,3"/>' +
        '<text x="' + (pad.l - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="10">' + esc(compact(max * g / 4, cfg)) + "</text>";
    }
    weeks.forEach(function (w, i) {
      var h = (w.spend / max) * ph, x = pad.l + slot * i + (slot - bw) / 2, y = pad.t + ph - h;
      var isPeak = w.spend === max;
      bars += '<rect class="svg-interactive" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(2, h).toFixed(1) + '" rx="4" fill="' + (isPeak ? "#f59e0b" : "#3b82f6") + '" data-tip="' + esc("<strong>Week of " + esc(w.label) + "</strong><br>" + fmt(w.spend) + "<br>" + w.count + " txns") + '"/>';
      if (i % step === 0) labels += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="10">' + esc(w.label) + "</text>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Weekly spend">' + grid + bars + labels + "</svg>";
  }

  /* ---------- Tier donut ---------- */
  function renderTierDonutChart(el, a, fmt) {
    if (!el) return;
    var total = a.totalSpent;
    if (total <= 0) { empty(el, "No active spending yet."); return; }
    var segs = [
      { l: "Primary", v: a.primarySpent, c: "#6366f1" },
      { l: "Secondary", v: a.secondarySpent, c: "#a855f7" },
      { l: "Unplanned", v: a.unplannedSpent, c: "#f59e0b" }
    ].filter(function (s) { return s.v > 0; });
    var cx = 90, cy = 90, r = 64, C = 2 * Math.PI * r, off = 0;
    var svg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--track)" stroke-width="24"/>';
    segs.forEach(function (s) {
      var share = s.v / total, len = share * C;
      svg += '<circle class="svg-interactive" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + s.c + '" stroke-width="24" stroke-dasharray="' + len.toFixed(2) + " " + C.toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + " " + cy + ')" data-tip="' + esc("<strong>" + esc(s.l) + "</strong><br>" + fmt(s.v) + " (" + (share * 100).toFixed(1) + "%)") + '"/>';
      off += len;
    });
    var center = a.totalFunds > 0 ? Math.round(total / a.totalFunds * 100) + "%" : (a.totalEst > 0 ? Math.round(total / a.totalEst * 100) + "%" : "");
    svg += '<text x="90" y="88" text-anchor="middle" font-size="16" font-weight="800" style="fill:var(--text)">' + esc(center) + "</text>" +
      '<text x="90" y="106" text-anchor="middle" font-size="10">' + (a.totalFunds > 0 ? "of funds" : "of est.") + "</text>";
    var legend = segs.map(function (s) {
      return '<div class="donut-legend-row"><span class="legend-item"><span class="legend-dot" style="background:' + s.c + ';"></span>' + esc(s.l) + "</span><span><strong>" + fmt(s.v) + '</strong> <span class="text-muted">(' + (s.v / total * 100).toFixed(1) + "%)</span></span></div>";
    }).join("");
    el.innerHTML = '<div class="donut-layout"><svg viewBox="0 0 180 180" style="max-width:180px;">' + svg + '</svg><div class="donut-legend-list">' + legend + "</div></div>";
  }

  /* ---------- Attribution ---------- */
  function renderAttributionChart(el, t, fmt) {
    if (!el) return;
    var rows = function (items, off) {
      if (!items || !items.length) return '<div class="text-muted" style="font-size:0.8rem;">No data.</div>';
      return items.map(function (it, i) {
        return '<div class="attr-row"><div class="attr-row-header"><span><strong>' + esc(it.name) + '</strong> <span class="text-muted">(' + it.count + ")</span></span><span><strong>" + fmt(it.amount) + '</strong> <span class="text-muted">' + it.pctOfTotal.toFixed(1) + '%</span></span></div><div class="attr-bar-bg"><div class="attr-bar-fill" style="width:' + Math.min(100, it.pctOfTotal).toFixed(1) + "%;background:" + colorFor(i + off) + ';"></div></div></div>';
      }).join("");
    };
    el.innerHTML = '<div class="attr-section"><div class="attr-heading">By User</div>' + rows(t.userAttribution, 0) + '</div><div class="attr-section"><div class="attr-heading">By Fund Source</div>' + rows(t.fundAttribution, 3) + "</div>";
  }

  /* ---------- Category share (ranked) ---------- */
  function renderCategoryShareChart(el, list, fmt, cfg) {
    if (!el) return;
    if (!list || !list.length) { empty(el, "Category spend appears once transactions are logged."); return; }
    var rowH = 34, W = 760, pad = { t: 8, r: 100, b: 8, l: 170 }, H = pad.t + pad.b + list.length * rowH, pw = W - pad.l - pad.r;
    var max = Math.max.apply(null, list.map(function (c) { return c.actual; }).concat([1])), svg = "";
    list.forEach(function (c, i) {
      var y = pad.t + i * rowH, w = Math.max(3, (c.actual / max) * pw);
      var over = c.estimated > 0 && c.actual > c.estimated;
      svg += '<g class="svg-interactive" data-tip="' + esc("<strong>" + esc(c.category) + "</strong><br>Spent: " + fmt(c.actual) + " (" + c.sharePct.toFixed(1) + "%)<br>Estimate: " + fmt(c.estimated)) + '">' +
        '<text x="' + (pad.l - 10) + '" y="' + (y + 21) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(c.category, 24)) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 7) + '" width="' + w.toFixed(1) + '" height="18" rx="5" fill="' + (over ? "#ef4444" : colorFor(i)) + '"/>' +
        '<text x="' + (pad.l + w + 8) + '" y="' + (y + 21) + '" font-size="11" font-weight="700">' + c.sharePct.toFixed(1) + "%</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Category spend share">' + svg + "</svg>";
  }

  /* ---------- Fund drawdown lines ---------- */
  function renderFundDrawdownChart(el, series, names, fmt, cfg) {
    if (!el) return;
    if (!series || !series.length) { empty(el, "Drawdown appears once transactions are logged."); return; }
    var W = 760, H = 260, pad = { t: 16, r: 20, b: 40, l: 62 }, pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    var max = 1;
    series.forEach(function (s) { names.forEach(function (n) { max = Math.max(max, s.values[n] || 0); }); });
    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + ph - (g / 4) * ph;
      grid += '<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y.toFixed(1) + '" stroke="' + GRID + '" stroke-dasharray="3,3"/><text x="' + (pad.l - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="10">' + esc(compact(max * g / 4, cfg)) + "</text>";
    }
    var X = function (i) { return series.length === 1 ? pad.l + pw / 2 : pad.l + (i / (series.length - 1)) * pw; };
    var lines = "", legend = "";
    names.forEach(function (n, k) {
      var col = colorFor(k + 3), pts = series.map(function (s, i) { return X(i).toFixed(1) + "," + (pad.t + ph - ((s.values[n] || 0) / max) * ph).toFixed(1); });
      if (series.length > 1) lines += '<polyline fill="none" stroke="' + col + '" stroke-width="2.4" stroke-linejoin="round" points="' + pts.join(" ") + '"/>';
      series.forEach(function (s, i) {
        lines += '<circle class="svg-interactive" cx="' + X(i).toFixed(1) + '" cy="' + (pad.t + ph - ((s.values[n] || 0) / max) * ph).toFixed(1) + '" r="3.8" fill="' + col + '" stroke="var(--surface)" stroke-width="1.5" data-tip="' + esc("<strong>" + esc(n) + "</strong><br>" + esc(s.date) + "<br>Drawn: " + fmt(s.values[n] || 0)) + '"/>';
      });
      legend += '<span class="legend-item"><span class="legend-dot" style="background:' + col + ';"></span>' + esc(n) + "</span> ";
    });
    var labels = "", step = series.length > 8 ? Math.ceil(series.length / 7) : 1;
    series.forEach(function (s, i) { if (i % step === 0 || i === series.length - 1) labels += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="10">' + esc(s.label) + "</text>"; });
    el.innerHTML = '<div class="chart-legend" style="margin-bottom:0.4rem;">' + legend + '</div><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Fund drawdown">' + grid + lines + labels + "</svg>";
  }

  /* ---------- Diverging forecast variance ---------- */
  function renderForecastVarianceChart(el, cats, fmt, cfg) {
    if (!el) return;
    var list = (cats || []).filter(function (c) { return c.estimated > 0 || c.forecast > 0; });
    if (!list.length) { empty(el, "Enter estimates to see forecast variance."); return; }
    var rowH = 34, W = 760, pad = { t: 22, r: 24, b: 8, l: 170 }, H = pad.t + pad.b + list.length * rowH, pw = W - pad.l - pad.r;
    var maxAbs = Math.max.apply(null, list.map(function (c) { return Math.abs(c.forecastVariance); }).concat([1]));
    var mid = pad.l + pw / 2, half = pw / 2 - 40;
    var svg = '<line x1="' + mid + '" y1="' + (pad.t - 8) + '" x2="' + mid + '" y2="' + (H - pad.b) + '" stroke="var(--text-2)" stroke-width="1"/>' +
      '<text x="' + (mid - 6) + '" y="10" text-anchor="end" font-size="10">Overrun</text><text x="' + (mid + 6) + '" y="10" font-size="10">Headroom</text>';
    list.forEach(function (c, i) {
      var y = pad.t + i * rowH, v = c.forecastVariance, w = (Math.abs(v) / maxAbs) * half, neg = v < 0;
      var x = neg ? mid - w : mid;
      svg += '<g class="svg-interactive" data-tip="' + esc("<strong>" + esc(c.category) + "</strong><br>Estimate: " + fmt(c.estimated) + "<br>Forecast: " + fmt(c.forecast) + "<br>Variance: " + fmt(v)) + '">' +
        '<text x="' + (pad.l - 10) + '" y="' + (y + 20) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(c.category, 24)) + "</text>" +
        '<rect x="' + x.toFixed(1) + '" y="' + (y + 6) + '" width="' + Math.max(v === 0 ? 0 : 2, w).toFixed(1) + '" height="18" rx="4" fill="' + (neg ? "#ef4444" : "#22c55e") + '"/>' +
        '<text x="' + (neg ? x - 6 : x + w + 6).toFixed(1) + '" y="' + (y + 20) + '" text-anchor="' + (neg ? "end" : "start") + '" font-size="10" font-weight="700">' + esc(compact(v, cfg)) + "</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Forecast variance by category">' + svg + "</svg>";
  }

  /* ---------- Unplanned by category ---------- */
  function renderUnplannedChart(el, cats, fmt, cfg) {
    if (!el) return;
    var list = (cats || []).filter(function (c) { return c.unplanned > 0; }).sort(function (a, b) { return b.unplanned - a.unplanned; });
    if (!list.length) { empty(el, "No unplanned spend. Everything maps to an estimate item."); return; }
    var rowH = 32, W = 520, pad = { t: 6, r: 80, b: 6, l: 140 }, H = pad.t + pad.b + list.length * rowH, pw = W - pad.l - pad.r;
    var max = Math.max.apply(null, list.map(function (c) { return c.unplanned; })), svg = "";
    list.forEach(function (c, i) {
      var y = pad.t + i * rowH, w = Math.max(3, (c.unplanned / max) * pw);
      svg += '<g class="svg-interactive" data-tip="' + esc("<strong>" + esc(c.category) + "</strong><br>Unplanned: " + fmt(c.unplanned)) + '">' +
        '<text x="' + (pad.l - 8) + '" y="' + (y + 20) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(c.category, 20)) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 6) + '" width="' + w.toFixed(1) + '" height="17" rx="5" fill="#f59e0b"/>' +
        '<text x="' + (pad.l + w + 6) + '" y="' + (y + 20) + '" font-size="10" font-weight="700">' + esc(compact(c.unplanned, cfg)) + "</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Unplanned spend">' + svg + "</svg>";
  }

  /* ---------- Materials: spend ranked by Material Family (Steel, Cement, Sand...) ---------- */
  function renderMaterialFamilyChart(el, families, fmt, cfg) {
    if (!el) return;
    var list = (families || []).filter(function (f) { return f.cost > 0; });
    if (!list.length) { empty(el, "Material family rollups appear once material purchases are logged."); return; }
    var rowH = 34, W = 760, pad = { t: 8, r: 165, b: 8, l: 165 };
    var H = pad.t + pad.b + list.length * rowH, pw = W - pad.l - pad.r;
    var max = Math.max.apply(null, list.map(function (f) { return f.cost; }).concat([1])), svg = "";
    list.forEach(function (f, i) {
      var y = pad.t + i * rowH, w = Math.max(3, (f.cost / max) * pw);
      var qtyInfo = (f.uniformUnit && f.qty > 0)
        ? "<br>Total Qty: " + f.qty.toLocaleString() + " " + esc(f.uniformUnit) +
          "<br>Weighted Avg Rate: " + fmt(f.avgRate) + " / " + esc(f.uniformUnit)
        : "";
      var tip = "<strong>" + esc(f.family) + "</strong> (" + f.purchasedTypeCount + "/" + f.typeCount + " types)<br>" +
        "Spent: " + fmt(f.cost) + " (" + f.sharePct.toFixed(1) + "%)<br>" +
        "Estimate: " + fmt(f.estCost) + qtyInfo;
      var rightText = compact(f.cost, cfg) + " · " + f.sharePct.toFixed(1) + "%";
      if (f.uniformUnit && f.qty > 0) rightText += " (" + compact(f.qty, cfg) + " " + f.uniformUnit + ")";

      svg += '<g class="svg-interactive" data-tip="' + esc(tip) + '">' +
        '<text x="' + (pad.l - 10) + '" y="' + (y + 21) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(f.family, 22)) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 7) + '" width="' + w.toFixed(1) + '" height="18" rx="5" fill="' + colorFor(i + 1) + '"/>' +
        '<text x="' + (pad.l + w + 8) + '" y="' + (y + 21) + '" font-size="11" font-weight="700">' + esc(rightText) + "</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Spend by material family">' + svg + "</svg>";
  }

  /* ---------- Materials: spend ranked by specific material type ---------- */
  function renderMaterialSpendChart(el, rows, fmt, cfg) {
    if (!el) return;
    if (!rows || !rows.length) { empty(el, "No material spend yet. Log expenses against material items."); return; }
    var rowH = 32, W = 760, pad = { t: 8, r: 150, b: 8, l: 170 };
    var H = pad.t + pad.b + rows.length * rowH, pw = W - pad.l - pad.r;
    var max = Math.max.apply(null, rows.map(function (r) { return r.cost; }).concat([1])), svg = "";
    rows.forEach(function (r, i) {
      var y = pad.t + i * rowH, w = Math.max(3, (r.cost / max) * pw);
      var tip = "<strong>" + esc(r.material) + "</strong> (" + esc(r.category) + ")<br>Spent: " + fmt(r.cost) +
        " (" + r.sharePct.toFixed(1) + "% of total)<br>Estimate: " + fmt(r.estCost) +
        (r.qty > 0 ? "<br>Qty: " + r.qty.toLocaleString() + " " + esc(r.unit) + "<br>Avg rate: " + fmt(r.avgRate) : "");
      svg += '<g class="svg-interactive" data-tip="' + esc(tip) + '">' +
        '<text x="' + (pad.l - 10) + '" y="' + (y + 21) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(r.material, 24)) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 7) + '" width="' + w.toFixed(1) + '" height="18" rx="5" fill="' + colorFor(i) + '"/>' +
        '<text x="' + (pad.l + w + 8) + '" y="' + (y + 21) + '" font-size="11" font-weight="700">' +
        esc(compact(r.cost, cfg)) + " · " + r.sharePct.toFixed(1) + "%</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Spend by material">' + svg + "</svg>";
  }

  /* ---------- Materials: spend by category ---------- */
  function renderMaterialCategoryChart(el, list, fmt, cfg) {
    if (!el) return;
    if (!list || !list.length) { empty(el, "No material spend yet."); return; }
    var rowH = 32, W = 520, pad = { t: 6, r: 90, b: 6, l: 150 };
    var H = pad.t + pad.b + list.length * rowH, pw = W - pad.l - pad.r;
    var max = Math.max.apply(null, list.map(function (c) { return c.cost; })), svg = "";
    list.forEach(function (c, i) {
      var y = pad.t + i * rowH, w = Math.max(3, (c.cost / max) * pw);
      svg += '<g class="svg-interactive" data-tip="' + esc("<strong>" + esc(c.category) + "</strong><br>" + fmt(c.cost) + "<br>" + c.count + " materials") + '">' +
        '<text x="' + (pad.l - 8) + '" y="' + (y + 20) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(c.category, 22)) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 6) + '" width="' + w.toFixed(1) + '" height="17" rx="5" fill="' + colorFor(i + 2) + '"/>' +
        '<text x="' + (pad.l + w + 6) + '" y="' + (y + 20) + '" font-size="10" font-weight="700">' + esc(compact(c.cost, cfg)) + "</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Material spend by category">' + svg + "</svg>";
  }

  /* ---------- Materials: purchased as % of planned quantity ---------- */
  function renderMaterialQtyChart(el, rows) {
    if (!el) return;
    var list = (rows || []).filter(function (r) { return r.estQuantity > 0; })
      .sort(function (a, b) { return (b.qtyPct || 0) - (a.qtyPct || 0); });
    if (!list.length) { empty(el, "Enter Est_Quantity on material items to compare with purchases."); return; }
    var rowH = 32, W = 520, pad = { t: 18, r: 60, b: 6, l: 150 };
    var H = pad.t + pad.b + list.length * rowH, pw = W - pad.l - pad.r;
    var max = Math.max(100, Math.max.apply(null, list.map(function (r) { return r.qtyPct || 0; })));
    var x100 = pad.l + (100 / max) * pw;
    var svg = '<line x1="' + x100.toFixed(1) + '" y1="' + (pad.t - 8) + '" x2="' + x100.toFixed(1) + '" y2="' + (H - pad.b) + '" stroke="var(--text-2)" stroke-dasharray="4,3"/>' +
      '<text x="' + x100.toFixed(1) + '" y="8" text-anchor="middle" font-size="10">100% plan</text>';
    list.forEach(function (r, i) {
      var y = pad.t + i * rowH, p = r.qtyPct || 0, w = Math.max(p > 0 ? 3 : 0, (p / max) * pw);
      var tip = "<strong>" + esc(r.material) + "</strong><br>Planned: " + r.estQuantity.toLocaleString() + " " + esc(r.unit) +
        "<br>Purchased: " + r.qty.toLocaleString() + " " + esc(r.unit) + "<br>" + p.toFixed(1) + "% of plan";
      svg += '<g class="svg-interactive" data-tip="' + esc(tip) + '">' +
        '<text x="' + (pad.l - 8) + '" y="' + (y + 20) + '" text-anchor="end" font-size="11" font-weight="600">' + esc(trunc(r.material, 22)) + "</text>" +
        '<rect x="' + pad.l + '" y="' + (y + 6) + '" width="' + w.toFixed(1) + '" height="17" rx="5" fill="' + (p > 100 ? "#ef4444" : "#3b82f6") + '"/>' +
        '<text x="' + (pad.l + w + 6) + '" y="' + (y + 20) + '" font-size="10" font-weight="700">' + p.toFixed(0) + "%</text></g>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Planned vs purchased quantity">' + svg + "</svg>";
  }

  /* ---------- Materials: rate trend for one material ---------- */
  function renderMaterialRateChart(el, mat, fmt, cfg) {
    if (!el) return;
    if (!mat || mat.purchases.length === 0) { empty(el, "Rate trend appears once purchases with quantity are logged."); return; }
    var pts = mat.purchases, W = 760, H = 250, pad = { t: 18, r: 24, b: 40, l: 62 };
    var pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    var maxY = Math.max.apply(null, pts.map(function (p) { return p.rate; }).concat([mat.plannedRate, 1])) * 1.1;
    var X = function (i) { return pts.length === 1 ? pad.l + pw / 2 : pad.l + (i / (pts.length - 1)) * pw; };
    var Y = function (v) { return pad.t + ph - (v / maxY) * ph; };
    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + ph - (g / 4) * ph;
      grid += '<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.r) + '" y2="' + y.toFixed(1) + '" stroke="' + GRID + '" stroke-dasharray="3,3"/>' +
        '<text x="' + (pad.l - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="10">' + esc(compact(maxY * g / 4, cfg)) + "</text>";
    }
    var plan = "";
    if (mat.plannedRate > 0) {
      var py = Y(mat.plannedRate).toFixed(1);
      plan = '<line class="svg-interactive" x1="' + pad.l + '" y1="' + py + '" x2="' + (W - pad.r) + '" y2="' + py + '" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="6,4" data-tip="' + esc("<strong>Planned rate</strong><br>" + fmt(mat.plannedRate) + " / " + esc(mat.unit)) + '"/>';
    }
    var poly = pts.length > 1 ? '<polyline fill="none" stroke="#3b82f6" stroke-width="2.6" stroke-linejoin="round" points="' + pts.map(function (p, i) { return X(i).toFixed(1) + "," + Y(p.rate).toFixed(1); }).join(" ") + '"/>' : "";
    var dots = "", labels = "", step = pts.length > 8 ? Math.ceil(pts.length / 7) : 1;
    pts.forEach(function (p, i) {
      var above = mat.plannedRate > 0 && p.rate > mat.plannedRate;
      var pv = mat.plannedRate > 0 ? ((p.rate - mat.plannedRate) / mat.plannedRate) * 100 : null;
      dots += '<circle class="svg-interactive" cx="' + X(i).toFixed(1) + '" cy="' + Y(p.rate).toFixed(1) + '" r="4.5" fill="' + (above ? "#ef4444" : "#3b82f6") + '" stroke="var(--surface)" stroke-width="2" data-tip="' + esc("<strong>" + esc(p.date) + "</strong><br>Rate: " + fmt(p.rate) + " / " + esc(mat.unit) + (pv !== null ? "<br>" + (pv > 0 ? "+" : "") + pv.toFixed(1) + "% vs plan" : "") + "<br>Qty: " + p.qty.toLocaleString() + " " + esc(mat.unit) + "<br>Cost: " + fmt(p.amount)) + '"/>';
      if (i % step === 0 || i === pts.length - 1) labels += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="10">' + esc(p.date.slice(5)) + "</text>";
    });
    el.innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Rate trend">' + grid + plan + poly + dots + labels + "</svg>";
  }

  return {
    initTooltips: initTooltips, sparkline: sparkline, miniBar: miniBar, ringGauge: ringGauge,
    renderBudgetForecastChart: renderBudgetForecastChart, renderRunwayTrendChart: renderRunwayTrendChart,
    renderWeeklyChart: renderWeeklyChart, renderTierDonutChart: renderTierDonutChart,
    renderAttributionChart: renderAttributionChart, renderCategoryShareChart: renderCategoryShareChart,
    renderFundDrawdownChart: renderFundDrawdownChart, renderForecastVarianceChart: renderForecastVarianceChart,
    renderUnplannedChart: renderUnplannedChart,
    renderMaterialFamilyChart: renderMaterialFamilyChart,
    renderMaterialSpendChart: renderMaterialSpendChart,
    renderMaterialCategoryChart: renderMaterialCategoryChart,
    renderMaterialQtyChart: renderMaterialQtyChart,
    renderMaterialRateChart: renderMaterialRateChart
  };
})();