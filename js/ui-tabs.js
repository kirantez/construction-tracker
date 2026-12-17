/**
 * Tab View Renderers (Health, Estimates, Expense Log, Funds, Analytics)
 */
window.TrackerUITabs = (function () {
  var collapsed = {};
  var healthStatusFilter = "";

  function U() { return window.TrackerUIUtils; }
  function fmtFor(state) { return function (v) { return U().formatCurrency(v, state.config); }; }
  function colorFor(i) { var p = window.APP_CONFIG.PALETTE; return p[i % p.length]; }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  /* ---------- Tab 1: Budget Health ---------- */
  function setHealthStatusFilter(status) { healthStatusFilter = status || ""; }

  function renderHealthTab(state, analytics) {
    var fmt = fmtFor(state);
    var warnPct = state.config.warningThresholdPct || 85;
    var primPct = analytics.primaryEst > 0 ? (analytics.primarySpent / analytics.primaryEst) * 100 : 0;
    var secPct = analytics.secondaryEst > 0 ? (analytics.secondarySpent / analytics.secondaryEst) * 100 : 0;

    var box = function (badge, label, pct, est, spent, variance) {
      return '<div class="tier-box"><div class="tier-box-header"><span class="badge ' + badge + '">' + label + "</span><strong>" +
        pct.toFixed(1) + '% used</strong></div><div class="progress-bg" style="margin-bottom:0.5rem;"><div class="progress-fill" style="width:' +
        Math.min(100, pct).toFixed(1) + "%;background:" + (pct > 100 ? "var(--danger)" : "var(--accent)") + ';"></div></div>' +
        '<div class="tier-box-stats">Budget <strong>' + fmt(est) + "</strong> · Spent <strong>" + fmt(spent) +
        "</strong> · Left <strong>" + fmt(variance) + "</strong></div></div>";
    };
    var html = box("badge-primary", "PRIMARY", primPct, analytics.primaryEst, analytics.primarySpent, analytics.primaryVariance) +
      box("badge-secondary", "SECONDARY", secPct, analytics.secondaryEst, analytics.secondarySpent, analytics.secondaryVariance);
    if (analytics.unplannedSpent > 0) {
      html += '<div class="tier-box"><div class="tier-box-header"><span class="badge badge-warn">UNPLANNED</span><strong>Unbudgeted</strong></div>' +
        '<div class="tier-box-stats">Spent outside estimate items: <strong>' + fmt(analytics.unplannedSpent) + "</strong></div></div>";
    }
    document.getElementById("tierSummaryGrid").innerHTML = html;

    var rows = analytics.categories.map(function (c) {
      return { c: c, s: window.TrackerAnalytics.getBudgetStatus(c.estimated, c.actual, warnPct) };
    });
    var attn = rows.filter(function (r) { return r.s.label === "OVER BUDGET" || r.s.label === "NEAR LIMIT" || r.s.label === "UNBUDGETED"; })
      .sort(function (a, b) { return b.c.pct - a.c.pct; });
    document.getElementById("attentionList").innerHTML = attn.length === 0
      ? '<div class="attention-empty">All budgeted categories are within limits.</div>'
      : attn.map(function (r) {
        var over = r.s.label === "OVER BUDGET";
        return '<div class="attention-item ' + (over ? "over" : "") + '"><div class="attention-item-top"><strong>' + U().escapeHtml(r.c.category) +
          '</strong><span class="badge ' + r.s.badgeClass + '">' + r.s.label + '</span></div><div class="sub-label">' +
          fmt(r.c.actual) + " of " + fmt(r.c.estimated) + " (" + r.c.pct.toFixed(0) + "%)</div></div>";
      }).join("");

    var tbody = document.getElementById("healthTableBody");
    var shown = rows.filter(function (r) { return !healthStatusFilter || r.s.label === healthStatusFilter; });
    if (!shown.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No categories match.</td></tr>';
      return;
    }
    tbody.innerHTML = shown.map(function (r, i) {
      var c = r.c;
      var bar = c.actual > c.estimated && c.estimated > 0 ? "var(--danger)" : (c.pct >= warnPct ? "var(--warn)" : "var(--accent)");
      var vc = c.variance < 0 ? "text-danger" : "text-success";
      return "<tr>" +
        '<td data-label="Category"><span class="cat-dot" style="background:' + colorFor(i) + ';"></span><strong>' + U().escapeHtml(c.category) + "</strong></td>" +
        '<td data-label="Tier">' + U().renderTierBadge(c.tierScope) + "</td>" +
        '<td data-label="Estimated" class="text-right">' + fmt(c.estimated) + "</td>" +
        '<td data-label="Actual" class="text-right">' + fmt(c.actual) + "</td>" +
        '<td data-label="Variance" class="text-right fw-600 ' + vc + '">' + fmt(c.variance) + "</td>" +
        '<td data-label="Utilization"><div class="progress-wrap"><div class="progress-bg"><div class="progress-fill" style="width:' +
        Math.min(100, c.pct).toFixed(1) + "%;background:" + bar + ';"></div></div><span class="progress-pct">' + c.pct.toFixed(0) + "%</span></div></td>" +
        '<td data-label="Status"><span class="badge ' + r.s.badgeClass + '">' + r.s.label + "</span></td></tr>";
    }).join("");
  }

  /* ---------- Tab 2: Estimates (grouped, with Qty x Rate basis) ---------- */
  function toggleEstimateGroup(cat) { collapsed[cat] = !collapsed[cat]; }
  function toggleAllGroups(state) {
    var cats = {};
    (state.estimates || []).forEach(function (i) { cats[i.category] = true; });
    var names = Object.keys(cats);
    var allCollapsed = names.every(function (n) { return collapsed[n]; });
    names.forEach(function (n) { collapsed[n] = !allCollapsed; });
    return !allCollapsed;
  }

  function renderEstimatesTab(state, analyticsArg) {
    var fmt = fmtFor(state);
    var a = analyticsArg || window.TrackerAnalytics.computeAnalytics(state);
    var tierF = document.getElementById("estTierFilter").value;
    var catF = document.getElementById("estCatFilter").value;
    var search = document.getElementById("estSearch").value.trim().toLowerCase();
    var warnPct = state.config.warningThresholdPct || 85;

    var filtered = (state.estimates || []).filter(function (i) {
      if (tierF && i.tier !== tierF) return false;
      if (catF && i.category !== catF) return false;
      if (search && (i.category + " " + i.subcategory + " " + i.description).toLowerCase().indexOf(search) === -1) return false;
      return true;
    });
    var tbody = document.getElementById("estimatesTableBody");
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">No matching items.</td></tr>';
      return;
    }

    var groups = {}, order = [];
    filtered.forEach(function (i) {
      if (!groups[i.category]) { groups[i.category] = []; order.push(i.category); }
      groups[i.category].push(i);
    });

    var html = "";
    order.forEach(function (cat, gi) {
      var est = 0, act = 0, fc = 0;
      var itemsHtml = groups[cat].map(function (item) {
        var e = Number(item.estimated) || 0;
        var actual = a.subActuals.get(cat + "::" + item.subcategory) || 0;
        var forecast = Math.max(e, actual);
        est += e; act += actual; fc += forecast;
        var s = window.TrackerAnalytics.getBudgetStatus(e, actual, warnPct);
        var label = actual === 0 && e > 0 ? "NOT STARTED" : s.label;
        var badge = actual === 0 && e > 0 ? "badge-muted" : s.badgeClass;
        var v = e - actual;

        var basis = item.usesQtyRate
          ? '<span class="calc-chip">' + Number(item.estQuantity).toLocaleString() + " " + U().escapeHtml(item.unit) + " &times; " + fmt(item.estRate) + "</span>"
          : '<span class="calc-chip manual">Manual</span>';

        return '<tr class="item-row' + (collapsed[cat] ? " hidden" : "") + '" data-group="' + U().escapeHtml(cat) + '">' +
          '<td data-label="Item">' + U().escapeHtml(item.subcategory) + (item.description ? '<div class="sub-label">' + U().escapeHtml(item.description) + "</div>" : "") + "</td>" +
          '<td data-label="Tier">' + U().renderTierBadge(item.tier) + "</td>" +
          '<td data-label="Basis">' + basis + "</td>" +
          '<td data-label="Estimated" class="text-right">' + fmt(e) + "</td>" +
          '<td data-label="Actual" class="text-right">' + fmt(actual) + "</td>" +
          '<td data-label="Forecast" class="text-right">' + fmt(forecast) + "</td>" +
          '<td data-label="Variance" class="text-right fw-600 ' + (v < 0 ? "text-danger" : "text-success") + '">' + fmt(v) + "</td>" +
          '<td data-label="Status"><span class="badge ' + badge + '">' + label + "</span></td></tr>";
      }).join("");

      html += '<tr class="group-row' + (collapsed[cat] ? " collapsed" : "") + '" data-group="' + U().escapeHtml(cat) + '">' +
        '<td colspan="3"><span class="caret">&#9662;</span><span class="cat-dot" style="background:' + colorFor(gi) + ';"></span>' + U().escapeHtml(cat) + " (" + groups[cat].length + ")</td>" +
        '<td class="text-right">' + fmt(est) + '</td><td class="text-right">' + fmt(act) + '</td><td class="text-right">' + fmt(fc) +
        '</td><td class="text-right">' + fmt(est - act) + "</td><td></td></tr>" + itemsHtml;
    });
    tbody.innerHTML = html;
  }

  /* ---------- Tab 3: Expense Log ---------- */
  function resetExpenseFilters(state) {
    ["expSearch", "expCatFilter", "expFundFilter", "expUserFilter", "expFromDate", "expToDate"].forEach(function (id) {
      document.getElementById(id).value = "";
    });
    window.TrackerUIForms.populateExpenseSubFilter(state);
    document.getElementById("expSubFilter").value = "";
    document.getElementById("expShowVoidToggle").checked = false;
    renderExpenseLog(state);
  }

  function renderExpenseLog(state) {
    var fmt = fmtFor(state);
    var r = window.TrackerAnalytics.filterExpenses(state.expenses, {
      search: document.getElementById("expSearch").value,
      category: document.getElementById("expCatFilter").value,
      subcategory: document.getElementById("expSubFilter").value,
      fundSource: document.getElementById("expFundFilter").value,
      loggedBy: document.getElementById("expUserFilter").value,
      fromDate: document.getElementById("expFromDate").value,
      toDate: document.getElementById("expToDate").value,
      showVoid: document.getElementById("expShowVoidToggle").checked
    });

    var allActive = (state.expenses || []).filter(function (x) { return x.status !== "VOID"; }).length;
    setText("expTabCount", allActive);
    setText("expFilteredCount", r.activeCount + " active" + (r.totalCount > r.activeCount ? " (" + (r.totalCount - r.activeCount) + " voided shown)" : ""));
    setText("expFilteredTotal", "Running Total: " + fmt(r.activeTotal));

    var tbody = document.getElementById("expenseTableBody");
    if (!r.rows.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">No matching transactions.</td></tr>';
      return;
    }
    tbody.innerHTML = r.rows.map(function (x) {
      var v = x.status === "VOID", id = U().escapeHtml(x.txnId);
      var btns = v
        ? '<button type="button" class="btn btn-success-outline btn-sm" data-action="restore" data-txn-id="' + id + '">Restore</button>'
        : '<button type="button" class="btn btn-outline btn-sm" data-action="edit" data-txn-id="' + id + '">Edit</button> ' +
          '<button type="button" class="btn btn-danger-outline btn-sm" data-action="void" data-txn-id="' + id + '">Void</button>';

      var qtyLine = "";
      if (x.quantity > 0) {
        var rate = (Number(x.amount) || 0) / x.quantity;
        qtyLine = '<div class="sub-label">' + Number(x.quantity).toLocaleString() + " " + U().escapeHtml(x.unit || "") +
          " @ " + fmt(rate) + "</div>";
      }

      return "<tr" + (v ? ' class="row-void"' : "") + ">" +
        '<td data-label="Date" class="nowrap">' + U().escapeHtml(x.date) + "</td>" +
        '<td data-label="Category"><strong>' + U().escapeHtml(x.category) + '</strong><div class="sub-label">' + U().escapeHtml(x.subcategory) + "</div>" + qtyLine + "</td>" +
        '<td data-label="Description">' + U().escapeHtml(x.description) + "</td>" +
        '<td data-label="Amount" class="text-right fw-600 nowrap">' + fmt(x.amount) + "</td>" +
        '<td data-label="Fund">' + U().escapeHtml(x.fundSource) + "</td>" +
        '<td data-label="By">' + U().escapeHtml(x.loggedBy) + "</td>" +
        '<td data-label="Status" class="no-strike"><span class="badge ' + (v ? "badge-void" : "badge-success") + '">' + (v ? "VOID" : "ACTIVE") + "</span></td>" +
        '<td data-label="Actions" class="text-right nowrap no-strike">' + btns + "</td></tr>";
    }).join("");
  }

  /* ---------- Tab 4: Funds ---------- */
  function renderFundsTab(state, analytics, trends) {
    var fmt = fmtFor(state);
    var metrics = window.TrackerAnalytics.computeFundMetrics(state.funds, state.expenses, analytics);
    var banner = document.getElementById("fundsSummaryBanner");
    var cards = document.getElementById("fundsVisualGrid");
    var tbody = document.getElementById("fundsTableBody");
    var tfoot = document.getElementById("fundsTableFoot");

    window.TrackerCharts.renderFundDrawdownChart(document.getElementById("fundDrawdownChart"),
      trends.fundSeries, trends.fundNames, fmt, state.config);

    if (!metrics.length) {
      banner.innerHTML = ""; cards.innerHTML = ""; tfoot.innerHTML = "";
      tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No fund pools in Fund_Sources.</td></tr>';
      return;
    }
    var L = 0, D = 0, N = 0;
    metrics.forEach(function (f) { L += f.sanctionedLimit; D += f.drawn; N += f.forecastNeed; });
    var R = L - D, P = L > 0 ? (D / L) * 100 : 0;
    var item = function (t, v, cls) { return '<div><div class="kpi-title">' + t + '</div><div class="fund-card-amount ' + (cls || "") + '">' + v + "</div></div>"; };
    banner.innerHTML = item("Total Funds", fmt(L)) + item("Spent", fmt(D)) + item("Remaining", fmt(R), R < 0 ? "text-danger" : "text-success") +
      item("Forecast Need", fmt(N)) + item("Used", P.toFixed(1) + "%");

    cards.innerHTML = metrics.map(function (f) {
      var rc = f.remaining < 0 ? "text-danger" : "text-success";
      var col = f.remaining < 0 ? "var(--danger)" : "var(--accent)";
      return '<div class="fund-card"><div class="fund-card-top"><strong>' + U().escapeHtml(f.fundName) + '</strong><span class="sub-label">' + f.pct.toFixed(1) +
        '% drawn</span></div><div class="fund-card-amount ' + rc + '">' + fmt(f.remaining) + ' <span class="sub-label">left</span></div>' +
        '<div class="progress-bg" style="margin:0.5rem 0;"><div class="progress-fill" style="width:' + Math.min(100, f.pct).toFixed(1) + "%;background:" + col + ';"></div></div>' +
        '<div class="sub-label">Drawn <strong>' + fmt(f.drawn) + "</strong> / Limit <strong>" + fmt(f.sanctionedLimit) + "</strong></div></div>";
    }).join("");

    tbody.innerHTML = metrics.map(function (f) {
      var rc = f.remaining < 0 ? "text-danger" : "text-success";
      var col = f.remaining < 0 ? "var(--danger)" : "var(--accent)";
      return "<tr>" +
        '<td data-label="Fund"><strong>' + U().escapeHtml(f.fundName) + "</strong></td>" +
        '<td data-label="Notes" class="text-muted">' + U().escapeHtml(f.notes || "-") + "</td>" +
        '<td data-label="Limit" class="text-right">' + fmt(f.sanctionedLimit) + "</td>" +
        '<td data-label="Drawn" class="text-right">' + fmt(f.drawn) + "</td>" +
        '<td data-label="Remaining" class="text-right fw-600 ' + rc + '">' + fmt(f.remaining) + "</td>" +
        '<td data-label="Forecast Need" class="text-right">' + fmt(f.forecastNeed) + "</td>" +
        '<td data-label="Utilization"><div class="progress-wrap"><div class="progress-bg"><div class="progress-fill" style="width:' +
        Math.min(100, f.pct).toFixed(1) + "%;background:" + col + ';"></div></div><span class="progress-pct">' + f.pct.toFixed(1) + "%</span></div></td></tr>";
    }).join("");

    tfoot.innerHTML = "<tr><td>TOTAL</td><td>" + metrics.length + ' pools</td><td class="text-right">' + fmt(L) + '</td><td class="text-right">' + fmt(D) +
      '</td><td class="text-right ' + (R < 0 ? "text-danger" : "text-success") + '">' + fmt(R) + '</td><td class="text-right">' + fmt(N) +
      '</td><td class="text-right">' + P.toFixed(1) + "%</td></tr>";
  }

  /* ---------- Tab 5: Analytics ---------- */
  function renderAnalyticsTab(state, analytics, trends) {
    var fmt = fmtFor(state), s = trends.summary, C = window.TrackerCharts;
    var stat = function (l, v, sub) {
      return '<div class="trend-stat-card"><div class="trend-stat-label">' + l + '</div><div class="trend-stat-value">' + v + '</div><div class="trend-stat-sub">' + sub + "</div></div>";
    };
    document.getElementById("trendStatsGrid").innerHTML =
      stat("Transactions", s.activeTxnCount, "Avg " + fmt(s.avgTxnSize)) +
      stat("Categories Over", s.overCount + " / " + s.budgetedCategoryCount, s.nearCount + " near limit") +
      stat("Top Category", s.topCategory ? fmt(s.topCategory.actual) : "-", s.topCategory ? U().escapeHtml(s.topCategory.category) + " (" + s.topCategory.sharePct.toFixed(1) + "%)" : "No spend") +
      stat("Peak Week", s.peakWeek ? fmt(s.peakWeek.spend) : "-", s.peakWeek ? "Week of " + s.peakWeek.label : "No spend");

    C.renderBudgetForecastChart(document.getElementById("budgetForecastChart"), analytics, fmt, state.config);
    C.renderRunwayTrendChart(document.getElementById("runwayTrendChart"), trends.runwaySeries, analytics, fmt, state.config);
    C.renderWeeklyChart(document.getElementById("weeklyChart"), trends.weeklySeries, fmt, state.config);
    C.renderTierDonutChart(document.getElementById("tierDonutChart"), analytics, fmt);
    C.renderCategoryShareChart(document.getElementById("categoryShareChart"), trends.categoryShare, fmt, state.config);
    C.renderAttributionChart(document.getElementById("attributionSplitChart"), trends, fmt);

    var tp = function (label, badge, spent, est, fc) {
      var pct = est > 0 ? (spent / est) * 100 : 0;
      return '<div class="attr-row"><div class="attr-row-header"><span><span class="badge ' + badge + '">' + label + "</span></span><span><strong>" + pct.toFixed(1) +
        '%</strong> <span class="text-muted">' + fmt(spent) + " / " + fmt(est) + '</span></span></div><div class="attr-bar-bg"><div class="attr-bar-fill" style="width:' +
        Math.min(100, pct).toFixed(1) + "%;background:" + (pct > 100 ? "var(--danger)" : "var(--accent)") + ';"></div></div><div class="sub-label">Forecast ' + fmt(fc) + "</div></div>";
    };
    document.getElementById("tierProgressPanel").innerHTML =
      tp("Primary", "badge-primary", analytics.primarySpent, analytics.primaryEst, analytics.primaryForecast) +
      tp("Secondary", "badge-secondary", analytics.secondarySpent, analytics.secondaryEst, analytics.secondaryForecast);

    var top = document.getElementById("topExpensesPanel");
    top.innerHTML = trends.topExpenses.length === 0 ? '<div class="empty-chart">No transactions yet.</div>'
      : '<div class="mini-list">' + trends.topExpenses.map(function (x) {
        return '<div class="mini-row"><div><div class="mini-row-title">' + U().escapeHtml(x.description || x.subcategory) + '</div><div class="mini-row-sub">' +
          U().escapeHtml(x.category + " · " + x.date) + '</div></div><div class="fw-600 nowrap">' + fmt(x.amount) + "</div></div>";
      }).join("") + "</div>";
  }

  return {
    setHealthStatusFilter: setHealthStatusFilter,
    renderHealthTab: renderHealthTab,
    toggleEstimateGroup: toggleEstimateGroup,
    toggleAllGroups: toggleAllGroups,
    renderEstimatesTab: renderEstimatesTab,
    resetExpenseFilters: resetExpenseFilters,
    renderExpenseLog: renderExpenseLog,
    renderFundsTab: renderFundsTab,
    renderAnalyticsTab: renderAnalyticsTab
  };
})();