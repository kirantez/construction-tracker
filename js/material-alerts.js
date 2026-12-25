/**
 * Material rate outlier detection.
 * Any rate above the planned rate (beyond TOLERANCE_PCT) is CRITICAL.
 */
window.TrackerMaterialAlerts = (function () {
  var TOLERANCE_PCT = 0;   // 0 = any rate above plan is Critical. Set e.g. 0.5 to ignore tiny differences.
  var JUMP_PCT = 3;        // last purchase vs previous purchase

  var LABELS = { good: "OK", saving: "Saving", watch: "Watch", warning: "Warning", critical: "Critical" };
  var RANK = { good: 0, saving: 0, watch: 1, warning: 2, critical: 3 };

  function severityOf(pct) {
    if (pct > TOLERANCE_PCT + 0.0001) return "critical";
    if (pct < -0.0001) return "saving";
    return "good";
  }

  function worse(a, b) { return RANK[a] >= RANK[b] ? a : b; }

  function compute(rows) {
    var alerts = [], missingPlan = [];
    var counts = { critical: 0, warning: 0, watch: 0, saving: 0 };
    var extraCost = 0, savings = 0;

    rows.forEach(function (r) {
      r.rateAlert = null;
      if (!(r.plannedRate > 0)) {
        if (r.purchases.length > 0) missingPlan.push(r);
        return;
      }
      if (!r.purchases.length) return;

      var purchases = r.purchases.map(function (p) {
        var pct = ((p.rate - r.plannedRate) / r.plannedRate) * 100;
        return { date: p.date, qty: p.qty, amount: p.amount, rate: p.rate,
          pct: pct, sev: severityOf(pct), impact: (p.rate - r.plannedRate) * p.qty };
      });

      var last = purchases[purchases.length - 1];
      var prev = purchases.length > 1 ? purchases[purchases.length - 2] : null;
      var avgPct = ((r.avgRate - r.plannedRate) / r.plannedRate) * 100;
      var totalImpact = purchases.reduce(function (s, p) { return s + p.impact; }, 0);
      var jumpPct = prev && prev.rate > 0 ? ((last.rate - prev.rate) / prev.rate) * 100 : null;

      var sev = worse(severityOf(avgPct), last.sev);
      r.rateAlert = {
        sev: sev, avgPct: avgPct, avgSev: severityOf(avgPct), lastPct: last.pct, lastSev: last.sev,
        impact: totalImpact, lastImpact: last.impact,
        jumpPct: jumpPct, jump: jumpPct !== null && jumpPct > JUMP_PCT,
        purchases: purchases
      };

      if (totalImpact > 0) extraCost += totalImpact; else savings += -totalImpact;

      if (RANK[sev] >= 1) {
        counts[sev] += 1;
        alerts.push({ row: r, alert: r.rateAlert, sortImpact: Math.max(totalImpact, last.impact, 0) });
      } else if (sev === "saving") {
        counts.saving += 1;
      }
    });

    alerts.sort(function (a, b) { return b.sortImpact - a.sortImpact; });
    return { alerts: alerts, counts: counts, extraCost: extraCost, savings: savings, missingPlan: missingPlan };
  }

  /**
   * Groups rows (by category or family) and compares plan vs purchased.
   * Only items with a planned rate and a purchased quantity are included.
   */
  function rollup(rows, keyFn) {
    var map = new Map();
    rows.forEach(function (r) {
      var key = keyFn(r);
      if (!map.has(key)) map.set(key, { name: key, units: {}, items: 0, over: 0, qty: 0, actual: 0, planned: 0 });
      var g = map.get(key);
      if (!(r.plannedRate > 0) || !(r.qty > 0)) return;
      g.units[r.unit] = true;
      g.items += 1;
      g.qty += r.qty;
      g.actual += r.qtyCost;
      g.planned += r.qty * r.plannedRate;
      if (r.avgRate > r.plannedRate * (1 + TOLERANCE_PCT / 100) + 0.0001) g.over += 1;
    });
    return Array.from(map.values()).filter(function (g) { return g.items > 0; }).map(function (g) {
      var unitList = Object.keys(g.units);
      var uniform = unitList.length === 1 ? unitList[0] : "";
      var impact = g.actual - g.planned;
      var indexPct = g.planned > 0 ? (g.actual / g.planned) * 100 : 100;
      return {
        name: g.name, uniformUnit: uniform, items: g.items, over: g.over,
        planAvg: uniform && g.qty > 0 ? g.planned / g.qty : 0,
        buyAvg: uniform && g.qty > 0 ? g.actual / g.qty : 0,
        indexPct: indexPct, impact: impact,
        sev: severityOf(indexPct - 100)
      };
    }).sort(function (a, b) { return b.impact - a.impact; });
  }

  return {
    compute: compute, rollup: rollup, severityOf: severityOf, labels: LABELS,
    thresholds: { tolerance: TOLERANCE_PCT }
  };
})();