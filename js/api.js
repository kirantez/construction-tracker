/**
 * API Communication Layer
 */
window.TrackerAPI = (function () {
  function isApiConfigured() {
    var url = window.APP_CONFIG && window.APP_CONFIG.API_URL;
    return Boolean(url && url.indexOf("PASTE_YOUR_APPS_SCRIPT") === -1 && url.indexOf("http") === 0);
  }

  /* ---------- Admin PIN (session only) ---------- */
  function getPin() {
    try { return sessionStorage.getItem(window.APP_CONFIG.STORAGE_KEYS.ADMIN_PIN) || ""; }
    catch (e) { return ""; }
  }
  function setPin(pin) {
    try { sessionStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.ADMIN_PIN, pin); } catch (e) {}
  }
  function clearPin() {
    try { sessionStorage.removeItem(window.APP_CONFIG.STORAGE_KEYS.ADMIN_PIN); } catch (e) {}
  }

  async function fetchLedgerState(forceRefresh) {
    if (!isApiConfigured()) throw new Error("API_URL is not configured in js/config.js.");

    var query = "?t=" + Date.now() + (forceRefresh ? "&force=1" : "");
    var response = await fetch(window.APP_CONFIG.API_URL + query, { method: "GET", cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status + " while syncing data.");

    var data = await response.json();
    if (data.status === "error") throw new Error(data.message || "Backend returned an error.");
    return data;
  }

  async function postMutation(payload) {
    if (!isApiConfigured()) throw new Error("API_URL is not configured in js/config.js.");

    // No custom Content-Type, so the browser sends text/plain and skips the CORS preflight
    var response = await fetch(window.APP_CONFIG.API_URL, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error("HTTP " + response.status + " while saving.");

    var data = await response.json();
    if (data.status === "error") throw new Error(data.message || "Operation failed on server.");
    return data;
  }

  function addExpense(expense) { return postMutation(Object.assign({ action: "add" }, expense)); }
  function updateExpense(expense) { return postMutation(Object.assign({ action: "update" }, expense)); }
  function voidExpense(txnId) { return postMutation({ action: "void", txnId: txnId }); }
  function restoreExpense(txnId) { return postMutation({ action: "restore", txnId: txnId }); }

  function verifyPin(pin) { return postMutation({ action: "verifyPin", pin: pin }); }

  function addItem(item) {
    return postMutation(Object.assign({ action: "addItem", pin: getPin() }, item));
  }

  return {
    isApiConfigured: isApiConfigured,
    getPin: getPin,
    setPin: setPin,
    clearPin: clearPin,
    fetchLedgerState: fetchLedgerState,
    addExpense: addExpense,
    updateExpense: updateExpense,
    voidExpense: voidExpense,
    restoreExpense: restoreExpense,
    verifyPin: verifyPin,
    addItem: addItem
  };
})();