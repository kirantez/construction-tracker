/**
 * Mobile companion: Quick Add and active transaction edits only.
 * Uses the desktop page's forms and existing TrackerAPI / TrackerUIForms.
 */
(function () {
  "use strict";

  function start() {
    var $ = function (id) { return document.getElementById(id); };
    var api = window.TrackerAPI;
    var forms = window.TrackerUIForms;
    var utils = window.TrackerUIUtils;
    var config = window.APP_CONFIG;
    var panel = $("quickAddPanel");
    var modal = $("editModal");
    var desktop = new URL(window.location.href);
    desktop.searchParams.set("view", "desktop");
    if (!api || !forms || !utils || !config || !panel || !modal) {
      window.location.replace(desktop.href);
      return;
    }

    var stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "mobile.css";
    document.head.appendChild(stylesheet);
    var manifest = document.createElement("link");
    manifest.rel = "manifest";
    manifest.href = "mobile.webmanifest";
    document.head.appendChild(manifest);
    var appleIcon = document.createElement("link");
    appleIcon.rel = "apple-touch-icon";
    appleIcon.href = "mobile-192.png";
    document.head.appendChild(appleIcon);

    var state = { config: Object.assign({}, config.DEFAULT_PROJECT_CONFIG),
      estimates: [], funds: [], expenses: [] };
    window.__trackerState = state;
    var ready = false, busy = false, syncing = false, pageSize = 25;
    var quickBtn = $("qeSubmitBtn"), editBtn = $("editSaveBtn");

    var shell = document.createElement("div");
    shell.id = "trackerMobile";
    shell.innerHTML = [
      '<header class="tm-header"><strong id="tmTitle">Construction Tracker</strong>',
      '<a id="tmDesktop">Desktop View</a></header>',
      '<div class="tm-sync"><span id="tmStatus" role="status">Connecting…</span>',
      '<button type="button" id="tmRefresh" class="btn btn-outline">Refresh</button></div>',
      '<div id="tmQuick"></div>',
      '<section id="tmLog" hidden><h2>Transactions</h2>',
      '<label for="tmSearch">Search transactions</label>',
      '<input id="tmSearch" class="form-control" type="search" placeholder="Description, category, or item">',
      '<div id="tmRows" class="tm-rows"></div>',
      '<button type="button" id="tmMore" class="btn btn-outline btn-full" hidden>Load 25 more</button></section>',
      '<nav class="tm-nav" aria-label="Mobile views">',
      '<button type="button" id="tmAddTab" class="btn btn-primary" aria-pressed="true">Quick Add</button>',
      '<button type="button" id="tmLogTab" class="btn btn-outline" aria-pressed="false">Transactions</button></nav>'
    ].join("");
    document.body.appendChild(shell);
    $("tmQuick").appendChild(panel);
    $("tmDesktop").href = desktop.href;
    document.body.classList.add("tracker-mobile");
    var descLabel = panel.querySelector('label[for="qeDesc"]');
    if (descLabel) descLabel.textContent = "Description";

    function today() {
      var d = new Date();
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
        "-" + String(d.getDate()).padStart(2, "0");
    }

    function updateButtons() {
      $("tmRefresh").disabled = busy || syncing;
      quickBtn.disabled = busy || syncing || !ready;
      editBtn.disabled = busy || syncing || !ready;
    }

    function showLog(on) {
      $("tmQuick").hidden = on;
      $("tmLog").hidden = !on;
      [["tmAddTab", !on], ["tmLogTab", on]].forEach(function (pair) {
        var button = $(pair[0]);
        button.classList.toggle("btn-primary", pair[1]);
        button.classList.toggle("btn-outline", !pair[1]);
        button.setAttribute("aria-pressed", String(pair[1]));
      });
    }

    function renderRows() {
      var search = $("tmSearch").value.trim().toLowerCase();
      var rows = state.expenses.filter(function (x) {
        return x.status !== "VOID" &&
          [x.description, x.category, x.subcategory, x.date, x.fundSource].join(" ").toLowerCase().includes(search);
      }).sort(function (a, b) { return String(b.date || "").localeCompare(String(a.date || "")); });
      var list = $("tmRows");
      list.replaceChildren();
      rows.slice(0, pageSize).forEach(function (x) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "tm-txn";
        var title = document.createElement("strong");
        title.textContent = x.description || x.subcategory || "Transaction";
        var amount = document.createElement("strong");
        amount.textContent = utils.formatCurrency(x.amount, state.config);
        var detail = document.createElement("span");
        detail.textContent = [x.date, x.category, x.subcategory, x.fundSource].filter(Boolean).join(" · ");
        button.append(title, amount, detail);
        button.addEventListener("click", function () {
          if (busy || syncing || !ready) return;
          forms.openEditModal(x.txnId, state);
          $("editCloseBtn").focus();
        });
        list.appendChild(button);
      });
      if (!rows.length) list.textContent = ready ? "No matching transactions." : "Connect to load transactions.";
      $("tmMore").hidden = rows.length <= pageSize;
    }

    var fundKey = "construction_tracker_mobile_last_fund";
    function readPref(key) {
      try { return localStorage.getItem(key) || ""; } catch (err) { return ""; }
    }
    function savePref(key, value) {
      try { localStorage.setItem(key, value); } catch (err) {}
    }
    function selectIfPresent(el, value) {
      if (Array.from(el.options).some(function (o) { return o.value === value; })) el.value = value;
    }

    function apply(data) {
      if (!data || !Array.isArray(data.expenses) || !Array.isArray(data.estimates) || !Array.isArray(data.funds)) {
        throw new Error("The API did not return the ledger.");
      }
      var oldCat = $("qeCategory").value, oldSub = $("qeSubcategory").value;
      state.config = Object.assign({}, config.DEFAULT_PROJECT_CONFIG, data.config || {});
      state.estimates = data.estimates;
      state.funds = data.funds;
      state.expenses = data.expenses;
      $("tmTitle").textContent = state.config.projectTitle || "Construction Tracker";
      forms.populateAllDropdowns(state);
      selectIfPresent($("qeFund"), readPref(fundKey));
      if ($("qeCategory").value === oldCat) selectIfPresent($("qeSubcategory"), oldSub);
      if ($("qeCategory").value !== oldCat || $("qeSubcategory").value !== oldSub) $("qeQuantity").value = "";
      forms.syncQtyGroup(state, "qe");
      forms.updateBudgetPreview(state);
      ready = true;
      renderRows();
    }

    async function refresh(force) {
      if (syncing || busy) return;
      syncing = true;
      updateButtons();
      $("tmStatus").textContent = "Syncing…";
      try {
        apply(await api.fetchLedgerState(force));
        $("tmStatus").textContent = "Synced";
      } catch (err) {
        $("tmStatus").textContent = "Sync failed. Tap Refresh.";
        utils.showToast(err.message, 4500);
      } finally {
        syncing = false;
        updateButtons();
      }
    }

    async function mutate(btn, loadingText, call, after) {
      if (busy || syncing || !ready) return;
      busy = true;
      var old = btn.textContent;
      btn.textContent = loadingText;
      updateButtons();
      try {
        apply(await call());
        if (after) after(state);
        if (btn === quickBtn) $("qeDate").value = today();
        $("tmStatus").textContent = "Saved";
      } catch (err) {
        $("tmStatus").textContent = "Save not confirmed";
        utils.showToast("Check Transactions before retrying. " + err.message, 5500);
      } finally {
        btn.textContent = old;
        busy = false;
        updateButtons();
      }
    }

    $("qeDate").value = today();
    $("tmRefresh").addEventListener("click", function () { refresh(true); });
    $("tmAddTab").addEventListener("click", function () { showLog(false); });
    $("tmLogTab").addEventListener("click", function () { showLog(true); });
    $("tmSearch").addEventListener("input", function () { pageSize = 25; renderRows(); });
    $("tmMore").addEventListener("click", function () { pageSize += 25; renderRows(); });
    $("qeCategory").addEventListener("change", function () {
      $("qeQuantity").value = "";
      forms.populateSubcategorySelect(state, "qeCategory", "qeSubcategory");
      forms.syncQtyGroup(state, "qe");
      forms.updateBudgetPreview(state);
    });
    $("qeSubcategory").addEventListener("change", function () {
      $("qeQuantity").value = "";
      forms.syncQtyGroup(state, "qe");
      forms.updateBudgetPreview(state);
    });
    $("qeAmount").addEventListener("input", function () { forms.updateBudgetPreview(state); });
    $("qeQuantity").addEventListener("input", function () { forms.updateRateLine(state); });
    $("qeFund").addEventListener("change", function () { savePref(fundKey, $("qeFund").value); });
    $("qeLoggedBy").addEventListener("change", function () {
      savePref(config.STORAGE_KEYS.PREFERRED_USER, $("qeLoggedBy").value);
    });
    $("quickExpenseForm").addEventListener("submit", function (event) {
      forms.handleQuickAddSubmit(event, state, mutate);
    });
    $("editCategory").addEventListener("change", function () {
      $("editQuantity").value = "";
      forms.populateSubcategorySelect(state, "editCategory", "editSubcategory");
      forms.syncQtyGroup(state, "edit");
    });
    $("editSubcategory").addEventListener("change", function () {
      $("editQuantity").value = "";
      forms.syncQtyGroup(state, "edit");
    });
    $("editExpenseForm").addEventListener("submit", function (event) {
      forms.handleEditSubmit(event, mutate);
    });
    function closeEdit() { if (!busy) forms.closeEditModal(); }
    $("editCloseBtn").addEventListener("click", closeEdit);
    $("editCancelBtn").addEventListener("click", closeEdit);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeEdit();
    });
    renderRows();
    refresh(false);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
