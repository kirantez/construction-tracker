/**
 * Zero-Dependency SVG Visualization Engine
 * Renders Cumulative Spend Runway vs. Budget/Fund Targets, Tier Donut,
 * User/Fund Attribution, and Active Category Comparison charts.
 */
window.TrackerCharts = (function () {
  var tooltipBound = false;

  function initTooltips() {
    if (tooltipBound) return;
    tooltipBound = true;

    var tooltip = document.getElementById("chartTooltip");
    if (!tooltip) return;

    document.addEventListener("mousemove", function (e) {
      var target = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!target) {
        tooltip.classList.remove("visible");
        return;
      }

      tooltip.innerHTML = target.getAttribute("data-tip");
      tooltip.classList.add("visible");

      var pad = 14;
      var left = e.clientX + pad;
      var top = e.clientY + pad;
      var rect = tooltip.getBoundingClientRect();

      if (left + rect.width > window.innerWidth - 10) {
        left = e.clientX - rect.width - pad;
      }
      if (top + rect.height > window.innerHeight - 10) {
        top = e.clientY - rect.height - pad;
      }

      tooltip.style.left = Math.max(8, left) + "px";
      tooltip.style.top = Math.max(8, top) + "px";
    });

    document.addEventListener("mouseleave", function () {
      tooltip.classList.remove("visible");
    });
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatCompact(val, config) {
    var num = Number(val) || 0;
    try {
      return new Intl.NumberFormat((config && config.currencyLocale) || "en-IN", {
        notation: "compact",
        maximumFractionDigits: 1
      }).format(num);
    } catch (e) {
      if (Math.abs(num) >= 1e6) return (num / 1e6).toFixed(1) + "M";
      if (Math.abs(num) >= 1e3) return (num / 1e3).toFixed(1) + "K";
      return String(Math.round(num));
    }
  }

  /* 1. Cumulative Spend vs. Primary Target, Est. Budget & Total Funds Ceiling */
  function renderRunwayTrendChart(containerEl, series, analytics, formatCurrency, config) {
    if (!containerEl) return;
    if (!series || series.length === 0) {
      containerEl.innerHTML = '<div class="empty-chart">Log active transactions to plot your cumulative spend trajectory against budget and fund ceilings.</div>';
      return;
    }

    var W = 760;
    var H = 280;
    var pad = { top: 20, right: 24, bottom: 40, left: 68 };
    var plotW = W - pad.left - pad.right;
    var plotH = H - pad.top - pad.bottom;

    var maxCum = series[series.length - 1].cumulative || 0;
    var maxY = Math.max(
      maxCum,
      analytics.primaryEst || 0,
      analytics.totalEst || 0,
      analytics.totalFunds || 0,
      1
    );

    var yFor = function (val) {
      return pad.top + plotH - (val / maxY) * plotH;
    };

    var gridLines = "";
    for (var g = 0; g <= 4; g++) {
      var frac = g / 4;
      var y = pad.top + plotH - frac * plotH;
      gridLines +=
        '<line x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (W - pad.right) + '" y2="' + y.toFixed(1) + '" stroke="#e2e8f0" stroke-dasharray="3,3" />' +
        '<text x="' + (pad.left - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="#64748b">' +
        escapeHtml(formatCompact(maxY * frac, config)) + "</text>";
    }

    // Horizontal Target / Ceiling Lines
    var targets = [
      { val: analytics.primaryEst, color: "#4f46e5", dash: "5,4", label: "Primary" },
      { val: analytics.totalEst, color: "#94a3b8", dash: "4,4", label: "Estimate" },
      { val: analytics.totalFunds, color: "#16a34a", dash: "7,3", label: "Total Funds" }
    ];

    var targetLinesSvg = "";
    targets.forEach(function (t) {
      if (!t.val || t.val <= 0) return;
      var ty = yFor(t.val);
      var tip = escapeHtml("<strong>" + t.label + ":</strong> " + formatCurrency(t.val));
      targetLinesSvg +=
        '<line class="svg-interactive" x1="' + pad.left + '" y1="' + ty.toFixed(1) +
        '" x2="' + (W - pad.right) + '" y2="' + ty.toFixed(1) +
        '" stroke="' + t.color + '" stroke-width="1.6" stroke-dasharray="' + t.dash + '" data-tip="' + tip + '" />';
    });

    // Plot Cumulative Line + Area
    var pts = [];
    var dotsSvg = "";
    var xLabelsSvg = "";

    series.forEach(function (item, idx) {
      var cx = series.length === 1
        ? pad.left + plotW / 2
        : pad.left + (idx / (series.length - 1)) * plotW;
      var cy = yFor(item.cumulative);
      pts.push(cx.toFixed(1) + "," + cy.toFixed(1));

      var remFundsHtml = analytics.totalFunds > 0
        ? "<br>Funds Left After: " + formatCurrency(analytics.totalFunds - item.cumulative)
        : "";

      var tipHtml = escapeHtml(
        "<strong>" + item.date + "</strong><br>" +
        "Day Spend: " + formatCurrency(item.spend) + " (" + item.count + " txn" + (item.count === 1 ? "" : "s") + ")<br>" +
        "Cumulative: " + formatCurrency(item.cumulative) +
        remFundsHtml
      );

      dotsSvg +=
        '<circle class="svg-interactive" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) +
        '" r="4.5" fill="#2563eb" stroke="#ffffff" stroke-width="2" data-tip="' + tipHtml + '" />';

      var step = series.length > 8 ? Math.ceil(series.length / 7) : 1;
      if (idx % step === 0 || idx === series.length - 1) {
        xLabelsSvg +=
          '<text x="' + cx.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="10" fill="#475569">' +
          escapeHtml(item.label) + "</text>";
      }
    });

    var areaSvg = "";
    var lineSvg = "";
    if (series.length > 1) {
      var baseY = (pad.top + plotH).toFixed(1);
      var firstX = pad.left.toFixed(1);
      var lastX = (pad.left + plotW).toFixed(1);
      areaSvg =
        '<defs><linearGradient id="runwayGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#2563eb" stop-opacity="0.22" />' +
          '<stop offset="100%" stop-color="#2563eb" stop-opacity="0.01" />' +
        "</linearGradient></defs>" +
        '<polygon fill="url(#runwayGrad)" points="' + firstX + "," + baseY + " " + pts.join(" ") + " " + lastX + "," + baseY + '" />';

      lineSvg =
        '<polyline fill="none" stroke="#2563eb" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="' +
        pts.join(" ") + '" />';
    }

    containerEl.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Cumulative Spend Runway Chart">' +
        gridLines + areaSvg + targetLinesSvg + lineSvg + dotsSvg + xLabelsSvg +
      "</svg>";
  }

  /* 2. Primary vs. Secondary vs. Unplanned Donut Chart */
  function renderTierDonutChart(containerEl, analytics, formatCurrency) {
    if (!containerEl) return;
    var total = analytics.totalSpent || 0;

    if (total <= 0) {
      containerEl.innerHTML = '<div class="empty-chart">No active spending recorded yet.</div>';
      return;
    }

    var segments = [
      { label: "Primary (Mandatory)", value: analytics.primarySpent, color: "#3730a3" },
      { label: "Secondary (Enhancement)", value: analytics.secondarySpent, color: "#7c3aed" },
      { label: "Other / Unplanned", value: analytics.unplannedSpent, color: "#d97706" }
    ].filter(function (s) { return s.value > 0; });

    var size = 180;
    var cx = 90;
    var cy = 90;
    var radius = 64;
    var circumference = 2 * Math.PI * radius;
    var offset = 0;

    var circlesSvg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + radius + '" fill="none" stroke="#e2e8f0" stroke-width="24" />';

    segments.forEach(function (seg) {
      var share = seg.value / total;
      var dashLen = share * circumference;
      var dashOffset = -offset;
      offset += dashLen;

      var tipHtml = escapeHtml(
        "<strong>" + seg.label + "</strong><br>" +
        formatCurrency(seg.value) + " (" + (share * 100).toFixed(1) + "%)"
      );

      circlesSvg +=
        '<circle class="svg-interactive" cx="' + cx + '" cy="' + cy + '" r="' + radius +
        '" fill="none" stroke="' + seg.color + '" stroke-width="24" ' +
        'stroke-dasharray="' + dashLen.toFixed(2) + " " + circumference.toFixed(2) + '" ' +
        'stroke-dashoffset="' + dashOffset.toFixed(2) + '" ' +
        'transform="rotate(-90 ' + cx + " " + cy + ')" data-tip="' + tipHtml + '" />';
    });

    var centerPct = analytics.totalFunds > 0
      ? ((total / analytics.totalFunds) * 100).toFixed(0) + "%"
      : (analytics.totalEst > 0 ? ((total / analytics.totalEst) * 100).toFixed(0) + "%" : "Active");
    var centerLabel = analytics.totalFunds > 0 ? "of funds" : "of est.";

    var centerText =
      '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="15" font-weight="700" fill="#0f172a">' + escapeHtml(centerPct) + "</text>" +
      '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" font-size="10" fill="#64748b">' + escapeHtml(centerLabel) + "</text>";

    var legendHtml = segments.map(function (seg) {
      var pct = ((seg.value / total) * 100).toFixed(1);
      return (
        '<div class="donut-legend-row">' +
          '<span class="legend-item"><span class="legend-dot" style="background:' + seg.color + ';"></span>' + escapeHtml(seg.label) + "</span>" +
          "<span><strong>" + formatCurrency(seg.value) + '</strong> <span class="text-muted">(' + pct + "%)</span></span>" +
        "</div>"
      );
    }).join("");

    containerEl.innerHTML =
      '<div class="donut-layout">' +
        '<svg viewBox="0 0 ' + size + " " + size + '" style="max-width:185px;" role="img" aria-label="Tier Spend Donut Chart">' +
          circlesSvg + centerText +
        "</svg>" +
        '<div class="donut-legend-list">' + legendHtml + "</div>" +
      "</div>";
  }

  /* 3. Spend Attribution by User (Logged By) & Fund Source */
  function renderAttributionChart(containerEl, trends, formatCurrency) {
    if (!containerEl) return;

    var userColors = ["#2563eb", "#0891b2", "#4f46e5", "#0d9488"];
    var fundColors = ["#4f46e5", "#0d9488", "#d97706", "#db2777"];

    var renderRows = function (items, palette) {
      if (!items || items.length === 0) {
        return '<div class="text-muted" style="font-size:0.82rem;">No data available.</div>';
      }
      return items.map(function (item, i) {
        var color = palette[i % palette.length];
        var width = Math.min(100, Math.max(0, item.pctOfTotal)).toFixed(1);
        return (
          '<div class="attr-row">' +
            '<div class="attr-row-header">' +
              "<span><strong>" + escapeHtml(item.name) + '</strong> <span class="text-muted">(' + item.count + " txns)</span></span>" +
              "<span><strong>" + formatCurrency(item.amount) + '</strong> <span class="text-muted">(' + item.pctOfTotal.toFixed(1) + "%)</span></span>" +
            "</div>" +
            '<div class="attr-bar-bg"><div class="attr-bar-fill" style="width:' + width + "%;background:" + color + ';"></div></div>' +
          "</div>"
        );
      }).join("");
    };

    containerEl.innerHTML =
      '<div class="attr-section">' +
        '<div class="attr-heading">By Logged By User</div>' +
        renderRows(trends.userAttribution, userColors) +
      "</div>" +
      '<div class="attr-section">' +
        '<div class="attr-heading">By Fund Source</div>' +
        renderRows(trends.fundAttribution, fundColors) +
      "</div>";
  }

  /* 4. Estimated vs. Actual Horizontal Grouped Bars (Active Non-Zero Categories) */
  function renderCategoryComparisonChart(containerEl, activeCategories, formatCurrency, config) {
    if (!containerEl) return;
    if (!activeCategories || activeCategories.length === 0) {
      containerEl.innerHTML = '<div class="empty-chart">Enter estimates in Detailed_Estimates or log expenses to compare categories.</div>';
      return;
    }

    var rowH = 38;
    var pad = { top: 14, right: 32, bottom: 28, left: 165 };
    var W = 760;
    var H = pad.top + pad.bottom + activeCategories.length * rowH;
    var plotW = W - pad.left - pad.right;

    var maxVal = Math.max.apply(null, activeCategories.map(function (c) {
      return Math.max(c.estimated, c.actual);
    }).concat([1]));

    var gridSvg = "";
    for (var g = 0; g <= 4; g++) {
      var frac = g / 4;
      var x = pad.left + frac * plotW;
      gridSvg +=
        '<line x1="' + x.toFixed(1) + '" y1="' + pad.top + '" x2="' + x.toFixed(1) + '" y2="' + (H - pad.bottom) + '" stroke="#e2e8f0" stroke-dasharray="3,3" />' +
        '<text x="' + x.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="10" fill="#64748b">' +
        escapeHtml(formatCompact(maxVal * frac, config)) + "</text>";
    }

    var rowsSvg = "";
    activeCategories.forEach(function (c, idx) {
      var yBase = pad.top + idx * rowH;
      var estW = c.estimated > 0 ? Math.max(2, (c.estimated / maxVal) * plotW) : 0;
      var actW = c.actual > 0 ? Math.max(2, (c.actual / maxVal) * plotW) : 0;
      var actColor = (c.estimated > 0 && c.actual > c.estimated) ? "#dc2626" : "#2563eb";
      var label = c.category.length > 22 ? c.category.slice(0, 20) + "..." : c.category;

      var tipHtml = escapeHtml(
        "<strong>" + c.category + " (" + c.tierScope + ")</strong><br>" +
        "Estimated: " + formatCurrency(c.estimated) + "<br>" +
        "Actual: " + formatCurrency(c.actual) + "<br>" +
        "Variance: " + formatCurrency(c.variance)
      );

      rowsSvg +=
        '<g class="svg-interactive" data-tip="' + tipHtml + '">' +
          '<text x="' + (pad.left - 10) + '" y="' + (yBase + 19) + '" text-anchor="end" font-size="11" font-weight="600" fill="#1e293b">' + escapeHtml(label) + "</text>" +
          '<rect x="' + pad.left + '" y="' + (yBase + 5) + '" width="' + estW.toFixed(1) + '" height="10" rx="3" fill="#cbd5e1" />' +
          '<rect x="' + pad.left + '" y="' + (yBase + 18) + '" width="' + actW.toFixed(1) + '" height="10" rx="3" fill="' + actColor + '" />' +
        "</g>";
    });

    containerEl.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Estimated vs Actual Category Comparison Chart">' +
        gridSvg + rowsSvg +
      "</svg>";
  }

  return {
    initTooltips: initTooltips,
    renderRunwayTrendChart: renderRunwayTrendChart,
    renderTierDonutChart: renderTierDonutChart,
    renderAttributionChart: renderAttributionChart,
    renderCategoryComparisonChart: renderCategoryComparisonChart
  };
})();