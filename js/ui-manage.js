/**
 * Manage Tab (admin PIN, add-only)
 * Adds new items (materials) to existing categories.
 */
window.TrackerUIManage = (function () {
  var currentState = null;
  var runMutationRef = null;

  var $ = function (id) { return document.getElementById(id); };

  function setUnlocked(on) {
    $("manageLocked").style.display = on ? "none" : "block";
    $("manageUnlocked").style.display = on ? "block" : "none";
  }

  function updateCalc() {
    var U = window.TrackerUIUtils;
    var el = $("miCalc");
    var qty = parseFloat($("miQty").value) || 0;
    var rate = parseFloat($("miRate").value) || 0;
    var manual = parseFloat($("miAmount").value) || 0;
    var unit = $("miUnit").value;
    var fmt = function (v) { return U.formatCurrency(v, currentState ? currentState.config : null); };

    if (qty > 0 && rate > 0) {
      el.innerHTML = "Estimate = " + qty.toLocaleString() + " " + U.escapeHtml(unit) + " &times; " +
        fmt(rate) + " = <strong>" + fmt(qty * rate) + "</strong> (overrides the manual estimate)";
      el.style.display = "block";
    } else if (manual > 0) {
      el.innerHTML = "Estimate = manual <strong>" + fmt(manual) + "</strong>";
      el.style.display = "block";
    } else {
      el.style.display = "none";
    }
  }

  function refresh(state) {
    currentState = state;
    var U = window.TrackerUIUtils;

    // Categories are fixed: taken from existing estimates
    var cats = [];
    (state.estimates || []).forEach(function (e) {
      if (cats.indexOf(e.category) === -1) cats.push(e.category);
    });
    var catSel = $("miCategory");
    var prevCat = catSel.value;
    catSel.innerHTML = cats.map(function (c) {
      return '<option value="' + U.escapeHtml(c) + '">' + U.escapeHtml(c) + "</option>";
    }).join("");
    if (cats.indexOf(prevCat) !== -1) catSel.value = prevCat;

    // Units come from Project_Config (maintained manually)
    var unitSel = $("miUnit");
    var prevUnit = unitSel.value;
    var units = (state.config && state.config.units) || [];
    unitSel.innerHTML = '<option value="">(none: labour / fee)</option>' + units.map(function (u) {
      return '<option value="' + U.escapeHtml(u) + '">' + U.escapeHtml(u) + "</option>";
    }).join("");
    if (units.indexOf(prevUnit) !== -1) unitSel.value = prevUnit;

    updateCalc();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    var payload = {
      category: $("miCategory").value,
      subcategory: $("miName").value.trim(),
      tier: $("miTier").value,
      unit: $("miUnit").value,
      estQuantity: $("miQty").value === "" ? "" : parseFloat($("miQty").value),
      estRate: $("miRate").value === "" ? "" : parseFloat($("miRate").value),
      estimatedAmount: $("miAmount").value === "" ? 0 : parseFloat($("miAmount").value),
      description: $("miDesc").value.trim()
    };

    await runMutationRef($("miSubmitBtn"), "Adding...", function () {
      return window.TrackerAPI.addItem(payload);
    }, function () {
      ["miName", "miQty", "miRate", "miAmount", "miDesc"].forEach(function (id) { $(id).value = ""; });
      updateCalc();
      window.TrackerUIUtils.showToast("Item added to " + payload.category + ".");
    });
  }

  async function handleUnlock() {
    var pin = $("adminPinInput").value.trim();
    if (!pin) return;
    var btn = $("adminPinBtn");
    btn.disabled = true;
    try {
      await window.TrackerAPI.verifyPin(pin);
      window.TrackerAPI.setPin(pin);
      $("adminPinInput").value = "";
      setUnlocked(true);
    } catch (err) {
      window.TrackerUIUtils.showToast(err.message, 3500);
    } finally {
      btn.disabled = false;
    }
  }

  function init(state, runMutation) {
    currentState = state;
    runMutationRef = runMutation;

    // Stay unlocked for this browser session if a PIN was already accepted
    setUnlocked(!!window.TrackerAPI.getPin());

    $("adminPinBtn").addEventListener("click", handleUnlock);
    $("adminPinInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); handleUnlock(); }
    });
    $("adminLockBtn").addEventListener("click", function () {
      window.TrackerAPI.clearPin();
      setUnlocked(false);
    });
    $("addItemForm").addEventListener("submit", handleSubmit);
    ["miQty", "miRate", "miAmount"].forEach(function (id) { $(id).addEventListener("input", updateCalc); });
    $("miUnit").addEventListener("change", updateCalc);
  }

  return { init: init, refresh: refresh };
})();