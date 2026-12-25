/**
 * Materials Tab Renderer
 * Specific Type -> Material Family -> Category, with rate outlier alerts and plan-vs-purchased rollups.
 */
window.TrackerUIMaterials = (function () {
  var expanded = {};
  var bound = false;

  function render(state, analytics, materials) {
    var U = window.TrackerUIUtils;
    var C = window.TrackerCharts;
    var MA = window.TrackerMaterialAlerts;
    var fmt = function (v) { return U.formatCurrency(v, state.config); };
    var $ = function (id) { return document.getElementById(id); };
    var s = materials.summary;

    // ---- Category filter ----
    var catSel = $("matCatFilter");
    var prevCat = catSel.value;
    var cats = [];
    materials.rows.forEach(function (r) { if (cats.indexOf(r.category) === -1) cats.push(r.category); });
    catSel.innerHTML = '<option value="">All Categories</option>' +
      cats.map(function (c) { return '<option value="' + U.escapeHtml(c) + '">' + U.escapeHtml(c) + "</option>"; }).join("");
    catSel.value = cats.indexOf(prevCat) !== -1 ? prevCat : "";
    var catF = catSel.value;

    // ---- Family filter ----
    var famSel = $("matFamilyFilter");
    var prevFam = famSel.value;
    var fams = [];
    materials.rows.forEach(function (r) {
      if (catF && r.category !== catF) return;
      if (fams.indexOf(r.family) === -1) fams.push(r.family);
    });
    fams.sort(function (a, b) { return a.localeCompare(b); });
    famSel.innerHTML = '<option value="">All Material Families</option>' +
      fams.map(function (f) { return '<option value="' + U.escapeHtml(f) + '">' + U.escapeHtml(f) + "</option>"; }).join("");
    famSel.value = fams.indexOf(prevFam) !== -1 ? prevFam : "";
    var famF = famSel.value;

    var search = $("matSearch").value.trim().toLowerCase();

    var rows = materials.rows.filter(function (r) {
      if (catF && r.category !== catF) return false;
      if (famF && r.family !== famF) return false;
      if (search && (r.material + " " + r.category + " " + r.family).toLowerCase().indexOf(search) === -1) return false;
      return true;
    });
    var spending = rows.filter(function (r) { return r.cost > 0; })
      .sort(function (a, b) { return b.cost - a.cost; });

    // ---- Alerts and rollups ----
    var al = MA.compute(rows);
    renderAlertPanel($("matAlertPanel"), al, fmt, U, MA);
    renderRollups($("matRollupPanel"), rows, fmt, U, MA);

    // ---- Family rollup (spend) ----
    var famMap = new Map();
    rows.forEach(function (r) {
      if (!famMap.has(r.family)) {
        famMap.set(r.family, {
          family: r.family, units: {}, typeCount: 0, purchasedTypeCount: 0,
          estCost: 0, cost: 0, estQtySum: 0, qtySum: 0, qtyCostSum: 0
        });
      }
      var f = famMap.get(r.family);
      f.units[r.unit] = true;
      f.typeCount += 1;
      if (r.cost > 0) f.purchasedTypeCount += 1;
      f.estCost += r.estCost;
      f.cost += r.cost;
      f.estQtySum += r.estQuantity;
      f.qtySum += r.qty;
      f.qtyCostSum += r.qtyCost;
    });
    var families = Array.from(famMap.values()).map(function (f) {
      var unitList = Object.keys(f.units);
      var uniform = unitList.length === 1 ? unitList[0] : "";
      return {
        family: f.family, uniformUnit: uniform,
        typeCount: f.typeCount, purchasedTypeCount: f.purchasedTypeCount,
        estCost: f.estCost, cost: f.cost,
        estQty: uniform ? f.estQtySum : null,
        qty: uniform ? f.qtySum : null,
        avgRate: (uniform && f.qtySum > 0) ? f.qtyCostSum / f.qtySum : 0,
        sharePct: analytics.totalSpent > 0 ? (f.cost / analytics.totalSpent) * 100 : 0
      };
    }).sort(function (a, b) { return b.cost - a.cost || b.estCost - a.estCost || a.family.localeCompare(b.family); });

    // ---- Stats ----
    var stat = function (label, value, sub) {
      return '<div class="trend-stat-card"><div class="trend-stat-label">' + label +
        '</div><div class="trend-stat-value">' + value +
        '</div><div class="trend-stat-sub">' + sub + "</div></div>";
    };
    var topFam = families.find(function (f) { return f.cost > 0; });
    $("matStatsGrid").innerHTML =
      stat("Material Spend", fmt(s.materialSpend), s.materialSharePct.toFixed(1) + "% of total spend") +
      stat("Types Purchased", s.purchasedCount + " / " + s.materialCount, s.familyCount + " material families") +
      stat("Top Family", topFam ? fmt(topFam.cost) : "-",
        topFam ? U.escapeHtml(topFam.family) + " (" + topFam.sharePct.toFixed(1) + "%)" : "No spend yet") +
      stat("Rate Overpay", '<span class="' + (al.extraCost > 0 ? "text-danger" : "") + '">' + fmt(al.extraCost) + "</span>",
        al.counts.critical + " critical · saved " + fmt(al.savings)) +
      stat("Over Plan", s.overQtyCount + " qty / " + s.overRateCount + " rate", "Quantity or avg rate above plan");

    // ---- Family chart + cards ----
    C.renderMaterialFamilyChart($("matFamilyChart"), families, fmt, state.config);
    $("matFamilyGrid").innerHTML = families.filter(function (f) { return f.cost > 0 || f.estCost > 0; }).map(function (f) {
      var qtyLine = (f.uniformUnit && f.qty > 0)
        ? "Total <strong>" + f.qty.toLocaleString() + " " + U.escapeHtml(f.uniformUnit) + "</strong>"
        : (f.uniformUnit ? "No quantity logged" : "Mixed units");
      var rateLine = (f.uniformUnit && f.avgRate > 0)
        ? "Weighted avg <strong>" + fmt(f.avgRate) + " / " + U.escapeHtml(f.uniformUnit) + "</strong>" : "";
      var pct = f.estCost > 0 ? Math.min(100, (f.cost / f.estCost) * 100) : 0;
      var over = f.estCost > 0 && f.cost > f.estCost;
      return '<div class="fund-card"><div class="fund-card-top"><strong>' + U.escapeHtml(f.family) + '</strong><span class="sub-label">' +
        f.purchasedTypeCount + "/" + f.typeCount + " types</span></div>" +
        '<div class="fund-card-amount">' + fmt(f.cost) + ' <span class="sub-label">of ' + fmt(f.estCost) + "</span></div>" +
        '<div class="progress-bg" style="margin:0.5rem 0;"><div class="progress-fill" style="width:' + pct.toFixed(1) +
        "%;background:" + (over ? "var(--danger)" : "var(--accent)") + ';"></div></div>' +
        '<div class="sub-label">' + qtyLine + "</div>" +
        (rateLine ? '<div class="sub-label">' + rateLine + "</div>" : "") + "</div>";
    }).join("");

    // ---- Type charts ----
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

    // ---- Rate trend selector ----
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

    // ---- Table ----
    var tbody = $("matTableBody");
    var tfoot = $("matTableFoot");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="13" class="text-center text-muted">No material items match. Add items with a Unit in Manage or in the Sheet.</td></tr>';
      tfoot.innerHTML = "";
      return;
    }

    var sorted = rows.slice().sort(function (a, b) {
      return a.family.localeCompare(b.family) || b.cost - a.cost || a.material.localeCompare(b.material);
    });
    var totalEst = 0, totalCost = 0;

    tbody.innerHTML = sorted.map(function (r) {
      totalEst += r.estCost; totalCost += r.cost;
      var pct = r.qtyPct;
      var pctCell = pct === null
        ? '<span class="text-muted">-</span>'
        : '<div class="progress-wrap"><div class="progress-bg"><div class="progress-fill" style="width:' +
          Math.min(100, pct).toFixed(1) + "%;background:" + (pct > 100 ? "var(--danger)" : "var(--accent)") +
          ';"></div></div><span class="progress-pct">' + pct.toFixed(0) + "%</span></div>";

      var a = r.rateAlert;
      var avgHi = a && a.avgSev === "critical" ? " val-over" : "";
      var lastHi = a && a.lastSev === "critical" ? " val-over" : "";

      var alertCell;
      if (a) {
        alertCell = '<span class="badge sev-' + a.sev + '">' + MA.labels[a.sev] + "</span>" +
          '<div class="sub-label">' + (a.lastPct > 0 ? "+" : "") + a.lastPct.toFixed(1) + "% last" +
          (a.jump ? " · jump +" + a.jumpPct.toFixed(1) + "%" : "") + "</div>";
      } else if (r.unit && !(r.plannedRate > 0) && r.purchases.length) {
        alertCell = '<span class="badge badge-muted">No plan rate</span>';
      } else {
        alertCell = '<span class="text-muted">-</span>';
      }

      var basis = r.usesQtyRate
        ? '<div class="sub-label">' + r.estQuantity.toLocaleString() + " " + U.escapeHtml(r.unit) + " &times; " + fmt(r.plannedRate) + "</div>" : "";
      var caret = r.purchases.length ? '<span class="caret">&#9662;</span>' : "";
      var rowCls = "mat-row" + (r.purchases.length ? " clickable" : "") + (a && a.sev === "critical" ? " sev-row-critical" : "");

      var main = '<tr class="' + rowCls + '" data-key="' + U.escapeHtml(r.key) + '">' +
        '<td data-label="Material">' + caret + "<strong>" + U.escapeHtml(r.material) + "</strong>" + basis + "</td>" +
        '<td data-label="Category">' + U.escapeHtml(r.category) + "</td>" +
        '<td data-label="Unit">' + U.escapeHtml(r.unit) + "</td>" +
        '<td data-label="Est. Qty" class="text-right">' + (r.estQuantity > 0 ? r.estQuantity.toLocaleString() : "-") + "</td>" +
        '<td data-label="Purchased" class="text-right">' + (r.qty > 0 ? r.qty.toLocaleString() : "-") + "</td>" +
        '<td data-label="% of Plan">' + pctCell + "</td>" +
        '<td data-label="Planned Rate" class="text-right">' + (r.plannedRate > 0 ? fmt(r.plannedRate) : "-") + "</td>" +
        '<td data-label="Avg Rate" class="text-right"><span class="' + avgHi + '">' + (r.avgRate > 0 ? fmt(r.avgRate) : "-") + "</span></td>" +
        '<td data-label="Last Rate" class="text-right"><span class="' + lastHi + '">' + (r.lastRate > 0 ? fmt(r.lastRate) : "-") + "</span></td>" +
        '<td data-label="Rate Alert">' + alertCell + "</td>" +
        '<td data-label="Est. Cost" class="text-right">' + fmt(r.estCost) + "</td>" +
        '<td data-label="Actual Cost" class="text-right fw-600">' + fmt(r.cost) + "</td>" +
        '<td data-label="Share" class="text-right">' + r.sharePct.toFixed(1) + "%</td></tr>";

      return main + (a && expanded[r.key] ? detailRow(r, a, fmt, U) : "");
    }).join("");

    tfoot.innerHTML = '<tr><td>TOTAL</td><td colspan="9"></td>' +
      '<td class="text-right">' + fmt(totalEst) + '</td><td class="text-right">' + fmt(totalCost) +
      '</td><td class="text-right">' + (analytics.totalSpent > 0 ? ((totalCost / analytics.totalSpent) * 100).toFixed(1) : "0.0") + "%</td></tr>";

    bindOnce();
  }

  function rollupTable(title, groups, fmt, U, MA) {
    if (!groups.length) {
      return '<div class="sub-label" style="margin:0.6rem 0;"><strong>' + title + "</strong>: no purchases with quantity and a planned rate yet.</div>";
    }
    var body = groups.map(function (g) {
      var hi = g.sev === "critical";
      var unit = g.uniformUnit ? " / " + U.escapeHtml(g.uniformUnit) : "";
      var planCell = g.uniformUnit ? fmt(g.planAvg) + unit : '<span class="text-muted">mixed units</span>';
      var buyCell = g.uniformUnit
        ? '<span class="' + (hi ? "val-over" : "") + '">' + fmt(g.buyAvg) + unit + "</span>"
        : '<span class="text-muted">mixed units</span>';
      var idxPct = g.indexPct - 100;
      return '<tr class="' + (hi ? "sev-row-critical" : "") + '">' +
        '<td data-label="' + title + '"><strong>' + U.escapeHtml(g.name) + "</strong></td>" +
        '<td data-label="Items" class="text-right">' + g.items + (g.over ? ' <span class="sub-label">(' + g.over + " over)</span>" : "") + "</td>" +
        '<td data-label="Plan Avg" class="text-right">' + planCell + "</td>" +
        '<td data-label="Purchased Avg" class="text-right">' + buyCell + "</td>" +
        '<td data-label="Rate Index" class="text-right"><span class="' + (hi ? "val-over" : "") + '">' + g.indexPct.toFixed(1) + "%</span></td>" +
        '<td data-label="vs Plan" class="text-right ' + (g.impact > 0 ? "text-danger" : "text-success") + '">' +
        (idxPct > 0 ? "+" : "") + idxPct.toFixed(1) + "% · " + (g.impact > 0 ? "+" : "") + fmt(g.impact) + "</td>" +
        '<td data-label="Status"><span class="badge sev-' + g.sev + '">' + MA.labels[g.sev] + "</span></td></tr>";
    }).join("");
    return '<div class="sub-label" style="margin:0.8rem 0 0.3rem;"><strong>' + title + "</strong></div>" +
      '<div class="table-responsive"><table class="responsive-table"><thead><tr><th>' + title + '</th><th class="text-right">Items bought</th>' +
      '<th class="text-right">Plan Avg</th><th class="text-right">Purchased Avg</th><th class="text-right">Rate Index</th>' +
      '<th class="text-right">vs Plan</th><th>Status</th></tr></thead><tbody>' + body + "</tbody></table></div>";
  }

  function renderRollups(el, rows, fmt, U, MA) {
    if (!el) return;
    var byCat = MA.rollup(rows, function (r) { return r.category; });
    var byFam = MA.rollup(rows, function (r) { return r.family; });
    el.innerHTML = '<div class="chart-card"><div class="chart-card-header"><div><h3 class="chart-title">Plan vs Purchased Average Rate</h3>' +
      '<p class="chart-subtitle">Plan Avg is the planned rate weighted by the quantity actually bought. Rate Index = amount paid ÷ cost of the same quantity at plan rates (100% = on plan). Any value above plan is Critical.</p></div></div>' +
      rollupTable("Category", byCat, fmt, U, MA) + rollupTable("Family", byFam, fmt, U, MA) + "</div>";
  }

  function detailRow(r, a, fmt, U) {
    var MA = window.TrackerMaterialAlerts;
    var lines = a.purchases.map(function (p) {
      return "<tr>" +
        "<td>" + U.escapeHtml(p.date) + "</td>" +
        '<td class="text-right">' + p.qty.toLocaleString() + " " + U.escapeHtml(r.unit) + "</td>" +
        '<td class="text-right">' + fmt(p.amount) + "</td>" +
        '<td class="text-right"><span class="' + (p.sev === "critical" ? "val-over" : "") + '">' + fmt(p.rate) + "</span></td>" +
        '<td class="text-right"><span class="badge sev-' + p.sev + '">' + (p.pct > 0 ? "+" : "") + p.pct.toFixed(1) + "% " + MA.labels[p.sev] + "</span></td>" +
        '<td class="text-right ' + (p.impact > 0 ? "text-danger" : "text-success") + '">' + (p.impact > 0 ? "+" : "") + fmt(p.impact) + "</td></tr>";
    }).join("");
    return '<tr class="mat-detail"><td colspan="13"><div class="sub-label" style="margin-bottom:0.4rem;">Purchases vs planned rate ' +
      fmt(r.plannedRate) + " / " + U.escapeHtml(r.unit) + "</div>" +
      '<table class="detail-table"><thead><tr><th>Date</th><th class="text-right">Qty</th><th class="text-right">Amount</th>' +
      '<th class="text-right">Rate</th><th class="text-right">vs Plan</th><th class="text-right">Impact</th></tr></thead><tbody>' +
      lines + "</tbody></table></td></tr>";
  }

  function renderAlertPanel(el, al, fmt, U, MA) {
    if (!el) return;
    var summary = '<div class="chip-row" style="margin-bottom:0.7rem;">' +
      '<span class="badge sev-critical">Critical ' + al.counts.critical + "</span>" +
      '<span class="badge sev-saving">Saving ' + al.counts.saving + "</span>" +
      '<span class="sub-label" style="align-self:center;">Extra paid vs plan: <strong>' + fmt(al.extraCost) +
      "</strong> · Saved: <strong>" + fmt(al.savings) + "</strong></span></div>";

    var body;
    if (!al.alerts.length) {
      body = '<div class="attention-empty">No rate outliers. Every purchased material is at or below its planned rate.</div>';
    } else {
      body = '<div class="attention-list">' + al.alerts.slice(0, 12).map(function (x) {
        var r = x.row, a = x.alert;
        var lastLine = "Last paid <strong>" + fmt(r.lastRate) + "</strong> (" + (a.lastPct > 0 ? "+" : "") + a.lastPct.toFixed(1) + "%)";
        var avgLine = r.purchases.length > 1
          ? " · Avg <strong>" + fmt(r.avgRate) + "</strong> (" + (a.avgPct > 0 ? "+" : "") + a.avgPct.toFixed(1) + "%)" : "";
        var impact = a.impact > 0
          ? "Overpaid <strong>" + fmt(a.impact) + "</strong> on " + r.qty.toLocaleString() + " " + U.escapeHtml(r.unit)
          : "Last purchase overpaid <strong>" + fmt(Math.max(a.lastImpact, 0)) + "</strong>";
        return '<div class="attention-item sev-card-' + a.sev + '">' +
          '<div class="attention-item-top"><strong>' + U.escapeHtml(r.material) + '</strong><span class="badge sev-' + a.sev + '">' + MA.labels[a.sev] + "</span></div>" +
          '<div class="sub-label">Plan <strong>' + fmt(r.plannedRate) + "</strong> / " + U.escapeHtml(r.unit) + " · " + lastLine + avgLine + "</div>" +
          '<div class="sub-label">' + impact + (a.jump ? " · price jump +" + a.jumpPct.toFixed(1) + "% vs previous" : "") + "</div></div>";
      }).join("") + "</div>" +
      (al.alerts.length > 12 ? '<div class="sub-label" style="margin-top:0.4rem;">+' + (al.alerts.length - 12) + " more in the table below.</div>" : "");
    }

    var missing = al.missingPlan.length
      ? '<div class="sub-label" style="margin-top:0.7rem;">No planned rate set (cannot be checked): <strong>' +
        al.missingPlan.slice(0, 8).map(function (r) { return U.escapeHtml(r.material); }).join(", ") +
        (al.missingPlan.length > 8 ? " +" + (al.missingPlan.length - 8) + " more" : "") + "</strong></div>"
      : "";

    el.innerHTML = '<div class="chart-card"><div class="chart-card-header"><div><h3 class="chart-title">Rate Outliers</h3>' +
      '<p class="chart-subtitle">Paid rate vs planned rate per unit, ranked by ₹ impact. Any rate above plan is Critical.</p></div></div>' +
      summary + body + missing + "</div>";
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    document.getElementById("matTableBody").addEventListener("click", function (e) {
      var row = e.target.closest("tr.mat-row.clickable");
      if (!row) return;
      var key = row.getAttribute("data-key");
      expanded[key] = !expanded[key];
      var st = window.__trackerState;
      var an = window.TrackerAnalytics.computeAnalytics(st);
      render(st, an, window.TrackerAnalytics.computeMaterials(st, an));
    });
  }

  return { render: render };
})();