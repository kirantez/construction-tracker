/**
 * Application Orchestrator & Entry Point
 * Handles instant localStorage paint, background/forced sync, and event wiring.
 */
(function () {
  var state = {
    config: Object.assign({}, window.APP_CONFIG.DEFAULT_PROJECT_CONFIG),
    estimates: [],
    funds: [],
    expenses: []
  };

  document.addEventListener("DOMContentLoaded", function () {
    window.TrackerUIForms.setDefaultQuickEntryDate();
    window.TrackerCharts.initTooltips();
    bindEvents();

    // Instant Paint (Stale-While-Revalidate): show cached data immediately
    var cached = window.TrackerUIUtils.loadCachedState();
    if (cached) {
      applyBackendState(cached, false);
      document.getElementById("syncStatus").textContent = "Cached · Refreshing...";
    }

    // Background sync (uses Apps Script CacheService unless Refresh Data is clicked)
    syncData(false);
  });

  function bindEvents() {
    document.getElementById("refreshBtn").addEventListener("click", function () {
      syncData(true); // force=1 bypasses Apps Script cache to pull manual Sheet edits
    });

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

    // Quick Add form
    document.getElementById("qeCategory").addEventListener("change", function () {
      window.TrackerUIForms.populateSubcategorySelect(state, "qeCategory", "qeSubcategory");
      window.TrackerUIForms.updateBudgetPreview(state);
    });
    document.getElementById("qeSubcategory").addEventListener("change", function () {
      window.TrackerUIForms.updateBudgetPreview(state);
    });
    document.getElementById("qeAmount").addEventListener("input", function () {
      window.TrackerUIForms.updateBudgetPreview(state);
    });
    document.getElementById("qeLoggedBy").addEventListener("change", function (e) {
      if (e.target.value) {
        localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.PREFERRED_USER, e.target.value);
      }
    });
    document.getElementById("quickExpenseForm").addEventListener("submit", function (e) {
      window.TrackerUIForms.handleQuickAddSubmit(e, state, runMutation);
    });

    // Tab 2 (Detailed Estimates) filters
    document.getElementById("estTierFilter").addEventListener("change", function () {
      window.TrackerUITabs.renderEstimatesTab(state);
    });
    document.getElementById("estCatFilter").addEventListener("change", function () {
      window.TrackerUITabs.renderEstimatesTab(state);
    });
    document.getElementById("estSearch").addEventListener("input", function () {
      window.TrackerUITabs.renderEstimatesTab(state);
    });

    // Tab 3 (Expense Log) filters
    document.getElementById("expSearch").addEventListener("input", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expCatFilter").addEventListener("change", function () {
      window.TrackerUIForms.populateExpenseSubFilter(state);
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expSubFilter").addEventListener("change", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expFundFilter").addEventListener("change", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expUserFilter").addEventListener("change", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expFromDate").addEventListener("change", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expToDate").addEventListener("change", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expShowVoidToggle").addEventListener("change", function () {
      window.TrackerUITabs.renderExpenseLog(state);
    });
    document.getElementById("expResetFiltersBtn").addEventListener("click", function () {
      window.TrackerUITabs.resetExpenseFilters(state);
    });

    // Delegated Edit / Void / Restore actions on Expense Log table
    document.getElementById("expenseTableBody").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-action]");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      var txnId = btn.getAttribute("data-txn-id");

      if (action === "edit") window.TrackerUIForms.openEditModal(txnId, state);
      else if (action === "void") window.TrackerUIForms.handleVoidExpense(txnId, runMutation);
      else if (action === "restore") window.TrackerUIForms.handleRestoreExpense(txnId, runMutation);
    });

    // Edit Modal
    document.getElementById("editCategory").addEventListener("change", function () {
      window.TrackerUIForms.populateSubcategorySelect(state, "editCategory", "editSubcategory");
    });
    document.getElementById("editExpenseForm").addEventListener("submit", function (e) {
      window.TrackerUIForms.handleEditSubmit(e, runMutation);
    });
    document.getElementById("editCloseBtn").addEventListener("click", window.TrackerUIForms.closeEditModal);
    document.getElementById("editCancelBtn").addEventListener("click", window.TrackerUIForms.closeEditModal);
    document.getElementById("editModal").addEventListener("click", function (e) {
      if (e.target.id === "editModal") window.TrackerUIForms.closeEditModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") window.TrackerUIForms.closeEditModal();
    });
  }

  async function syncData(forceRefresh) {
    var statusEl = document.getElementById("syncStatus");
    if (!window.TrackerAPI.isApiConfigured()) {
      statusEl.textContent = "API URL Required";
      window.TrackerUIUtils.showToast("Set API_URL in js/config.js with your Apps Script /exec URL.", 5000);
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

  function applyBackendState(data, persistToCache) {
    state.config = data.config || state.config;
    state.estimates = Array.isArray(data.estimates) ? data.estimates : [];
    state.funds = Array.isArray(data.funds) ? data.funds : [];
    state.expenses = Array.isArray(data.expenses) ? data.expenses : [];

    if (persistToCache !== false) {
      window.TrackerUIUtils.saveCachedState({
        config: state.config,
        estimates: state.estimates,
        funds: state.funds,
        expenses: state.expenses
      });
    }

    window.TrackerUIUtils.renderHeader(state.config);
    window.TrackerUIForms.populateAllDropdowns(state);
    renderAllViews();
  }

  function renderAllViews() {
    var analytics = window.TrackerAnalytics.computeAnalytics(state);
    window.TrackerUIUtils.renderKpisAndAlerts(analytics, state.config);
    window.TrackerUITabs.renderHealthTab(state, analytics);
    window.TrackerUITabs.renderEstimatesTab(state, analytics);
    window.TrackerUITabs.renderExpenseLog(state);
    window.TrackerUITabs.renderFundsTab(state);
    window.TrackerUITabs.renderAnalyticsTab(state, analytics);
    window.TrackerUIForms.updateBudgetPreview(state);
  }

  async function runMutation(btn, loadingText, apiCallFn, onSuccess) {
    var origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = loadingText;
    }

    try {
      var data = await apiCallFn();
      applyBackendState(data, true);
      document.getElementById("syncStatus").textContent = "Synced " + new Date().toLocaleTimeString();
      if (onSuccess) onSuccess(state);
    } catch (err) {
      console.error(err);
      window.TrackerUIUtils.showToast("Error: " + err.message, 4500);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }
})();