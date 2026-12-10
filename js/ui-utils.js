/**
 * Shared UI Utilities, Cache Helpers, Header & KPI Renderers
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
    return String(str || "")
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
    toastTimer = setTimeout(function () {
      toast.classList.remove("show");
    }, duration || 3000);
  }

  function loadCachedState() {
    try {
      var raw = localStorage.getItem(window.APP_CONFIG.STORAGE_KEYS.STATE_CACHE);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveCachedState(data) {
    try {
      localStorage.setItem(window.APP_CONFIG.STORAGE_KEYS.STATE_CACHE, JSON.stringify(data));
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function renderHeader(config) {
    var cfg = config || window.APP_CONFIG.DEFAULT_PROJECT_CONFIG;
    document.title = cfg.projectTitle;
    document.getElementById("projectTitle").textContent = cfg.projectTitle;

    var subParts = [cfg.projectSubtitle, cfg.areaBreakdown].filter(Boolean);
    document.getElementById("projectSubtitle").textContent = subParts.join(" | ");
  }

  function renderKpisAndAlerts(analytics, config) {
    var fmt = function (v) { return formatCurrency(v, config); };

    // KPI 1: Estimated Budget (Reference)
    document.getElementById("totalEstKpi").textContent = fmt(analytics.totalEst);
    var area = Number(config.totalArea) || 0;
    var unit = config.areaUnit || "SFT";
    document.getElementById("perUnitKpi").textContent = area > 0
      ? fmt(analytics.totalEst / area) + " / " + unit + " (" + area.toLocaleString() + " " + unit + ")"
      : "Set Total_Area in Project_Config for per-unit rate";

    // KPI 2: Total Spent + % of Total Funds + Est. Variance Line
    document.getElementById("totalSpentKpi").textContent = fmt(analytics.totalSpent);

    var fundsPctEl = document.getElementById("spentFundsPctKpi");
    if (analytics.totalFunds > 0) {
      fundsPctEl.textContent =
        analytics.fundsUsedPct.toFixed(1) + "% of Total Funds (" + fmt(analytics.totalFunds) + ")";
    } else {
      fundsPctEl.textContent = "Set Fund_Sources limits in Google Sheets";
    }

    var varEl = document.getElementById("spentVarianceKpi");
    if (analytics.totalEst > 0) {
      var estUsedPct = ((analytics.totalSpent / analytics.totalEst) * 100).toFixed(1);
      if (analytics.totalVariance < 0) {
        varEl.innerHTML =
          '<span class="text-danger fw-600">Over Est. by ' + fmt(Math.abs(analytics.totalVariance)) +
          " (" + estUsedPct + "%)</span>";
      } else {
        varEl.innerHTML =
          '<span class="text-success fw-600">Est. Variance: ' + fmt(analytics.totalVariance) +
          " (" + estUsedPct + "%)</span>";
      }
    } else {
      varEl.textContent = "Baseline estimates not yet entered";
    }

    // KPI 3: Remaining Funds
    var remFundsEl = document.getElementById("remainingFundsKpi");
    var remFundsSub = document.getElementById("remainingFundsSubKpi");
    remFundsEl.textContent = fmt(analytics.remainingFunds);

    if (analytics.totalFunds <= 0) {
      remFundsEl.className = "kpi-value";
      remFundsSub.textContent = "Configure Sanctioned_Limit in Fund_Sources";
    } else {
      remFundsEl.className = analytics.remainingFunds < 0 ? "kpi-value text-danger" : "kpi-value text-success";
      var remNeeded = Math.max(0, analytics.totalEst - analytics.totalSpent);
      var diffVsNeeded = analytics.remainingFunds - remNeeded;
      if (analytics.totalEst > 0) {
        remFundsSub.textContent = diffVsNeeded >= 0
          ? "Surplus vs. est. remaining: +" + fmt(diffVsNeeded)
          : "Funding gap vs. est. remaining: " + fmt(Math.abs(diffVsNeeded));
      } else {
        remFundsSub.textContent = "Out of " + fmt(analytics.totalFunds) + " total funds";
      }
    }

    // KPI 4: Primary Mandatory Reserve
    var primEl = document.getElementById("primaryRemainKpi");
    primEl.textContent = fmt(analytics.primaryVariance);
    primEl.className = analytics.primaryVariance < 0 ? "kpi-value text-danger" : "kpi-value";
    document.getElementById("primarySubtext").textContent =
      "Primary Spent: " + fmt(analytics.primarySpent) + " / " + fmt(analytics.primaryEst);

    // KPI 5: Dual Completion Confidence Score (Primary & Full)
    var conf = analytics.confidence;
    var confEl = document.getElementById("confidenceKpi");
    var confSubEl = document.getElementById("confidenceSubKpi");
    if (conf) {
      confEl.innerHTML =
        '<span style="font-size:1.15rem;">P: ' + conf.primary.score + '%</span>' +
        ' <span class="text-muted" style="font-weight:400;">|</span> ' +
        '<span style="font-size:1.15rem;">F: ' + conf.full.score + "%</span>";
      confSubEl.innerHTML =
        'Primary: <span class="badge ' + conf.primary.badgeClass + '">' + conf.primary.rating + "</span> " +
        'Full: <span class="badge ' + conf.full.badgeClass + '">' + conf.full.rating + "</span>";
    } else {
      confEl.textContent = "-";
      confSubEl.textContent = "-";
    }

    // Tier Protection Banner
    var banner = document.getElementById("tierAlertBanner");
    if (analytics.tierAlert && analytics.tierAlert.type === "TIER_BREACH") {
      banner.style.display = "block";
      banner.textContent =
        "TIER PROTECTION ALERT: Secondary enhancements are over budget by " +
        fmt(analytics.tierAlert.secondaryOverage) +
        ", threatening " + fmt(analytics.tierAlert.neededForPrimary) +
        " required for remaining Primary mandatory milestones.";
    } else if (analytics.tierAlert && analytics.tierAlert.type === "PRIMARY_OVERRUN") {
      banner.style.display = "block";
      banner.textContent =
        "PRIMARY BUDGET OVERRUN: Mandatory items have exceeded baseline estimates by " +
        fmt(analytics.tierAlert.overage) + ".";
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
    renderHeader: renderHeader,
    renderKpisAndAlerts: renderKpisAndAlerts
  };
})();