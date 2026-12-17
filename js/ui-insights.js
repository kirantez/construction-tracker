/**
 * Insights Tab Renderer (numbers and graphs only)
 */
window.TrackerUIInsights = (function () {
  function render(state, analytics, trends, materials) {
    var U = window.TrackerUIUtils;
    var C = window.TrackerCharts;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var s = trends.summary;
    var $ = function (id) { return document.getElementById(id); };

    var stat = function (label, value, sub) {
      return '<div class="trend-stat-card"><div class="trend-stat-label">' + label +
        '</div><div class="trend-stat-value">' + value +
        '</div><div class="trend-stat-sub">' + sub + "</div></div>";
    };

    var started = analytics.startedItems;
    var budgeted = analytics.budgetedItems;
    var startedPct = budgeted > 0 ? (started / budgeted) * 100 : 0;
    var overPct = analytics.totalEst > 0
      ? ((analytics.forecastTotal - analytics.totalEst) / analytics.totalEst) * 100 : 0;
    var unplannedPct = analytics.totalSpent > 0
      ? (analytics.unplannedSpent / analytics.totalSpent) * 100 : 0;

    $("insightStatsGrid").innerHTML =
      stat("Forecast vs Estimate", (overPct > 0 ? "+" : "") + overPct.toFixed(1) + "%",
        fmt(analytics.forecastTotal) + " vs " + fmt(analytics.totalEst)) +
      stat("Categories Over / Near", s.overCount + " / " + s.nearCount,
        "of " + s.budgetedCategoryCount + " budgeted") +
      stat("Unplanned Share", unplannedPct.toFixed(1) + "%", fmt(analytics.unplannedSpent)) +
      stat("Material Spend Share",
        materials ? materials.summary.materialSharePct.toFixed(1) + "%" : "-",
        materials ? fmt(materials.summary.materialSpend) : "") +
      stat("Avg Days Between Payments", s.avgGapDays || "-", s.weekCount + " active week" + (s.weekCount === 1 ? "" : "s")) +
      stat("Largest Weekly Spike", s.peakWeek ? fmt(s.peakWeek.spend) : "-",
        s.peakWeek ? "Week of " + s.peakWeek.label : "No spend");

    C.renderForecastVarianceChart($("forecastVarianceChart"), analytics.categories, fmt, state.config);
    C.renderUnplannedChart($("unplannedChart"), analytics.categories, fmt, state.config);

    var untouched = Math.max(0, budgeted - started);
    $("scopeStartedPanel").innerHTML =
      '<div class="attr-row"><div class="attr-row-header"><span><strong>Items with spend</strong></span><span><strong>' +
      started + " / " + budgeted + '</strong> <span class="text-muted">' + startedPct.toFixed(0) + '%</span></span></div>' +
      '<div class="attr-bar-bg"><div class="attr-bar-fill" style="width:' + startedPct.toFixed(1) + '%;background:var(--accent);"></div></div></div>' +
      '<div class="mini-list" style="margin-top:0.8rem;">' +
      '<div class="mini-row"><span class="mini-row-title">Started</span><span class="fw-600">' + started + "</span></div>" +
      '<div class="mini-row"><span class="mini-row-title">Untouched</span><span class="fw-600">' + untouched + "</span></div>" +
      '<div class="mini-row"><span class="mini-row-title">Remaining forecast cost</span><span class="fw-600">' + fmt(analytics.remainingForecastCost) + "</span></div></div>";

    var conf = analytics.confidence;
    var box = function (title, o) {
      return '<div class="confidence-box"><div class="confidence-score-row"><div class="kpi-title">' + title +
        '</div><div style="text-align:right;"><div class="confidence-score-num" style="color:' + o.color + ';">' + o.score +
        '%</div><span class="badge ' + o.badgeClass + '">' + o.rating + '</span></div></div><div class="confidence-factors">' +
        o.factors.map(function (f) {
          var pct = f.max > 0 ? (f.score / f.max) * 100 : 0;
          var col = pct >= 75 ? "#22c55e" : (pct >= 50 ? "#f59e0b" : "#ef4444");
          return '<div><div class="factor-header"><span><strong>' + U.escapeHtml(f.label) + "</strong> (" + U.escapeHtml(f.detail) +
            ")</span><span>" + f.score + "/" + f.max + '</span></div><div class="factor-bar-bg"><div class="factor-bar-fill" style="width:' +
            pct.toFixed(0) + "%;background:" + col + ';"></div></div></div>';
        }).join("") + "</div></div>";
    };
    $("confidenceBreakdownCard").innerHTML = conf
      ? '<div class="confidence-grid">' + box("Primary (Mandatory)", conf.primary) + box("Full Build", conf.full) + "</div>"
      : "";
  }

  return { render: render };
})();