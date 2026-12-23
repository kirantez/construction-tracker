/**
 * Application Orchestrator & Entry Point
 */
(function () {
  var trackerView = new URLSearchParams(window.location.search).get("view");
  var trackerMobile = trackerView === "mobile" ||
    (trackerView !== "desktop" && window.matchMedia &&
      window.matchMedia("(max-width: 767px) and (pointer: coarse)").matches);

  if (trackerMobile) {
    var trackerMobileScript = document.createElement("script");
    trackerMobileScript.src = "js/mobile.js";
    trackerMobileScript.onerror = function () {
      var desktop = new URL(window.location.href);
      desktop.searchParams.set("view", "desktop");
      window.location.replace(desktop.href);
    };
    document.head.appendChild(trackerMobileScript);
    return;
  }

  var state = {
    config: Object.assign({}, window.APP_CONFIG.DEFAULT_PROJECT_CONFIG),
    estimates: [],
    funds: [],
    expenses: []
  };
  window.__trackerState = state; // lets ui-forms.js reach state

  var $ = function (id) { return document.getElementById(id); };
  var Tabs = function () { return window.TrackerUITabs; };
  var Forms = function () { return window.TrackerUIForms; };
  var Materials = function () { return window.TrackerUIMaterials; };
  var Manage = function () { return window.TrackerUIManage; };

  document.addEventListener("DOMContentLoaded", function () {
    Forms().setDefaultQuickEntryDate();
    Forms().initDrawer();
    window.TrackerCharts.initTooltips();
    window.TrackerUIUtils.initTheme(function () { renderAllViews(); });
    bindEvents();
    Manage().init(state, runMutation);

    // Instant paint from cache, then background sync
    var cached = window.TrackerUIUtils.loadCachedState();
    if (cached) {
      applyBackendState(cached, false);
      $("syncStatus").textContent = "Cached · Refreshing...";
    }
    syncData(false);
  });

  function rerenderEstimates() { Tabs().renderEstimatesTab(state); }
  function rerenderLog() { Tabs().renderExpenseLog(state); }
  function rerenderMaterials() {
    var analytics = window.TrackerAnalytics.computeAnalytics(state);
    Materials().render(state, analytics, window.TrackerAnalytics.computeMaterials(state, analytics));
  }

  function bindEvents() {
    $("refreshBtn").addEventListener("click", function () { syncData(true); });

    // Tab switching
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll(".tab-btn").forEach(function (b) { b.classList.remove("active"); });
        document.querySelectorAll(".tab-content").forEach(function (c) { c.classList.remove("active"); });
        btn.classList.add("active");
        $(btn.getAttribute("data-tab")).classList.add("active");
      });
    });

    // Health status chips
    $("healthStatusChips").addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      document.querySelectorAll("#healthStatusChips .chip").forEach(function (c) { c.classList.remove("active"); });
      chip.classList.add("active");
      Tabs().setHealthStatusFilter(chip.getAttribute("data-status"));
      Tabs().renderHealthTab(state, window.TrackerAnalytics.computeAnalytics(state));
    });

    // Quick Add
    $("qeCategory").addEventListener("change", function () {
      Forms().populateSubcategorySelect(state, "qeCategory", "qeSubcategory");
      Forms().updateBudgetPreview(state);
    });
    $("qeSubcategory").addEventListener("change", function () {
      Forms().syncQtyGroup(state, "qe");
      Forms().updateBudgetPreview(state);
    });
    $("qeAmount").addEventListener("input", function () { Forms().updateBudgetPreview(state); });
    $("qeQuantity").addEventListener("input", function () { Forms().updateRateLine(state); });
    $("qeLoggedBy").addEventListener("change", function (e) {
      if (e.target.value) localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.PREFERRED_USER, e.target.value);
    });
    $("quickExpenseForm").addEventListener("submit", function (e) {
      Forms().handleQuickAddSubmit(e, state, runMutation);
    });

    // Estimates tab
    ["estTierFilter", "estCatFilter"].forEach(function (id) { $(id).addEventListener("change", rerenderEstimates); });
    $("estSearch").addEventListener("input", rerenderEstimates);
    $("estToggleAllBtn").addEventListener("click", function () {
      var nowCollapsed = Tabs().toggleAllGroups(state);
      $("estToggleAllBtn").textContent = nowCollapsed ? "Expand All" : "Collapse All";
      rerenderEstimates();
    });
    $("estimatesTableBody").addEventListener("click", function (e) {
      var row = e.target.closest("tr.group-row");
      if (!row) return;
      Tabs().toggleEstimateGroup(row.getAttribute("data-group"));
      rerenderEstimates();
    });

    // Materials tab
    $("matCatFilter").addEventListener("change", rerenderMaterials);
    $("matSearch").addEventListener("input", rerenderMaterials);
    $("matTrendSelect").addEventListener("change", rerenderMaterials);

    // Expense log filters
    $("expSearch").addEventListener("input", rerenderLog);
    $("expCatFilter").addEventListener("change", function () {
      Forms().populateExpenseSubFilter(state);
      rerenderLog();
    });
    ["expSubFilter", "expFundFilter", "expUserFilter", "expFromDate", "expToDate", "expShowVoidToggle"]
      .forEach(function (id) { $(id).addEventListener("change", rerenderLog); });
    $("expResetFiltersBtn").addEventListener("click", function () { Tabs().resetExpenseFilters(state); });

    // Edit / Void / Restore
    $("expenseTableBody").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-action]");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      var txnId = btn.getAttribute("data-txn-id");
      if (action === "edit") Forms().openEditModal(txnId, state);
      else if (action === "void") Forms().handleVoidExpense(txnId, runMutation);
      else if (action === "restore") Forms().handleRestoreExpense(txnId, runMutation);
    });

    // Edit modal
    $("editCategory").addEventListener("change", function () {
      Forms().populateSubcategorySelect(state, "editCategory", "editSubcategory");
      Forms().syncQtyGroup(state, "edit");
    });
    $("editSubcategory").addEventListener("change", function () {
      Forms().syncQtyGroup(state, "edit");
    });
    $("editExpenseForm").addEventListener("submit", function (e) { Forms().handleEditSubmit(e, runMutation); });
    $("editCloseBtn").addEventListener("click", Forms().closeEditModal);
    $("editCancelBtn").addEventListener("click", Forms().closeEditModal);
    $("editModal").addEventListener("click", function (e) {
      if (e.target.id === "editModal") Forms().closeEditModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { Forms().closeEditModal(); Forms().closeDrawer(); }
    });
  }

  async function syncData(forceRefresh) {
    var statusEl = $("syncStatus");
    if (!window.TrackerAPI.isApiConfigured()) {
      statusEl.textContent = "API URL Required";
      window.TrackerUIUtils.showToast("Set API_URL in js/config.js.", 5000);
      return;
    }
    statusEl.textContent = forceRefresh ? "Force Syncing..." : "Syncing...";
    try {
      var data = await window.TrackerAPI.fetchLedgerState(forceRefresh);
      applyBackendState(data, true);
      statusEl.textContent = "Synced " + new Date().toLocaleTimeString();
    } catch (err) {
      console.error(err);
      statusEl.textContent = "Sync Error";
      window.TrackerUIUtils.showToast("Sync failed: " + err.message, 4500);
    }
  }

  function applyBackendState(data, persist) {
    state.config = Object.assign({}, window.APP_CONFIG.DEFAULT_PROJECT_CONFIG, data.config || {});
    if (!Array.isArray(state.config.units)) state.config.units = [];
    state.estimates = Array.isArray(data.estimates) ? data.estimates : [];
    state.funds = Array.isArray(data.funds) ? data.funds : [];
    state.expenses = Array.isArray(data.expenses) ? data.expenses : [];

    if (persist !== false) {
      window.TrackerUIUtils.saveCachedState({
        config: state.config, estimates: state.estimates, funds: state.funds, expenses: state.expenses
      });
    }
    window.TrackerUIUtils.renderHeader(state.config);
    Forms().populateAllDropdowns(state);
    renderAllViews();
  }

  function renderAllViews() {
    var analytics = window.TrackerAnalytics.computeAnalytics(state);
    var trends = window.TrackerAnalytics.computeTrends(state, analytics);
    var materials = window.TrackerAnalytics.computeMaterials(state, analytics);

    window.TrackerUIUtils.renderKpis(analytics, state.config, trends);
    Tabs().renderHealthTab(state, analytics);
    Tabs().renderEstimatesTab(state, analytics);
    Materials().render(state, analytics, materials);
    Tabs().renderExpenseLog(state);
    Tabs().renderFundsTab(state, analytics, trends);
    Tabs().renderAnalyticsTab(state, analytics, trends);
    window.TrackerUIInsights.render(state, analytics, trends, materials);
    Manage().refresh(state);
    Forms().syncQtyGroup(state, "qe");
    Forms().updateBudgetPreview(state);
  }

  async function runMutation(btn, loadingText, apiCallFn, onSuccess) {
    var orig = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = loadingText; }
    try {
      var data = await apiCallFn();
      applyBackendState(data, true);
      $("syncStatus").textContent = "Synced " + new Date().toLocaleTimeString();
      if (onSuccess) onSuccess(state);
    } catch (err) {
      console.error(err);
      window.TrackerUIUtils.showToast("Error: " + err.message, 4500);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  }
})();