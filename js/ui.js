/**
 * UI Controller & DOM Renderer
 * Connects user interactions, dropdowns, filters, and modals to TrackerAPI & TrackerAnalytics.
 */
(function () {
  var state = {
    config: Object.assign({}, window.APP_CONFIG.DEFAULT_PROJECT_CONFIG),
    estimates: [],
    funds: [],
    expenses: []
  };

  var toastTimer = null;

  document.addEventListener("DOMContentLoaded", function () {
    setDefaultQuickEntryDate();
    bindEvents();
    syncData();
  });

  function setDefaultQuickEntryDate() {
    var dateInput = document.getElementById("qeDate");
    if (dateInput) dateInput.valueAsDate = new Date();
  }

  function bindEvents() {
    document.getElementById("refreshBtn").addEventListener("click", syncData);

    // Tab switching
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetId = btn.getAttribute("data-tab");
        document.querySelectorAll(".tab-btn").forEach(function (b) { b.classList.remove("active"); });
        document.querySelectorAll(".tab-content").forEach(function (c) { c.classList.remove("active"); });
        btn.classList.add("active");
        document.getElementById(targetId).classList.add("active");
      });
    });

    // Quick Entry form events
    document.getElementById("qeCategory").addEventListener("change", function () {
      populateSubcategorySelect("qeCategory", "qeSubcategory");
      updateBudgetPreview();
    });
    document.getElementById("qeSubcategory").addEventListener("change", updateBudgetPreview);
    document.getElementById("qeAmount").addEventListener("input", updateBudgetPreview);
    document.getElementById("qeLoggedBy").addEventListener("change", function (e) {
      if (e.target.value) {
        localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.PREFERRED_USER, e.target.value);
      }
    });
    document.getElementById("quickExpenseForm").addEventListener("submit", handleQuickAddSubmit);

    // Tab 2 (Detailed Estimates) filters
    document.getElementById("estTierFilter").addEventListener("change", function () { renderEstimatesTab(); });
    document.getElementById("estCatFilter").addEventListener("change", function () { renderEstimatesTab(); });
    document.getElementById("estSearch").addEventListener("input", function () { renderEstimatesTab(); });

    // Tab 3 (Expense Log) filters
    document.getElementById("expSearch").addEventListener("input", renderExpenseLog);
    document.getElementById("expCatFilter").addEventListener("change", function () {
      populateExpenseSubFilter();
      renderExpenseLog();
    });
    document.getElementById("expSubFilter").addEventListener("change", renderExpenseLog);
    document.getElementById("expFundFilter").addEventListener("change", renderExpenseLog);
    document.getElementById("expUserFilter").addEventListener("change", renderExpenseLog);
    document.getElementById("expFromDate").addEventListener("change", renderExpenseLog);
    document.getElementById("expToDate").addEventListener("change", renderExpenseLog);
    document.getElementById("expShowVoidToggle").addEventListener("change", renderExpenseLog);
    document.getElementById("expResetFiltersBtn").addEventListener("click", resetExpenseFilters);

    // Delegated Edit / Void / Restore buttons inside Expense Log table
    document.getElementById("expenseTableBody").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-action]");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      var txnId = btn.getAttribute("data-txn-id");

      if (action === "edit") openEditModal(txnId);
      else if (action === "void") handleVoidExpense(txnId);
      else if (action === "restore") handleRestoreExpense(txnId);
    });

    // Edit Modal events
    document.getElementById("editCategory").addEventListener("change", function () {
      populateSubcategorySelect("editCategory", "editSubcategory");
    });
    document.getElementById("editExpenseForm").addEventListener("submit", handleEditSubmit);
    document.getElementById("editCloseBtn").addEventListener("click", closeEditModal);
    document.getElementById("editCancelBtn").addEventListener("click", closeEditModal);
    document.getElementById("editModal").addEventListener("click", function (e) {
      if (e.target.id === "editModal") closeEditModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeEditModal();
    });
  }

  async function syncData() {
    var statusEl = document.getElementById("syncStatus");
    if (!window.TrackerAPI.isApiConfigured()) {
      statusEl.textContent = "API URL Required";
      showToast("Set API_URL in js/config.js with your Apps Script /exec URL.", 5000);
      return;
    }

    statusEl.textContent = "Syncing...";
    try {
      var data = await window.TrackerAPI.fetchLedgerState();
      applyBackendState(data);
      statusEl.textContent = "Synced " + new Date().toLocaleTimeString();
    } catch (err) {
      console.error(err);
      statusEl.textContent = "Sync Error";
      showToast("Sync failed: " + err.message, 4500);
    }
  }

  function applyBackendState(data) {
    state.config = data.config || state.config;
    state.estimates = Array.isArray(data.estimates) ? data.estimates : [];
    state.funds = Array.isArray(data.funds) ? data.funds : [];
    state.expenses = Array.isArray(data.expenses) ? data.expenses : [];

    renderHeader();
    populateAllDropdowns();
    renderAllViews();
  }

  function formatCurrency(val) {
    var num = Number(val) || 0;
    try {
      return new Intl.NumberFormat(state.config.currencyLocale || "en-IN", {
        style: "currency",
        currency: state.config.currencyCode || "INR",
        maximumFractionDigits: 0
      }).format(num);
    } catch (e) {
      return num.toLocaleString();
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderHeader() {
    var cfg = state.config;
    document.title = cfg.projectTitle;
    document.getElementById("projectTitle").textContent = cfg.projectTitle;

    var subParts = [cfg.projectSubtitle, cfg.areaBreakdown].filter(Boolean);
    document.getElementById("projectSubtitle").textContent = subParts.join(" | ");
  }

  function populateAllDropdowns() {
    var taxonomy = window.TrackerAnalytics.buildTaxonomy(state.estimates);

    // Quick Add & Edit Category dropdowns
    ["qeCategory", "editCategory"].forEach(function (id) {
      var el = document.getElementById(id);
      var prev = el.value;
      el.innerHTML = "";
      taxonomy.forEach(function (t) {
        var opt = document.createElement("option");
        opt.value = t.category;
        opt.textContent = t.category + " (" + t.tierScope + ")";
        el.appendChild(opt);
      });
      if (prev && taxonomy.some(function (t) { return t.category === prev; })) {
        el.value = prev;
      }
    });
    populateSubcategorySelect("qeCategory", "qeSubcategory");

    // Category filter dropdowns
    ["estCatFilter", "expCatFilter"].forEach(function (id) {
      var el = document.getElementById(id);
      var prev = el.value;
      el.innerHTML = '<option value="">All Categories</option>';
      taxonomy.forEach(function (t) {
        var opt = document.createElement("option");
        opt.value = t.category;
        opt.textContent = t.category;
        el.appendChild(opt);
      });
      el.value = prev;
    });
    populateExpenseSubFilter();

    // Fund Source dropdowns
    ["qeFund", "editFund"].forEach(function (id) {
      var el = document.getElementById(id);
      var prev = el.value;
      el.innerHTML = "";
      state.funds.forEach(function (f) {
        var opt = document.createElement("option");
        opt.value = f.fundName;
        opt.textContent = f.fundName + " (Limit: " + formatCurrency(f.sanctionedLimit) + ")";
        el.appendChild(opt);
      });
      if (prev && state.funds.some(function (f) { return f.fundName === prev; })) {
        el.value = prev;
      }
    });

    var expFundFilter = document.getElementById("expFundFilter");
    var prevFundFilter = expFundFilter.value;
    expFundFilter.innerHTML = '<option value="">All Fund Sources</option>';
    state.funds.forEach(function (f) {
      var opt = document.createElement("option");
      opt.value = f.fundName;
      opt.textContent = f.fundName;
      expFundFilter.appendChild(opt);
    });
    expFundFilter.value = prevFundFilter;

    // Logged By User dropdowns
    var users = state.config.users || [];
    var preferredUser = localStorage.getItem(window.APP_CONFIG.STORAGE_KEYS.PREFERRED_USER);

    ["qeLoggedBy", "editLoggedBy"].forEach(function (id) {
      var el = document.getElementById(id);
      var prev = el.value;
      el.innerHTML = "";
      users.forEach(function (u) {
        var opt = document.createElement("option");
        opt.value = u;
        opt.textContent = u;
        el.appendChild(opt);
      });
      if (id === "qeLoggedBy" && preferredUser && users.indexOf(preferredUser) !== -1) {
        el.value = preferredUser;
      } else if (prev && users.indexOf(prev) !== -1) {
        el.value = prev;
      }
    });

    var expUserFilter = document.getElementById("expUserFilter");
    var prevUserFilter = expUserFilter.value;
    expUserFilter.innerHTML = '<option value="">All Users</option>';
    users.forEach(function (u) {
      var opt = document.createElement("option");
      opt.value = u;
      opt.textContent = u;
      expUserFilter.appendChild(opt);
    });
    expUserFilter.value = prevUserFilter;
  }

  function populateSubcategorySelect(catSelectId, subSelectId, ensureValue) {
    var catName = document.getElementById(catSelectId).value;
    var subEl = document.getElementById(subSelectId);
    var taxonomy = window.TrackerAnalytics.buildTaxonomy(state.estimates);
    var catObj = taxonomy.find(function (t) { return t.category === catName; });
    var otherLabel = window.APP_CONFIG.OTHER_SUBCATEGORY;

    subEl.innerHTML = "";
    if (catObj) {
      catObj.subcategories.forEach(function (sub) {
        var opt = document.createElement("option");
        opt.value = sub.name;
        opt.textContent = sub.name + " (" + sub.tier + ")";
        subEl.appendChild(opt);
      });
    }

    // Always append "Other / Unplanned" to support ad-hoc expenses per category
    var otherOpt = document.createElement("option");
    otherOpt.value = otherLabel;
    otherOpt.textContent = otherLabel;
    subEl.appendChild(otherOpt);

    if (ensureValue && !Array.from(subEl.options).some(function (o) { return o.value === ensureValue; })) {
      var customOpt = document.createElement("option");
      customOpt.value = ensureValue;
      customOpt.textContent = ensureValue;
      subEl.appendChild(customOpt);
    }
  }

  function populateExpenseSubFilter() {
    var catName = document.getElementById("expCatFilter").value;
    var subEl = document.getElementById("expSubFilter");
    var prev = subEl.value;
    subEl.innerHTML = '<option value="">All Subcategories</option>';

    var taxonomy = window.TrackerAnalytics.buildTaxonomy(state.estimates);
    var list = catName ? taxonomy.filter(function (t) { return t.category === catName; }) : taxonomy;

    list.forEach(function (t) {
      t.subcategories.forEach(function (sub) {
        var opt = document.createElement("option");
        opt.value = sub.name;
        opt.textContent = catName ? sub.name : (t.category + " - " + sub.name);
        subEl.appendChild(opt);
      });
    });

    var otherLabel = window.APP_CONFIG.OTHER_SUBCATEGORY;
    var otherOpt = document.createElement("option");
    otherOpt.value = otherLabel;
    otherOpt.textContent = otherLabel;
    subEl.appendChild(otherOpt);

    subEl.value = prev;
  }

  function updateBudgetPreview() {
    var catName = document.getElementById("qeCategory").value;
    var subName = document.getElementById("qeSubcategory").value;
    var amt = parseFloat(document.getElementById("qeAmount").value) || 0;
    var previewEl = document.getElementById("qeBudgetPreview");

    if (!catName) {
      previewEl.style.display = "none";
      return;
    }

    var analytics = window.TrackerAnalytics.computeAnalytics(state);
    var catObj = analytics.categories.find(function (c) { return c.category === catName; });
    if (!catObj) {
      previewEl.style.display = "none";
      return;
    }

    var estItem = state.estimates.find(function (item) {
      return item.category === catName && item.subcategory === subName;
    });

    var catAfter = catObj.variance - amt;
    var html = "<div><strong>" + escapeHtml(catName) + "</strong> remaining: <strong>" + formatCurrency(catObj.variance) + "</strong>";
    if (amt > 0) {
      html += " &rarr; After entry: <strong>" + formatCurrency(catAfter) + "</strong>";
    }
    html += "</div>";

    if (estItem) {
      var itemSpent = analytics.subActuals.get(catName + "::" + subName) || 0;
      var itemRemain = (Number(estItem.estimated) || 0) - itemSpent;
      html += '<div class="sub-label" style="margin-top:2px;">Item (' + escapeHtml(estItem.tier) + ') remaining: <strong>' + formatCurrency(itemRemain) + "</strong></div>";
    }

    previewEl.innerHTML = html;
    previewEl.style.display = "block";
  }

  function renderAllViews() {
    var analytics = window.TrackerAnalytics.computeAnalytics(state);
    renderKpisAndAlerts(analytics);
    renderHealthTab(analytics);
    renderEstimatesTab(analytics);
    renderExpenseLog();
    renderFundsTab();
    updateBudgetPreview();
  }

  function renderKpisAndAlerts(analytics) {
    document.getElementById("totalEstKpi").textContent = formatCurrency(analytics.totalEst);
    var area = Number(state.config.totalArea) || 0;
    var unit = state.config.areaUnit || "SFT";
    document.getElementById("perUnitKpi").textContent = area > 0
      ? formatCurrency(analytics.totalEst / area) + " / " + unit + " (" + area.toLocaleString() + " " + unit + ")"
      : "Set Total_Area in Project_Config for per-unit rate";

    document.getElementById("totalSpentKpi").textContent = formatCurrency(analytics.totalSpent);
    var spentPct = analytics.totalEst > 0 ? ((analytics.totalSpent / analytics.totalEst) * 100).toFixed(1) : "0.0";
    document.getElementById("spentPctKpi").textContent = spentPct + "% of total budget utilized";

    var balEl = document.getElementById("balanceKpi");
    var balSub = document.getElementById("balanceSubtext");
    balEl.textContent = formatCurrency(analytics.totalVariance);
    if (analytics.totalVariance < 0) {
      balEl.className = "kpi-value text-danger";
      balSub.textContent = "OVER BUDGET by " + formatCurrency(Math.abs(analytics.totalVariance));
    } else {
      balEl.className = "kpi-value text-success";
      balSub.textContent = "UNDER BUDGET";
    }

    var primEl = document.getElementById("primaryRemainKpi");
    primEl.textContent = formatCurrency(analytics.primaryVariance);
    primEl.className = analytics.primaryVariance < 0 ? "kpi-value text-danger" : "kpi-value";
    document.getElementById("primarySubtext").textContent =
      "Primary Spent: " + formatCurrency(analytics.primarySpent) + " / " + formatCurrency(analytics.primaryEst);

    var banner = document.getElementById("tierAlertBanner");
    if (analytics.tierAlert && analytics.tierAlert.type === "TIER_BREACH") {
      banner.style.display = "block";
      banner.textContent =
        "TIER PROTECTION ALERT: Secondary enhancements are over budget by " +
        formatCurrency(analytics.tierAlert.secondaryOverage) +
        ", threatening " + formatCurrency(analytics.tierAlert.neededForPrimary) +
        " required for remaining Primary mandatory milestones.";
    } else if (analytics.tierAlert && analytics.tierAlert.type === "PRIMARY_OVERRUN") {
      banner.style.display = "block";
      banner.textContent =
        "PRIMARY BUDGET OVERRUN: Mandatory items have exceeded baseline estimates by " +
        formatCurrency(analytics.tierAlert.overage) + ".";
    } else {
      banner.style.display = "none";
    }
  }

  function renderTierBadge(tierScope) {
    if (tierScope === "Secondary") return '<span class="badge badge-secondary">Secondary</span>';
    if (tierScope === "Mixed") return '<span class="badge badge-mixed">Mixed</span>';
    return '<span class="badge badge-primary">Primary</span>';
  }

  function renderHealthTab(analytics) {
    var primPct = analytics.primaryEst > 0 ? ((analytics.primarySpent / analytics.primaryEst) * 100).toFixed(1) : "0.0";
    var secPct = analytics.secondaryEst > 0 ? ((analytics.secondarySpent / analytics.secondaryEst) * 100).toFixed(1) : "0.0";

    var boxesHtml =
      '<div class="tier-box">' +
        '<div class="tier-box-header">' +
          '<span class="badge badge-primary">PRIMARY (MANDATORY)</span>' +
          "<strong>" + primPct + "% used</strong>" +
        "</div>" +
        '<div class="tier-box-stats">' +
          "Budget: <strong>" + formatCurrency(analytics.primaryEst) + "</strong> | " +
          "Spent: <strong>" + formatCurrency(analytics.primarySpent) + "</strong> | " +
          "Variance: <strong>" + formatCurrency(analytics.primaryVariance) + "</strong>" +
        "</div>" +
      "</div>" +
      '<div class="tier-box">' +
        '<div class="tier-box-header">' +
          '<span class="badge badge-secondary">SECONDARY (ENHANCEMENT)</span>' +
          "<strong>" + secPct + "% used</strong>" +
        "</div>" +
        '<div class="tier-box-stats">' +
          "Budget: <strong>" + formatCurrency(analytics.secondaryEst) + "</strong> | " +
          "Spent: <strong>" + formatCurrency(analytics.secondarySpent) + "</strong> | " +
          "Variance: <strong>" + formatCurrency(analytics.secondaryVariance) + "</strong>" +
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
            "Spent outside itemized estimates: <strong>" + formatCurrency(analytics.unplannedSpent) + "</strong>" +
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
          "<td><strong>" + escapeHtml(c.category) + "</strong></td>" +
          "<td>" + renderTierBadge(c.tierScope) + "</td>" +
          '<td class="text-right">' + formatCurrency(c.estimated) + "</td>" +
          '<td class="text-right">' + formatCurrency(c.actual) + "</td>" +
          '<td class="text-right fw-600 ' + varClass + '">' + formatCurrency(c.variance) + "</td>" +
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

  function renderEstimatesTab(analyticsArg) {
    var analytics = analyticsArg || window.TrackerAnalytics.computeAnalytics(state);
    var tierFilter = document.getElementById("estTierFilter").value;
    var catFilter = document.getElementById("estCatFilter").value;
    var search = document.getElementById("estSearch").value.trim().toLowerCase();
    var warnPct = state.config.warningThresholdPct || 85;

    var filtered = state.estimates.filter(function (item) {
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
          "<td><strong>" + escapeHtml(item.category) + "</strong></td>" +
          "<td>" + escapeHtml(item.subcategory) + "</td>" +
          "<td>" + renderTierBadge(item.tier) + "</td>" +
          '<td class="text-muted">' + escapeHtml(item.description || "-") + "</td>" +
          '<td class="text-right">' + formatCurrency(est) + "</td>" +
          '<td class="text-right">' + formatCurrency(actual) + "</td>" +
          '<td class="text-right fw-600 ' + varClass + '">' + formatCurrency(variance) + "</td>" +
          '<td><span class="badge ' + status.badgeClass + '">' + status.label + "</span></td>" +
        "</tr>"
      );
    }).join("");
  }

  function resetExpenseFilters() {
    document.getElementById("expSearch").value = "";
    document.getElementById("expCatFilter").value = "";
    populateExpenseSubFilter();
    document.getElementById("expSubFilter").value = "";
    document.getElementById("expFundFilter").value = "";
    document.getElementById("expUserFilter").value = "";
    document.getElementById("expFromDate").value = "";
    document.getElementById("expToDate").value = "";
    document.getElementById("expShowVoidToggle").checked = false;
    renderExpenseLog();
  }

  function renderExpenseLog() {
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
    document.getElementById("expFilteredTotal").textContent = "Filtered Active Total: " + formatCurrency(result.activeTotal);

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
        ? '<button type="button" class="btn btn-success-outline btn-sm" data-action="restore" data-txn-id="' + escapeHtml(x.txnId) + '">Restore</button>'
        : '<button type="button" class="btn btn-outline btn-sm" data-action="edit" data-txn-id="' + escapeHtml(x.txnId) + '">Edit</button> ' +
          '<button type="button" class="btn btn-danger-outline btn-sm" data-action="void" data-txn-id="' + escapeHtml(x.txnId) + '">Void</button>';

      return (
        "<tr" + rowClass + ">" +
          '<td class="nowrap">' + escapeHtml(x.date) + "</td>" +
          "<td>" +
            "<strong>" + escapeHtml(x.category) + "</strong>" +
            '<div class="sub-label">' + escapeHtml(x.subcategory) + "</div>" +
          "</td>" +
          "<td>" + escapeHtml(x.description) + "</td>" +
          '<td class="text-right fw-600 nowrap">' + formatCurrency(x.amount) + "</td>" +
          "<td>" + escapeHtml(x.fundSource) + "</td>" +
          "<td>" + escapeHtml(x.loggedBy) + "</td>" +
          '<td class="no-strike">' + statusBadge + "</td>" +
          '<td class="text-right nowrap no-strike">' + actionBtns + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderFundsTab() {
    var metrics = window.TrackerAnalytics.computeFundMetrics(state.funds, state.expenses);
    var tbody = document.getElementById("fundsTableBody");

    if (metrics.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No fund pools configured in Fund_Sources.</td></tr>';
      return;
    }

    tbody.innerHTML = metrics.map(function (f) {
      var barColor = f.remaining < 0 ? "var(--danger-text)" : "var(--accent-color)";
      var barWidth = Math.min(100, Math.max(0, f.pct)).toFixed(1);
      var remClass = f.remaining < 0 ? "text-danger" : "text-success";

      return (
        "<tr>" +
          "<td><strong>" + escapeHtml(f.fundName) + "</strong></td>" +
          '<td class="text-muted">' + escapeHtml(f.notes || "-") + "</td>" +
          '<td class="text-right">' + formatCurrency(f.sanctionedLimit) + "</td>" +
          '<td class="text-right">' + formatCurrency(f.drawn) + "</td>" +
          '<td class="text-right fw-600 ' + remClass + '">' + formatCurrency(f.remaining) + "</td>" +
          "<td>" +
            '<div class="progress-wrap">' +
              '<div class="progress-bg"><div class="progress-fill" style="width:' + barWidth + "%;background:" + barColor + ';"></div></div>' +
              '<span class="progress-pct">' + f.pct.toFixed(1) + "%</span>" +
            "</div>" +
          "</td>" +
        "</tr>"
      );
    }).join("");
  }

  async function handleQuickAddSubmit(e) {
    e.preventDefault();
    var btn = document.getElementById("qeSubmitBtn");
    var payload = {
      date: document.getElementById("qeDate").value,
      category: document.getElementById("qeCategory").value,
      subcategory: document.getElementById("qeSubcategory").value,
      description: document.getElementById("qeDesc").value.trim(),
      amount: parseFloat(document.getElementById("qeAmount").value),
      fundSource: document.getElementById("qeFund").value,
      loggedBy: document.getElementById("qeLoggedBy").value
    };

    await runMutation(btn, "Saving...", function () {
      return window.TrackerAPI.addExpense(payload);
    }, function () {
      var currentUser = payload.loggedBy;
      document.getElementById("quickExpenseForm").reset();
      setDefaultQuickEntryDate();
      document.getElementById("qeLoggedBy").value = currentUser;
      populateSubcategorySelect("qeCategory", "qeSubcategory");
      updateBudgetPreview();
      showToast("Transaction saved to Google Sheets.");
    });
  }

  function openEditModal(txnId) {
    var txn = state.expenses.find(function (x) { return x.txnId === txnId; });
    if (!txn) return;

    document.getElementById("editTxnId").value = txn.txnId;
    document.getElementById("editDate").value = txn.date;

    var catEl = document.getElementById("editCategory");
    if (!Array.from(catEl.options).some(function (o) { return o.value === txn.category; })) {
      var extraCat = document.createElement("option");
      extraCat.value = txn.category;
      extraCat.textContent = txn.category;
      catEl.appendChild(extraCat);
    }
    catEl.value = txn.category;

    populateSubcategorySelect("editCategory", "editSubcategory", txn.subcategory);
    document.getElementById("editSubcategory").value = txn.subcategory;
    document.getElementById("editDesc").value = txn.description;
    document.getElementById("editAmount").value = txn.amount;
    document.getElementById("editFund").value = txn.fundSource;
    document.getElementById("editLoggedBy").value = txn.loggedBy;

    document.getElementById("editModal").classList.add("open");
  }

  function closeEditModal() {
    document.getElementById("editModal").classList.remove("open");
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    var btn = document.getElementById("editSaveBtn");
    var payload = {
      txnId: document.getElementById("editTxnId").value,
      date: document.getElementById("editDate").value,
      category: document.getElementById("editCategory").value,
      subcategory: document.getElementById("editSubcategory").value,
      description: document.getElementById("editDesc").value.trim(),
      amount: parseFloat(document.getElementById("editAmount").value),
      fundSource: document.getElementById("editFund").value,
      loggedBy: document.getElementById("editLoggedBy").value
    };

    await runMutation(btn, "Updating...", function () {
      return window.TrackerAPI.updateExpense(payload);
    }, function () {
      closeEditModal();
      showToast("Transaction updated.");
    });
  }

  async function handleVoidExpense(txnId) {
    if (!confirm("Void this transaction? It will be marked VOID for audit history and excluded from totals.")) {
      return;
    }
    await runMutation(null, "", function () {
      return window.TrackerAPI.voidExpense(txnId);
    }, function () {
      showToast("Transaction marked as VOID.");
    });
  }

  async function handleRestoreExpense(txnId) {
    await runMutation(null, "", function () {
      return window.TrackerAPI.restoreExpense(txnId);
    }, function () {
      showToast("Transaction restored to ACTIVE.");
    });
  }

  async function runMutation(btn, loadingText, apiCallFn, onSuccess) {
    var origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = loadingText;
    }

    try {
      var data = await apiCallFn();
      applyBackendState(data);
      document.getElementById("syncStatus").textContent = "Synced " + new Date().toLocaleTimeString();
      if (onSuccess) onSuccess();
    } catch (err) {
      console.error(err);
      showToast("Error: " + err.message, 4500);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  function showToast(msg, duration) {
    var toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove("show");
    }, duration || 3000);
  }
})();