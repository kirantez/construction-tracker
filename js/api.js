/**
 * API Communication Layer
 * Supports fast cached GETs on startup and ?force=1 cache-bypass on manual refresh.
 */
window.TrackerAPI = (function () {
  function isApiConfigured() {
    var url = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    return Boolean(url && url.indexOf("PASTE_YOUR_APPS_SCRIPT") === -1 && url.indexOf("http") === 0);
  }

  async function fetchLedgerState(forceRefresh) {
    if (!isApiConfigured()) {
      throw new Error("API_URL is not configured in js/config.js.");
    }

    var query = "?t=" + Date.now() + (forceRefresh ? "&force=1" : "");
    var response = await fetch(window.APP_CONFIG.API_URL + query, {
      method: "GET",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("HTTP " + response.status + " while syncing data.");
    }

    var data = await response.json();
    if (data.status === "error") {
      throw new Error(data.message || "Backend returned an error.");
    }
    return data;
  }

  async function postMutation(payload) {
    if (!isApiConfigured()) {
      throw new Error("API_URL is not configured in js/config.js.");
    }

    // Omit custom Content-Type header so browser uses text/plain and avoids
    // CORS preflight (OPTIONS), which Google Apps Script does not support.
    var response = await fetch(window.APP_CONFIG.API_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error("HTTP " + response.status + " while saving transaction.");
    }

    var data = await response.json();
    if (data.status === "error") {
      throw new Error(data.message || "Operation failed on server.");
    }
    return data;
  }

  function addExpense(expense) {
    return postMutation(Object.assign({ action: "add" }, expense));
  }

  function updateExpense(expense) {
    return postMutation(Object.assign({ action: "update" }, expense));
  }

  function voidExpense(txnId) {
    return postMutation({ action: "void", txnId: txnId });
  }

  function restoreExpense(txnId) {
    return postMutation({ action: "restore", txnId: txnId });
  }

  return {
    isApiConfigured: isApiConfigured,
    fetchLedgerState: fetchLedgerState,
    addExpense: addExpense,
    updateExpense: updateExpense,
    voidExpense: voidExpense,
    restoreExpense: restoreExpense
  };
})();