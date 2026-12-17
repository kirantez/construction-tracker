/**
 * Materials Tab Renderer
 * A "material" is any estimate item that has a Unit.
 */
window.TrackerUIMaterials = (function () {
  function render(state, analytics, materials) {
    var U = window.TrackerUIUtils;
    var C = window.TrackerCharts;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var $ = function (id) { return document.getElementById(id); };
    var s = materials.summary;

    // Category filter options (keep current selection)
    var catSel = $("matCatFilter");
    var prevCat = catSel.value;
    var cats = [];
    materials.rows.forEach(function (r) { if (cats.indexOf(r.category) === -1) cats.push(r.category); });
    catSel.innerHTML = '<option value="">All Categories</option>' +
      cats.map(function (c) { return '<option value="' + U.escapeHtml(c) + '">' + U.escapeHtml(c) + "</option>"; }).join("");
    catSel.value = cats.indexOf(prevCat) !== -1 ? prevCat : "";

    var catF = catSel.value;
    var search = $("matSearch").value.trim().toLowerCase();

    var rows = materials.rows.filter(function (r) {
      if (catF && r.category !== catF) return false;
      if (search && (r.material + " " + r.category).toLowerCase().indexOf(search) === -1) return false;
      return true;
    });
    var spending = rows.filter(function (r) { return r.cost > 0; })
      .sort(function (a, b) { return b.cost - a.cost; });

    // Stats
    var stat = function (label, value, sub) {
      return '<div class="trend-stat-card"><div class="trend-stat-label">' + label +
        '</div><div class="trend-stat-value">' + value +
        '</div><div class="trend-stat-sub">' + sub + "</div></div>";
    };
    $("matStatsGrid").innerHTML =
      stat("Material Spend", fmt(s.materialSpend), s.materialSharePct.toFixed(1) + "% of total spend") +
      stat("Materials Purchased", s.purchasedCount + " / " + s.materialCount, "items with spend") +
      stat("Top Material", s.topMaterial ? fmt(s.topMaterial.cost) : "-",
        s.topMaterial ? U.escapeHtml(s.topMaterial.material) + " (" + s.topMaterial.sharePct.toFixed(1) + "%)" : "No spend yet") +
      stat("Over Plan", s.overQtyCount + " qty / " + s.overRateCount + " rate",
        "Quantity or avg rate above plan");

    // Charts
    C.renderMaterialSpendChart($("matSpendChart"), spending, fmt, state.config);

    var catMap = new Map();
    spending.forEach(function (r) {
      if (!catMap.has(r.category)) catMap.set(r.category, { category: r.category, cost: 0, count: 0 });
      var c = catMap.get(r.category);
      c.cost += r.cost; c.count += 1;
    });
    C.renderMaterialCategoryChart($("matCategoryChart"),
      Array.from(catMap.values()).sort(function (a, b) { return b.cost - a.cost; }), fmt, state.config);
    C.renderMaterialQtyChart($("matQtyChart"), rows);

    // Rate trend selector (materials that have quantity purchases)
    var trendSel = $("matTrendSelect");
    var prevTrend = trendSel.value;
    var withRates = rows.filter(function (r) { return r.purchases.length > 0; })
      .sort(function (a, b) { return b.cost - a.cost; });
    trendSel.innerHTML = withRates.length
      ? withRates.map(function (r) {
          return '<option value="' + U.escapeHtml(r.key) + '">' + U.escapeHtml(r.material) + " (" + U.escapeHtml(r.unit) + ")</option>";
        }).join("")
      : '<option value="">No purchases with quantity</option>';
    if (withRates.some(function (r) { return r.key === prevTrend; })) trendSel.value = prevTrend;
    var picked = withRates.find(function (r) { return r.key === trendSel.value; });
    C.renderMaterialRateChart($("matRateChart"), picked || null, fmt, state.config);

    // Table
    var tbody = $("matTableBody");
    var tfoot = $("matTableFoot");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="12" class="text-center text-muted">No material items yet. Add items with a Unit in Manage or in the Sheet.</td></tr>';
      tfoot.innerHTML = "";
      return;
    }

    var sorted = rows.slice().sort(function (a, b) { return b.cost - a.cost || a.material.localeCompare(b.material); });
    var totalEst = 0, totalCost = 0;

    tbody.innerHTML = sorted.map(function (r) {
      totalEst += r.estCost; totalCost += r.cost;
      var pct = r.qtyPct;
      var pctCell = pct === null
        ? '<span class="text-muted">-</span>'
        : '<div class="progress-wrap"><div class="progress-bg"><div class="progress-fill" style="width:' +
          Math.min(100, pct).toFixed(1) + "%;background:" + (pct > 100 ? "var(--danger)" : "var(--accent)") +
          ';"></div></div><span class="progress-pct">' + pct.toFixed(0) + "%</span></div>";

      var lastCls = "";
      if (r.rateChangePct !== null) lastCls = r.rateChangePct > 0 ? "rate-up" : "rate-down";
      var lastTip = r.rateChangePct !== null
        ? ' title="' + (r.rateChangePct > 0 ? "+" : "") + r.rateChangePct.toFixed(1) + '% since first purchase"' : "";

      var basis = r.usesQtyRate
        ? '<div class="sub-label">' + r.estQuantity.toLocaleString() + " " + U.escapeHtml(r.unit) + " &times; " + fmt(r.plannedRate) + "</div>"
        : "";

      return "<tr>" +
        '<td data-label="Material"><strong>' + U.escapeHtml(r.material) + "</strong>" + basis + "</td>" +
        '<td data-label="Category">' + U.escapeHtml(r.category) + "</td>" +
        '<td data-label="Unit">' + U.escapeHtml(r.unit) + "</td>" +
        '<td data-label="Est. Qty" class="text-right">' + (r.estQuantity > 0 ? r.estQuantity.toLocaleString() : "-") + "</td>" +
        '<td data-label="Purchased" class="text-right">' + (r.qty > 0 ? r.qty.toLocaleString() : "-") + "</td>" +
        '<td data-label="% of Plan">' + pctCell + "</td>" +
        '<td data-label="Planned Rate" class="text-right">' + (r.plannedRate > 0 ? fmt(r.plannedRate) : "-") + "</td>" +
        '<td data-label="Avg Rate" class="text-right ' + (r.overPlannedRate ? "rate-up" : "") + '">' + (r.avgRate > 0 ? fmt(r.avgRate) : "-") + "</td>" +
        '<td data-label="Last Rate" class="text-right ' + lastCls + '"' + lastTip + ">" + (r.lastRate > 0 ? fmt(r.lastRate) : "-") + "</td>" +
        '<td data-label="Est. Cost" class="text-right">' + fmt(r.estCost) + "</td>" +
        '<td data-label="Actual Cost" class="text-right fw-600">' + fmt(r.cost) + "</td>" +
        '<td data-label="Share" class="text-right">' + r.sharePct.toFixed(1) + "%</td></tr>";
    }).join("");

    tfoot.innerHTML = "<tr><td>TOTAL</td><td colspan=\"8\"></td>" +
      '<td class="text-right">' + fmt(totalEst) + '</td><td class="text-right">' + fmt(totalCost) +
      '</td><td class="text-right">' + (analytics.totalSpent > 0 ? ((totalCost / analytics.totalSpent) * 100).toFixed(1) : "0.0") + "%</td></tr>";
  }

  return { render: render };
})();