/**
 * Form, Dropdown, Budget Preview & Edit Modal Controller
 */
window.TrackerUIForms = (function () {
  function setDefaultQuickEntryDate() {
    var dateInput = document.getElementById("qeDate");
    if (dateInput) dateInput.valueAsDate = new Date();
  }

  function populateAllDropdowns(state) {
    var U = window.TrackerUIUtils;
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
    populateSubcategorySelect(state, "qeCategory", "qeSubcategory");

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
    populateExpenseSubFilter(state);

    // Fund Source dropdowns
    ["qeFund", "editFund"].forEach(function (id) {
      var el = document.getElementById(id);
      var prev = el.value;
      el.innerHTML = "";
      (state.funds || []).forEach(function (f) {
        var opt = document.createElement("option");
        opt.value = f.fundName;
        opt.textContent = f.fundName + " (Limit: " + U.formatCurrency(f.sanctionedLimit, state.config) + ")";
        el.appendChild(opt);
      });
      if (prev && (state.funds || []).some(function (f) { return f.fundName === prev; })) {
        el.value = prev;
      }
    });

    var expFundFilter = document.getElementById("expFundFilter");
    var prevFundFilter = expFundFilter.value;
    expFundFilter.innerHTML = '<option value="">All Fund Sources</option>';
    (state.funds || []).forEach(function (f) {
      var opt = document.createElement("option");
      opt.value = f.fundName;
      opt.textContent = f.fundName;
      expFundFilter.appendChild(opt);
    });
    expFundFilter.value = prevFundFilter;

    // Logged By User dropdowns
    var users = (state.config && state.config.users) || [];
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

  function populateSubcategorySelect(state, catSelectId, subSelectId, ensureValue) {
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

  function populateExpenseSubFilter(state) {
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

  function updateBudgetPreview(state) {
    var U = window.TrackerUIUtils;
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

    var estItem = (state.estimates || []).find(function (item) {
      return item.category === catName && item.subcategory === subName;
    });

    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var catAfter = catObj.variance - amt;
    var html = "<div><strong>" + U.escapeHtml(catName) + "</strong> remaining: <strong>" + fmt(catObj.variance) + "</strong>";
    if (amt > 0) {
      html += " &rarr; After entry: <strong>" + fmt(catAfter) + "</strong>";
    }
    html += "</div>";

    if (estItem) {
      var itemSpent = analytics.subActuals.get(catName + "::" + subName) || 0;
      var itemRemain = (Number(estItem.estimated) || 0) - itemSpent;
      html += '<div class="sub-label" style="margin-top:2px;">Item (' + U.escapeHtml(estItem.tier) + ') remaining: <strong>' + fmt(itemRemain) + "</strong></div>";
    }

    previewEl.innerHTML = html;
    previewEl.style.display = "block";
  }

  async function handleQuickAddSubmit(e, state, runMutation) {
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
    }, function (updatedState) {
      document.getElementById("quickExpenseForm").reset();
      setDefaultQuickEntryDate();
      document.getElementById("qeLoggedBy").value = payload.loggedBy;
      populateSubcategorySelect(updatedState, "qeCategory", "qeSubcategory");
      updateBudgetPreview(updatedState);
      window.TrackerUIUtils.showToast("Transaction saved to Google Sheets.");
    });
  }

  function openEditModal(txnId, state) {
    var txn = (state.expenses || []).find(function (x) { return x.txnId === txnId; });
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

    populateSubcategorySelect(state, "editCategory", "editSubcategory", txn.subcategory);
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

  async function handleEditSubmit(e, runMutation) {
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
      window.TrackerUIUtils.showToast("Transaction updated.");
    });
  }

  async function handleVoidExpense(txnId, runMutation) {
    if (!confirm("Void this transaction? It will be marked VOID for audit history and excluded from totals.")) {
      return;
    }
    await runMutation(null, "", function () {
      return window.TrackerAPI.voidExpense(txnId);
    }, function () {
      window.TrackerUIUtils.showToast("Transaction marked as VOID.");
    });
  }

  async function handleRestoreExpense(txnId, runMutation) {
    await runMutation(null, "", function () {
      return window.TrackerAPI.restoreExpense(txnId);
    }, function () {
      window.TrackerUIUtils.showToast("Transaction restored to ACTIVE.");
    });
  }

  return {
    setDefaultQuickEntryDate: setDefaultQuickEntryDate,
    populateAllDropdowns: populateAllDropdowns,
    populateSubcategorySelect: populateSubcategorySelect,
    populateExpenseSubFilter: populateExpenseSubFilter,
    updateBudgetPreview: updateBudgetPreview,
    handleQuickAddSubmit: handleQuickAddSubmit,
    openEditModal: openEditModal,
    closeEditModal: closeEditModal,
    handleEditSubmit: handleEditSubmit,
    handleVoidExpense: handleVoidExpense,
    handleRestoreExpense: handleRestoreExpense
  };
})();