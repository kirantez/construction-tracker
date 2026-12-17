/**
 * Shared UI Utilities, Theme Toggle, Cache Helpers, Header & KPI Renderers
 */
window.TrackerUIUtils = (function () {
  var toastTimer = null;

  function formatCurrency(val, config) {
    var num = Number(val) || 0;
    var cfg = config || window.APP_CONFIG.DEFAULT_PROJECT_CONFIG;
    try {
      return new Intl.NumberFormat(cfg.currencyLocale || "en-IN", {
        style: "currency",
        currency: cfg.currencyCode || "INR",
        maximumFractionDigits: 0
      }).format(num);
    } catch (e) {
      return num.toLocaleString();
    }
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderTierBadge(tierScope) {
    if (tierScope === "Secondary") return '<span class="badge badge-secondary">Secondary</span>';
    if (tierScope === "Mixed") return '<span class="badge badge-mixed">Mixed</span>';
    return '<span class="badge badge-primary">Primary</span>';
  }

  function showToast(msg, duration) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("show"); }, duration || 3000);
  }

  function loadCachedState() {
    try {
      var raw = localStorage.getItem(window.APP_CONFIG.STORAGE_KEYS.STATE_CACHE);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function saveCachedState(data) {
    try {
      localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.STATE_CACHE, JSON.stringify(data));
    } catch (e) { /* ignore quota errors */ }
  }

  /* ---------- Theme ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var btn = document.getElementById("themeToggleBtn");
    if (btn) btn.innerHTML = theme === "dark" ? "&#9790;" : "&#9788;";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0b1220" : "#0f172a");
  }

  function initTheme(onChange) {
    applyTheme(document.documentElement.getAttribute("data-theme") || "light");
    var btn = document.getElementById("themeToggleBtn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try { localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.THEME, next); } catch (e) {}
      applyTheme(next);
      if (onChange) onChange(next);
    });
  }

  function renderHeader(config) {
    var cfg = config || window.APP_CONFIG.DEFAULT_PROJECT_CONFIG;
    document.title = cfg.projectTitle;
    document.getElementById("projectTitle").textContent = cfg.projectTitle;
    var subParts = [cfg.projectSubtitle, cfg.areaBreakdown].filter(Boolean);
    document.getElementById("projectSubtitle").textContent = subParts.join(" | ");
  }

  /* ---------- KPIs (status as of today) ---------- */
  function renderKpis(analytics, config, trends) {
    var C = window.TrackerCharts;
    var fmt = function (v) { return formatCurrency(v, config); };
    var $ = function (id) { return document.getElementById(id); };
    var a = analytics;

    // 1. Spent to Date
    $("kpiSpentValue").textContent = fmt(a.totalSpent);
    $("kpiSpentSub").textContent = a.totalFunds > 0
      ? a.fundsUsedPct.toFixed(1) + "% of total funds (" + fmt(a.totalFunds) + ")"
      : "Set Sanctioned_Limit in Fund_Sources";
    var series = (trends && trends.runwaySeries || []).map(function (s) { return s.cumulative; });
    C.sparkline($("kpiSpentSpark"), series, "#d97706");

    // 2. Remaining Funds
    var remEl = $("kpiRemainValue");
    remEl.textContent = fmt(a.remainingFunds);
    if (a.totalFunds <= 0) {
      remEl.className = "kpi-value";
      $("kpiRemainSub").textContent = "No fund limits configured";
      C.miniBar($("kpiRemainBar"), 0, "#16a34a");
    } else {
      remEl.className = "kpi-value " + (a.remainingFunds < 0 ? "text-danger" : "text-success");
      $("kpiRemainSub").textContent = a.remainingForecastCost > 0
        ? "Covers " + Math.round(a.fundsCoverPct) + "% of remaining forecast (" + fmt(a.remainingForecastCost) + ")"
        : "Forecast fully funded";
      C.miniBar($("kpiRemainBar"), 100 - a.fundsUsedPct, a.remainingFunds < 0 ? "#dc2626" : "#16a34a");
    }

    // 3. Primary Reserve
    var priEl = $("kpiPrimaryValue");
    priEl.textContent = fmt(a.primaryVariance);
    priEl.className = "kpi-value" + (a.primaryVariance < 0 ? " text-danger" : "");
    var priPct = a.primaryEst > 0 ? (a.primarySpent / a.primaryEst) * 100 : 0;
    $("kpiPrimarySub").textContent = a.primaryEst > 0
      ? priPct.toFixed(1) + "% of mandatory scope used (" + fmt(a.primarySpent) + " / " + fmt(a.primaryEst) + ")"
      : "No Primary estimates entered";
    C.miniBar($("kpiPrimaryBar"), priPct, priPct > 100 ? "#dc2626" : "#6366f1");

    // 4. Projected Final Cost
    $("kpiForecastValue").textContent = fmt(a.forecastTotal);
    var gap = a.fundsVsForecast;
    if (a.totalFunds > 0) {
      $("kpiForecastSub").innerHTML = gap >= 0
        ? '<span class="text-success fw-600">Surplus vs funds: ' + fmt(gap) + "</span>"
        : '<span class="text-danger fw-600">Shortfall vs funds: ' + fmt(Math.abs(gap)) + "</span>";
    } else {
      $("kpiForecastSub").textContent = "Set fund limits to compare";
    }
    var diffEst = a.forecastTotal - a.totalEst;
    $("kpiForecastSub2").textContent = a.totalEst > 0
      ? "vs estimate: " + (diffEst > 0 ? "+" : "") + fmt(diffEst)
      : "";

    // 5. Cost per Area Unit
    var unit = config.areaUnit || "SFT";
    if (a.area > 0) {
      $("kpiAreaValue").textContent = fmt(a.actualPerArea) + " / " + unit;
      $("kpiAreaSub").textContent = "Estimated rate: " + fmt(a.estPerArea) + " / " + unit;
      $("kpiAreaSub2").textContent = "Forecast rate: " + fmt(a.forecastPerArea) + " / " + unit;
    } else {
      $("kpiAreaValue").textContent = "-";
      $("kpiAreaSub").textContent = "Set Total_Area in Project_Config";
      $("kpiAreaSub2").textContent = "";
    }

    // 6. Completion Confidence rings
    var conf = a.confidence;
    $("kpiConfidenceRings").innerHTML = conf
      ? C.ringGauge(conf.primary.score, conf.primary.color, "Primary · " + conf.primary.rating) +
        C.ringGauge(conf.full.score, conf.full.color, "Full · " + conf.full.rating)
      : "";

    // Tier protection banner
    var banner = $("tierAlertBanner");
    var t = a.tierAlert;
    if (t && t.type === "TIER_BREACH") {
      banner.style.display = "block";
      banner.textContent = "TIER PROTECTION ALERT: Secondary spend is over budget by " + fmt(t.secondaryOverage) +
        ", threatening " + fmt(t.neededForPrimary) + " needed for remaining Primary items.";
    } else if (t && t.type === "PRIMARY_OVERRUN") {
      banner.style.display = "block";
      banner.textContent = "PRIMARY OVERRUN: Mandatory items exceed their estimates by " + fmt(t.overage) + ".";
    } else {
      banner.style.display = "none";
    }
  }

  return {
    formatCurrency: formatCurrency,
    escapeHtml: escapeHtml,
    renderTierBadge: renderTierBadge,
    showToast: showToast,
    loadCachedState: loadCachedState,
    saveCachedState: saveCachedState,
    initTheme: initTheme,
    renderHeader: renderHeader,
    renderKpis: renderKpis
  };
})();