/**
 * Tab View Renderers (Tabs 1 through 5)
 */
window.TrackerUITabs = (function () {
  function renderHealthTab(state, analytics) {
    var U = window.TrackerUIUtils;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };

    var primPct = analytics.primaryEst > 0 ? ((analytics.primarySpent / analytics.primaryEst) * 100).toFixed(1) : "0.0";
    var secPct = analytics.secondaryEst > 0 ? ((analytics.secondarySpent / analytics.secondaryEst) * 100).toFixed(1) : "0.0";

    var boxesHtml =
      '<div class="tier-box">' +
        '<div class="tier-box-header">' +
          '<span class="badge badge-primary">PRIMARY (MANDATORY)</span>' +
          "<strong>" + primPct + "% used</strong>" +
        "</div>" +
        '<div class="tier-box-stats">' +
          "Budget: <strong>" + fmt(analytics.primaryEst) + "</strong> | " +
          "Spent: <strong>" + fmt(analytics.primarySpent) + "</strong> | " +
          "Variance: <strong>" + fmt(analytics.primaryVariance) + "</strong>" +
        "</div>" +
      "</div>" +
      '<div class="tier-box">' +
        '<div class="tier-box-header">' +
          '<span class="badge badge-secondary">SECONDARY (ENHANCEMENT)</span>' +
          "<strong>" + secPct + "% used</strong>" +
        "</div>" +
        '<div class="tier-box-stats">' +
          "Budget: <strong>" + fmt(analytics.secondaryEst) + "</strong> | " +
          "Spent: <strong>" + fmt(analytics.secondarySpent) + "</strong> | " +
          "Variance: <strong>" + fmt(analytics.secondaryVariance) + "</strong>" +
        "</div>" +
      "</div>";

    if (analytics.unplannedSpent > 0) {
      boxesHtml +=
        '<div class="tier-box">' +
          '<div class="tier-box-header">' +
            '<span class="badge badge-warn">OTHER / UNPLANNED</span>' +
            "<strong>Unbudgeted</strong>" +
          "</div>" +
          '<div class="tier-box-stats">' +
            "Spent outside itemized estimates: <strong>" + fmt(analytics.unplannedSpent) + "</strong>" +
          "</div>" +
        "</div>";
    }

    document.getElementById("tierSummaryGrid").innerHTML = boxesHtml;

    var tbody = document.getElementById("healthTableBody");
    if (analytics.categories.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No categories found in Detailed_Estimates.</td></tr>';
      return;
    }

    var warnPct = state.config.warningThresholdPct || 85;
    tbody.innerHTML = analytics.categories.map(function (c) {
      var status = window.TrackerAnalytics.getBudgetStatus(c.estimated, c.actual, warnPct);
      var barColor = c.actual > c.estimated ? "var(--danger-text)" : (c.pct >= warnPct ? "#d97706" : "var(--accent-color)");
      var barWidth = Math.min(100, Math.max(0, c.pct)).toFixed(1);
      var varClass = c.variance < 0 ? "text-danger" : "text-success";

      return (
        "<tr>" +
          "<td><strong>" + U.escapeHtml(c.category) + "</strong></td>" +
          "<td>" + U.renderTierBadge(c.tierScope) + "</td>" +
          '<td class="text-right">' + fmt(c.estimated) + "</td>" +
          '<td class="text-right">' + fmt(c.actual) + "</td>" +
          '<td class="text-right fw-600 ' + varClass + '">' + fmt(c.variance) + "</td>" +
          "<td>" +
            '<div class="progress-wrap">' +
              '<div class="progress-bg"><div class="progress-fill" style="width:' + barWidth + "%;background:" + barColor + ';"></div></div>' +
              '<span class="progress-pct">' + c.pct.toFixed(0) + "%</span>" +
            "</div>" +
          "</td>" +
          '<td><span class="badge ' + status.badgeClass + '">' + status.label + "</span></td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderEstimatesTab(state, analyticsArg) {
    var U = window.TrackerUIUtils;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var analytics = analyticsArg || window.TrackerAnalytics.computeAnalytics(state);
    var tierFilter = document.getElementById("estTierFilter").value;
    var catFilter = document.getElementById("estCatFilter").value;
    var search = document.getElementById("estSearch").value.trim().toLowerCase();
    var warnPct = state.config.warningThresholdPct || 85;

    var filtered = (state.estimates || []).filter(function (item) {
      if (tierFilter && item.tier !== tierFilter) return false;
      if (catFilter && item.category !== catFilter) return false;
      if (search) {
        var hay = (item.category + " " + item.subcategory + " " + item.description).toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    var tbody = document.getElementById("estimatesTableBody");
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">No matching estimate items found.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (item) {
      var est = Number(item.estimated) || 0;
      var actual = analytics.subActuals.get(item.category + "::" + item.subcategory) || 0;
      var variance = est - actual;
      var status = window.TrackerAnalytics.getBudgetStatus(est, actual, warnPct);
      var varClass = variance < 0 ? "text-danger" : "text-success";

      return (
        "<tr>" +
          "<td><strong>" + U.escapeHtml(item.category) + "</strong></td>" +
          "<td>" + U.escapeHtml(item.subcategory) + "</td>" +
          "<td>" + U.renderTierBadge(item.tier) + "</td>" +
          '<td class="text-muted">' + U.escapeHtml(item.description || "-") + "</td>" +
          '<td class="text-right">' + fmt(est) + "</td>" +
          '<td class="text-right">' + fmt(actual) + "</td>" +
          '<td class="text-right fw-600 ' + varClass + '">' + fmt(variance) + "</td>" +
          '<td><span class="badge ' + status.badgeClass + '">' + status.label + "</span></td>" +
        "</tr>"
      );
    }).join("");
  }

  function resetExpenseFilters(state) {
    document.getElementById("expSearch").value = "";
    document.getElementById("expCatFilter").value = "";
    window.TrackerUIForms.populateExpenseSubFilter(state);
    document.getElementById("expSubFilter").value = "";
    document.getElementById("expFundFilter").value = "";
    document.getElementById("expUserFilter").value = "";
    document.getElementById("expFromDate").value = "";
    document.getElementById("expToDate").value = "";
    document.getElementById("expShowVoidToggle").checked = false;
    renderExpenseLog(state);
  }

  function renderExpenseLog(state) {
    var U = window.TrackerUIUtils;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };

    var result = window.TrackerAnalytics.filterExpenses(state.expenses, {
      search: document.getElementById("expSearch").value,
      category: document.getElementById("expCatFilter").value,
      subcategory: document.getElementById("expSubFilter").value,
      fundSource: document.getElementById("expFundFilter").value,
      loggedBy: document.getElementById("expUserFilter").value,
      fromDate: document.getElementById("expFromDate").value,
      toDate: document.getElementById("expToDate").value,
      showVoid: document.getElementById("expShowVoidToggle").checked
    });

    document.getElementById("expFilteredCount").textContent =
      result.activeCount + " active" +
      (result.totalCount > result.activeCount ? " (" + (result.totalCount - result.activeCount) + " voided shown)" : "");
    document.getElementById("expFilteredTotal").textContent = "Filtered Active Total: " + fmt(result.activeTotal);

    var tbody = document.getElementById("expenseTableBody");
    if (result.rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">No matching transactions.</td></tr>';
      return;
    }

    tbody.innerHTML = result.rows.map(function (x) {
      var isVoid = x.status === "VOID";
      var rowClass = isVoid ? ' class="row-void"' : "";
      var statusBadge = isVoid
        ? '<span class="badge badge-void">VOID</span>'
        : '<span class="badge badge-success">ACTIVE</span>';

      var actionBtns = isVoid
        ? '<button type="button" class="btn btn-success-outline btn-sm" data-action="restore" data-txn-id="' + U.escapeHtml(x.txnId) + '">Restore</button>'
        : '<button type="button" class="btn btn-outline btn-sm" data-action="edit" data-txn-id="' + U.escapeHtml(x.txnId) + '">Edit</button> ' +
          '<button type="button" class="btn btn-danger-outline btn-sm" data-action="void" data-txn-id="' + U.escapeHtml(x.txnId) + '">Void</button>';

      return (
        "<tr" + rowClass + ">" +
          '<td class="nowrap">' + U.escapeHtml(x.date) + "</td>" +
          "<td>" +
            "<strong>" + U.escapeHtml(x.category) + "</strong>" +
            '<div class="sub-label">' + U.escapeHtml(x.subcategory) + "</div>" +
          "</td>" +
          "<td>" + U.escapeHtml(x.description) + "</td>" +
          '<td class="text-right fw-600 nowrap">' + fmt(x.amount) + "</td>" +
          "<td>" + U.escapeHtml(x.fundSource) + "</td>" +
          "<td>" + U.escapeHtml(x.loggedBy) + "</td>" +
          '<td class="no-strike">' + statusBadge + "</td>" +
          '<td class="text-right nowrap no-strike">' + actionBtns + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderFundsTab(state) {
    var U = window.TrackerUIUtils;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var metrics = window.TrackerAnalytics.computeFundMetrics(state.funds, state.expenses);

    var bannerEl = document.getElementById("fundsSummaryBanner");
    var cardsEl = document.getElementById("fundsVisualGrid");
    var tbody = document.getElementById("fundsTableBody");
    var tfoot = document.getElementById("fundsTableFoot");

    if (metrics.length === 0) {
      bannerEl.innerHTML = "";
      cardsEl.innerHTML = "";
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No fund pools configured in Fund_Sources.</td></tr>';
      tfoot.innerHTML = "";
      return;
    }

    var totalLimit = metrics.reduce(function (s, f) { return s + f.sanctionedLimit; }, 0);
    var totalDrawn = metrics.reduce(function (s, f) { return s + f.drawn; }, 0);
    var totalRemaining = totalLimit - totalDrawn;
    var totalPct = totalLimit > 0 ? (totalDrawn / totalLimit) * 100 : 0;

    bannerEl.innerHTML =
      '<div><div class="kpi-title">Total Available Funds</div><div class="fund-card-amount">' + fmt(totalLimit) + "</div></div>" +
      '<div><div class="kpi-title">Total Spent from Funds</div><div class="fund-card-amount">' + fmt(totalDrawn) + "</div></div>" +
      '<div><div class="kpi-title">Remaining Funds</div><div class="fund-card-amount ' + (totalRemaining < 0 ? "text-danger" : "text-success") + '">' + fmt(totalRemaining) + "</div></div>" +
      '<div><div class="kpi-title">Overall Funds Used</div><div class="fund-card-amount">' + totalPct.toFixed(1) + "%</div></div>";

    cardsEl.innerHTML = metrics.map(function (f) {
      var barColor = f.remaining < 0 ? "var(--danger-text)" : "var(--accent-color)";
      var barWidth = Math.min(100, Math.max(0, f.pct)).toFixed(1);
      var remClass = f.remaining < 0 ? "text-danger" : "text-success";

      return (
        '<div class="fund-card">' +
          '<div class="fund-card-top">' +
            "<strong>" + U.escapeHtml(f.fundName) + "</strong>" +
            '<span class="sub-label">' + f.pct.toFixed(1) + "% drawn</span>" +
          "</div>" +
          '<div class="fund-card-amount ' + remClass + '">' + fmt(f.remaining) + ' <span class="sub-label">remaining</span></div>' +
          '<div class="progress-bg" style="margin:0.5rem 0;"><div class="progress-fill" style="width:' + barWidth + "%;background:" + barColor + ';"></div></div>' +
          '<div class="sub-label">Drawn: <strong>' + fmt(f.drawn) + "</strong> / Limit: <strong>" + fmt(f.sanctionedLimit) + "</strong></div>" +
        "</div>"
      );
    }).join("");

    tbody.innerHTML = metrics.map(function (f) {
      var barColor = f.remaining < 0 ? "var(--danger-text)" : "var(--accent-color)";
      var barWidth = Math.min(100, Math.max(0, f.pct)).toFixed(1);
      var remClass = f.remaining < 0 ? "text-danger" : "text-success";

      return (
        "<tr>" +
          "<td><strong>" + U.escapeHtml(f.fundName) + "</strong></td>" +
          '<td class="text-muted">' + U.escapeHtml(f.notes || "-") + "</td>" +
          '<td class="text-right">' + fmt(f.sanctionedLimit) + "</td>" +
          '<td class="text-right">' + fmt(f.drawn) + "</td>" +
          '<td class="text-right fw-600 ' + remClass + '">' + fmt(f.remaining) + "</td>" +
          "<td>" +
            '<div class="progress-wrap">' +
              '<div class="progress-bg"><div class="progress-fill" style="width:' + barWidth + "%;background:" + barColor + ';"></div></div>' +
              '<span class="progress-pct">' + f.pct.toFixed(1) + "%</span>" +
            "</div>" +
          "</td>" +
        "</tr>"
      );
    }).join("");

    var totalBarColor = totalRemaining < 0 ? "var(--danger-text)" : "var(--accent-color)";
    tfoot.innerHTML =
      "<tr>" +
        "<td>TOTAL FUNDS POOL</td>" +
        '<td class="text-muted">' + metrics.length + " sources combined</td>" +
        '<td class="text-right">' + fmt(totalLimit) + "</td>" +
        '<td class="text-right">' + fmt(totalDrawn) + "</td>" +
        '<td class="text-right ' + (totalRemaining < 0 ? "text-danger" : "text-success") + '">' + fmt(totalRemaining) + "</td>" +
        "<td>" +
          '<div class="progress-wrap">' +
            '<div class="progress-bg"><div class="progress-fill" style="width:' + Math.min(100, totalPct).toFixed(1) + "%;background:" + totalBarColor + ';"></div></div>' +
            '<span class="progress-pct">' + totalPct.toFixed(1) + "%</span>" +
          "</div>" +
        "</td>" +
      "</tr>";
  }

  function renderConfidenceCard(analytics, fmt) {
    var U = window.TrackerUIUtils;
    var conf = analytics.confidence;
    if (!conf) return "";

    var renderScopeBox = function (title, scopeObj) {
      var scoreColor = scopeObj.score >= 75 ? "#16a34a" : (scopeObj.score >= 50 ? "#d97706" : "#dc2626");
      var factorsHtml = scopeObj.factors.map(function (f) {
        var pct = f.max > 0 ? Math.round((f.score / f.max) * 100) : 0;
        var barCol = pct >= 75 ? "#16a34a" : (pct >= 50 ? "#d97706" : "#dc2626");
        return (
          "<div>" +
            '<div class="factor-header">' +
              "<span><strong>" + U.escapeHtml(f.label) + "</strong> (" + U.escapeHtml(f.detail) + ")</span>" +
              "<span>" + f.score + "/" + f.max + "</span>" +
            "</div>" +
            '<div class="factor-bar-bg"><div class="factor-bar-fill" style="width:' + pct + "%;background:" + barCol + ';"></div></div>' +
          "</div>"
        );
      }).join("");

      return (
        '<div class="confidence-box">' +
          '<div class="confidence-score-row">' +
            "<div>" +
              '<div class="kpi-title">' + U.escapeHtml(title) + "</div>" +
              '<div class="sub-label">Est. Remaining Scope: <strong>' + fmt(scopeObj.remainingNeeded) + "</strong></div>" +
            "</div>" +
            '<div style="text-align:right;">' +
              '<div class="confidence-score-num" style="color:' + scoreColor + ';">' + scopeObj.score + "%</div>" +
              '<span class="badge ' + scopeObj.badgeClass + '">' + scopeObj.rating + " Confidence</span>" +
            "</div>" +
          "</div>" +
          '<div class="confidence-factors">' + factorsHtml + "</div>" +
        "</div>"
      );
    };

    return (
      '<div class="chart-card-header" style="margin-bottom:0.4rem;">' +
        "<div>" +
          '<h3 class="chart-title">Budget Completion Confidence Breakdown</h3>' +
          '<p class="chart-subtitle">Evaluates remaining fund coverage, budget headroom, category discipline (excluding 0-estimate placeholders), and unplanned spend</p>' +
        "</div>" +
      "</div>" +
      '<div class="confidence-grid">' +
        renderScopeBox("Primary (Mandatory) Completion", conf.primary) +
        renderScopeBox("Full Build (Primary + Secondary)", conf.full) +
      "</div>"
    );
  }

  function renderAnalyticsTab(state, analytics) {
    var U = window.TrackerUIUtils;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var trends = window.TrackerAnalytics.computeTrends(state, analytics);
    var s = trends.summary;

    document.getElementById("confidenceBreakdownCard").innerHTML = renderConfidenceCard(analytics, fmt);

    document.getElementById("trendStatsGrid").innerHTML =
      '<div class="trend-stat-card">' +
        '<div class="trend-stat-label">Budgeted Categories Health</div>' +
        '<div class="trend-stat-value">' + s.overBudgetCategoryCount + " / " + s.budgetedCategoryCount + " Over</div>" +
        '<div class="trend-stat-sub">Excludes 0-estimate placeholders</div>' +
      "</div>" +
      '<div class="trend-stat-card">' +
        '<div class="trend-stat-label">Top Cost Driver</div>' +
        '<div class="trend-stat-value">' + (s.topCategory ? fmt(s.topCategory.actual) : "-") + "</div>" +
        '<div class="trend-stat-sub">' + (s.topCategory ? U.escapeHtml(s.topCategory.category + " (" + s.topCategory.sharePct.toFixed(1) + "%)") : "No spend yet") + "</div>" +
      "</div>" +
      '<div class="trend-stat-card">' +
        '<div class="trend-stat-label">Largest Single Expense</div>' +
        '<div class="trend-stat-value">' + (s.largestExpense ? fmt(s.largestExpense.amount) : "-") + "</div>" +
        '<div class="trend-stat-sub">' + (s.largestExpense ? U.escapeHtml(s.largestExpense.category + " · " + s.largestExpense.date) : "No entries yet") + "</div>" +
      "</div>" +
      '<div class="trend-stat-card">' +
        '<div class="trend-stat-label">Avg Transaction Size</div>' +
        '<div class="trend-stat-value">' + fmt(s.avgTxnSize) + "</div>" +
        '<div class="trend-stat-sub">' + s.activeTxnCount + " active transaction" + (s.activeTxnCount === 1 ? "" : "s") + "</div>" +
      "</div>";

    window.TrackerCharts.renderRunwayTrendChart(
      document.getElementById("runwayTrendChart"),
      trends.runwaySeries,
      analytics,
      fmt,
      state.config
    );
    window.TrackerCharts.renderTierDonutChart(
      document.getElementById("tierDonutChart"),
      analytics,
      fmt
    );
    window.TrackerCharts.renderAttributionChart(
      document.getElementById("attributionSplitChart"),
      trends,
      fmt
    );
    window.TrackerCharts.renderCategoryComparisonChart(
      document.getElementById("categoryComparisonChart"),
      analytics.activeCategories,
      fmt,
      state.config
    );

    // Top 5 Cost Drivers
    var driversEl = document.getElementById("topCostDriversPanel");
    if (trends.topCostDrivers.length === 0) {
      driversEl.innerHTML = '<div class="empty-chart">No active category spending yet.</div>';
    } else {
      driversEl.innerHTML = '<div class="mini-list">' + trends.topCostDrivers.map(function (d) {
        var status = window.TrackerAnalytics.getBudgetStatus(d.estimated, d.actual, state.config.warningThresholdPct);
        return (
          '<div class="mini-row">' +
            "<div>" +
              '<div class="mini-row-title">' + U.escapeHtml(d.category) + "</div>" +
              '<div class="mini-row-sub">' + d.sharePct.toFixed(1) + "% of total spend · Est: " + fmt(d.estimated) + "</div>" +
            "</div>" +
            '<div style="text-align:right;">' +
              '<div class="fw-600">' + fmt(d.actual) + "</div>" +
              '<span class="badge ' + status.badgeClass + '">' + status.label + "</span>" +
            "</div>" +
          "</div>"
        );
      }).join("") + "</div>";
    }

    // Top 5 Largest Transactions
    var topExpEl = document.getElementById("topExpensesPanel");
    if (trends.topExpenses.length === 0) {
      topExpEl.innerHTML = '<div class="empty-chart">No active transactions logged yet.</div>';
    } else {
      topExpEl.innerHTML = '<div class="mini-list">' + trends.topExpenses.map(function (x) {
        return (
          '<div class="mini-row">' +
            "<div>" +
              '<div class="mini-row-title">' + U.escapeHtml(x.description || x.subcategory) + "</div>" +
              '<div class="mini-row-sub">' + U.escapeHtml(x.category + " · " + x.date + " · " + x.fundSource) + "</div>" +
            "</div>" +
            '<div class="fw-600 nowrap">' + fmt(x.amount) + "</div>" +
          "</div>"
        );
      }).join("") + "</div>";
    }
  }

  return {
    renderHealthTab: renderHealthTab,
    renderEstimatesTab: renderEstimatesTab,
    resetExpenseFilters: resetExpenseFilters,
    renderExpenseLog: renderExpenseLog,
    renderFundsTab: renderFundsTab,
    renderAnalyticsTab: renderAnalyticsTab
  };
})();