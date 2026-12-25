/**
 * Form, Grouped Dropdown, Budget Preview, Mobile Drawer & Edit Modal Controller
 */
window.TrackerUIForms = (function () {
  function setDefaultQuickEntryDate() {
    var dateInput = document.getElementById("qeDate");
    if (dateInput) dateInput.valueAsDate = new Date();
  }

  /* ---------- Mobile drawer ---------- */
  function openDrawer() {
    document.getElementById("quickAddPanel").classList.add("open");
    document.getElementById("drawerBackdrop").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    document.getElementById("quickAddPanel").classList.remove("open");
    document.getElementById("drawerBackdrop").classList.remove("open");
    document.body.style.overflow = "";
  }

  function initDrawer() {
    document.getElementById("fabAddBtn").addEventListener("click", openDrawer);
    document.getElementById("drawerCloseBtn").addEventListener("click", closeDrawer);
    document.getElementById("drawerBackdrop").addEventListener("click", closeDrawer);
  }

  /* ---------- Dropdowns ---------- */
  function fillSelect(el, items, getValue, getLabel) {
    var prev = el.value;
    el.innerHTML = "";
    items.forEach(function (it) {
      var opt = document.createElement("option");
      opt.value = getValue(it);
      opt.textContent = getLabel(it);
      el.appendChild(opt);
    });
    if (prev && items.some(function (it) { return getValue(it) === prev; })) el.value = prev;
  }

  function fillFilter(el, allLabel, values) {
    var prev = el.value;
    el.innerHTML = '<option value="">' + allLabel + "</option>";
    values.forEach(function (v) {
      var opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      el.appendChild(opt);
    });
    el.value = prev;
  }

  function populateAllDropdowns(state) {
    var U = window.TrackerUIUtils;
    var taxonomy = window.TrackerAnalytics.buildTaxonomy(state.estimates);

    ["qeCategory", "editCategory"].forEach(function (id) {
      fillSelect(document.getElementById(id), taxonomy,
        function (t) { return t.category; },
        function (t) { return t.category + " (" + t.tierScope + ")"; });
    });
    populateSubcategorySelect(state, "qeCategory", "qeSubcategory");

    var catNames = taxonomy.map(function (t) { return t.category; });
    fillFilter(document.getElementById("estCatFilter"), "All Categories", catNames);
    fillFilter(document.getElementById("expCatFilter"), "All Categories", catNames);
    populateExpenseSubFilter(state);

    var funds = state.funds || [];
    ["qeFund", "editFund"].forEach(function (id) {
      fillSelect(document.getElementById(id), funds,
        function (f) { return f.fundName; },
        function (f) { return f.fundName + " (Limit: " + U.formatCurrency(f.sanctionedLimit, state.config) + ")"; });
    });
    fillFilter(document.getElementById("expFundFilter"), "All Fund Sources",
      funds.map(function (f) { return f.fundName; }));

    var users = (state.config && state.config.users) || [];
    var preferred = localStorage.getItem(window.APP_CONFIG.STORAGE_KEYS.PREFERRED_USER);
    ["qeLoggedBy", "editLoggedBy"].forEach(function (id) {
      var el = document.getElementById(id);
      var prev = el.value;
      fillSelect(el, users, function (u) { return u; }, function (u) { return u; });
      if (id === "qeLoggedBy" && !prev && preferred && users.indexOf(preferred) !== -1) el.value = preferred;
    });
    fillFilter(document.getElementById("expUserFilter"), "All Users", users);
  }

  /**
   * Populates Subcategory / Item dropdown, grouping items into <optgroup>
   * by Material Family when "Family - Type" naming is used.
   */
  function populateSubcategorySelect(state, catSelectId, subSelectId, ensureValue) {
    var catName = document.getElementById(catSelectId).value;
    var subEl = document.getElementById(subSelectId);
    var prevVal = subEl.value;
    var taxonomy = window.TrackerAnalytics.buildTaxonomy(state.estimates);
    var catObj = taxonomy.find(function (t) { return t.category === catName; });
    var otherLabel = window.APP_CONFIG.OTHER_SUBCATEGORY;

    subEl.innerHTML = "";

    if (catObj && catObj.subcategories.length > 0) {
      var hasPrefixed = catObj.subcategories.some(function (s) {
        return s.name.indexOf(" - ") !== -1;
      });

      if (hasPrefixed) {
        var groups = new Map();
        catObj.subcategories.forEach(function (sub) {
          var fam = sub.name.indexOf(" - ") !== -1 ? sub.family : "General Items";
          if (!groups.has(fam)) groups.set(fam, []);
          groups.get(fam).push(sub);
        });

        Array.from(groups.keys()).sort(function (a, b) {
          if (a === "General Items") return 1;
          if (b === "General Items") return -1;
          return a.localeCompare(b);
        }).forEach(function (fam) {
          var og = document.createElement("optgroup");
          og.label = fam;
          groups.get(fam).slice().sort(function (a, b) {
            return a.name.localeCompare(b.name);
          }).forEach(function (sub) {
            var opt = document.createElement("option");
            opt.value = sub.name;
            opt.textContent = sub.name + " (" + sub.tier + ")";
            og.appendChild(opt);
          });
          subEl.appendChild(og);
        });
      } else {
        catObj.subcategories.forEach(function (sub) {
          var opt = document.createElement("option");
          opt.value = sub.name;
          opt.textContent = sub.name + " (" + sub.tier + ")";
          subEl.appendChild(opt);
        });
      }
    }

    var otherOpt = document.createElement("option");
    otherOpt.value = otherLabel;
    otherOpt.textContent = otherLabel;
    subEl.appendChild(otherOpt);

    if (ensureValue && !Array.from(subEl.options).some(function (o) { return o.value === ensureValue; })) {
      var custom = document.createElement("option");
      custom.value = ensureValue;
      custom.textContent = ensureValue;
      subEl.appendChild(custom);
    } else if (!ensureValue && prevVal && Array.from(subEl.options).some(function (o) { return o.value === prevVal; })) {
      subEl.value = prevVal;
    }

    if (subSelectId === "qeSubcategory" && window.__trackerState) {
      syncQtyGroup(window.__trackerState, "qe");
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
    var other = document.createElement("option");
    other.value = window.APP_CONFIG.OTHER_SUBCATEGORY;
    other.textContent = window.APP_CONFIG.OTHER_SUBCATEGORY;
    subEl.appendChild(other);
    subEl.value = prev;
  }

  /* ---------- Quantity, Unit & Rate Helpers ---------- */
  function findItem(state, cat, sub) {
    return (state.estimates || []).find(function (i) {
      return i.category === cat && i.subcategory === sub;
    });
  }

  function syncQtyGroup(state, prefix) {
    var cat = document.getElementById(prefix + "Category").value;
    var sub = document.getElementById(prefix + "Subcategory").value;
    var item = findItem(state, cat, sub);
    var group = document.getElementById(prefix + "QtyGroup");
    var qty = document.getElementById(prefix + "Quantity");
    var unit = document.getElementById(prefix + "Unit");
    var has = !!(item && item.unit);

    group.style.display = has ? "block" : "none";
    qty.required = has;
    if (has) {
      unit.value = item.unit;
    } else {
      qty.value = "";
      unit.value = "";
    }
    if (prefix === "qe") updateRateLine(state);
  }

  function updateRateLine(state) {
    var U = window.TrackerUIUtils;
    var line = document.getElementById("qeRateLine");
    var cat = document.getElementById("qeCategory").value;
    var sub = document.getElementById("qeSubcategory").value;
    var item = findItem(state, cat, sub);
    var amt = parseFloat(document.getElementById("qeAmount").value) || 0;
    var qty = parseFloat(document.getElementById("qeQuantity").value) || 0;
    if (!item || !item.unit) { line.innerHTML = ""; return; }

    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var html = "";
    if (item.usesQtyRate) {
      html += "Plan: " + item.estQuantity.toLocaleString() + " " + U.escapeHtml(item.unit) + " &times; " +
        fmt(item.estRate) + " = <strong>" + fmt(item.estimated) + "</strong>";
    } else if (item.estimated > 0) {
      html += "Plan: manual estimate <strong>" + fmt(item.estimated) + "</strong>";
    }
    if (amt > 0 && qty > 0) {
      var rate = amt / qty;
      html += (html ? "<br>" : "") + "This entry: <strong>" + fmt(rate) + " / " + U.escapeHtml(item.unit) + "</strong>";
      if (item.estRate > 0) {
        var diff = ((rate - item.estRate) / item.estRate) * 100;
        var sev = window.TrackerMaterialAlerts.severityOf(diff);
        html += ' <span class="badge sev-' + sev + '">' + (diff > 0 ? "+" : "") + diff.toFixed(1) + "% vs plan" +
          (sev === "watch" || sev === "warning" || sev === "critical" ? " · " + window.TrackerMaterialAlerts.labels[sev] : "") + "</span>";
      }
    }
    line.innerHTML = html;
    line.style.display = html ? "block" : "none";
  }

  /* ---------- Budget preview ---------- */
  function updateBudgetPreview(state) {
    var U = window.TrackerUIUtils;
    var catName = document.getElementById("qeCategory").value;
    var subName = document.getElementById("qeSubcategory").value;
    var amt = parseFloat(document.getElementById("qeAmount").value) || 0;
    var previewEl = document.getElementById("qeBudgetPreview");

    if (!catName) { previewEl.style.display = "none"; return; }

    var analytics = window.TrackerAnalytics.computeAnalytics(state);
    var catObj = analytics.categories.find(function (c) { return c.category === catName; });
    if (!catObj) { previewEl.style.display = "none"; return; }

    var estItem = findItem(state, catName, subName);

    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var html = "<div><strong>" + U.escapeHtml(catName) + "</strong> remaining: <strong>" + fmt(catObj.variance) + "</strong>";
    if (amt > 0) html += " &rarr; after: <strong>" + fmt(catObj.variance - amt) + "</strong>";
    html += "</div>";

    if (estItem) {
      var itemSpent = analytics.subActuals.get(catName + "::" + subName) || 0;
      var itemRemain = (Number(estItem.estimated) || 0) - itemSpent;
      html += '<div class="sub-label" style="margin-top:2px;">Item (' + U.escapeHtml(estItem.tier) +
        ") remaining: <strong>" + fmt(itemRemain) + "</strong></div>";
    }
    if (analytics.totalFunds > 0 && amt > 0) {
      html += '<div class="sub-label" style="margin-top:2px;">Funds left after: <strong>' +
        fmt(analytics.remainingFunds - amt) + "</strong></div>";
    }

    previewEl.innerHTML = html;
    previewEl.style.display = "block";
    updateRateLine(state);
  }

  /* ---------- Mutations ---------- */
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
      loggedBy: document.getElementById("qeLoggedBy").value,
      quantity: document.getElementById("qeQuantity").value === "" ? "" : parseFloat(document.getElementById("qeQuantity").value),
      unit: document.getElementById("qeUnit").value
    };

    await runMutation(btn, "Saving...", function () {
      return window.TrackerAPI.addExpense(payload);
    }, function (updatedState) {
      document.getElementById("qeDesc").value = "";
      document.getElementById("qeAmount").value = "";
      document.getElementById("qeQuantity").value = "";
      setDefaultQuickEntryDate();
      document.getElementById("qeLoggedBy").value = payload.loggedBy;
      updateBudgetPreview(updatedState);
      closeDrawer();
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
      var extra = document.createElement("option");
      extra.value = txn.category;
      extra.textContent = txn.category;
      catEl.appendChild(extra);
    }
    catEl.value = txn.category;

    populateSubcategorySelect(state, "editCategory", "editSubcategory", txn.subcategory);
    document.getElementById("editSubcategory").value = txn.subcategory;
    syncQtyGroup(state, "edit");
    if (txn.quantity) document.getElementById("editQuantity").value = txn.quantity;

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
      loggedBy: document.getElementById("editLoggedBy").value,
      quantity: document.getElementById("editQuantity").value === "" ? "" : parseFloat(document.getElementById("editQuantity").value),
      unit: document.getElementById("editUnit").value
    };

    await runMutation(btn, "Updating...", function () {
      return window.TrackerAPI.updateExpense(payload);
    }, function () {
      closeEditModal();
      window.TrackerUIUtils.showToast("Transaction updated.");
    });
  }

  async function handleVoidExpense(txnId, runMutation) {
    if (!confirm("Void this transaction? It stays in the sheet as VOID and is excluded from totals.")) return;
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
    initDrawer: initDrawer,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    populateAllDropdowns: populateAllDropdowns,
    populateSubcategorySelect: populateSubcategorySelect,
    populateExpenseSubFilter: populateExpenseSubFilter,
    syncQtyGroup: syncQtyGroup,
    updateRateLine: updateRateLine,
    updateBudgetPreview: updateBudgetPreview,
    handleQuickAddSubmit: handleQuickAddSubmit,
    openEditModal: openEditModal,
    closeEditModal: closeEditModal,
    handleEditSubmit: handleEditSubmit,
    handleVoidExpense: handleVoidExpense,
    handleRestoreExpense: handleRestoreExpense
  };
})();