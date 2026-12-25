/**
 * Financial Analytics Engine (Pure Calculations)
 * Supports 3-level material rollups: Specific Type -> Material Family -> Category.
 */
window.TrackerAnalytics = (function () {
  var OTHER = function () {
    return (window.APP_CONFIG && window.APP_CONFIG.OTHER_SUBCATEGORY) || "Other / Unplanned";
  };

  function extractFamily(name) {
    var s = String(name || "").trim();
    var idx = s.indexOf(" - ");
    if (idx > 0) return s.slice(0, idx).trim();
    return s;
  }

  function buildTaxonomy(estimates) {
    var catMap = new Map();
    (estimates || []).forEach(function (item) {
      if (!item.category) return;
      if (!catMap.has(item.category)) {
        catMap.set(item.category, { category: item.category, hasPrimary: false, hasSecondary: false, subcategories: [] });
      }
      var entry = catMap.get(item.category);
      if (item.tier === "Secondary") entry.hasSecondary = true; else entry.hasPrimary = true;
      if (item.subcategory && !entry.subcategories.some(function (s) { return s.name === item.subcategory; })) {
        entry.subcategories.push({
          name: item.subcategory,
          family: extractFamily(item.subcategory),
          tier: item.tier || "Primary",
          description: item.description || "",
          estimated: Number(item.estimated) || 0
        });
      }
    });
    return Array.from(catMap.values()).map(function (c) {
      var tierScope = "Primary";
      if (c.hasPrimary && c.hasSecondary) tierScope = "Mixed";
      else if (c.hasSecondary) tierScope = "Secondary";
      return { category: c.category, tierScope: tierScope, subcategories: c.subcategories };
    });
  }

  function activeOnly(expenses) {
    return (expenses || []).filter(function (x) { return x.status !== "VOID"; });
  }

  function computeAnalytics(state) {
    var estimates = state.estimates || [];
    var funds = state.funds || [];
    var active = activeOnly(state.expenses);

    var catStats = new Map();
    var itemTierMap = new Map();
    var subActuals = new Map();
    var itemEst = new Map();

    var primaryEst = 0, secondaryEst = 0;

    function ensureCat(name, hasPrimary) {
      if (!catStats.has(name)) {
        catStats.set(name, {
          category: name, hasPrimary: !!hasPrimary, hasSecondary: false,
          primaryEst: 0, primaryActual: 0, secondaryEst: 0, secondaryActual: 0,
          estimated: 0, actual: 0, unplanned: 0, forecast: 0
        });
      }
      return catStats.get(name);
    }

    estimates.forEach(function (item) {
      var estAmt = Number(item.estimated) || 0;
      var tier = item.tier === "Secondary" ? "Secondary" : "Primary";
      var cat = ensureCat(item.category, false);
      if (tier === "Secondary") { cat.hasSecondary = true; cat.secondaryEst += estAmt; secondaryEst += estAmt; }
      else { cat.hasPrimary = true; cat.primaryEst += estAmt; primaryEst += estAmt; }
      cat.estimated += estAmt;
      if (item.subcategory) {
        var key = item.category + "::" + item.subcategory;
        itemTierMap.set(key, tier);
        itemEst.set(key, {
          category: item.category, subcategory: item.subcategory, tier: tier, estimated: estAmt,
          unit: item.unit || "", estQuantity: Number(item.estQuantity) || 0,
          estRate: Number(item.estRate) || 0, usesQtyRate: !!item.usesQtyRate
        });
      }
    });

    var primarySpent = 0, secondarySpent = 0, unplannedSpent = 0;

    active.forEach(function (exp) {
      var amt = Number(exp.amount) || 0;
      var catName = exp.category || "Uncategorized";
      var subName = exp.subcategory || OTHER();
      var cat = ensureCat(catName, true);
      cat.actual += amt;

      var key = catName + "::" + subName;
      subActuals.set(key, (subActuals.get(key) || 0) + amt);

      var tier = itemTierMap.get(key);
      if (tier === "Primary") { primarySpent += amt; cat.primaryActual += amt; }
      else if (tier === "Secondary") { secondarySpent += amt; cat.secondaryActual += amt; }
      else { unplannedSpent += amt; cat.unplanned += amt; }
    });

    var items = [];
    var forecastTotal = 0, primaryForecast = 0, secondaryForecast = 0;
    var startedItems = 0, budgetedItems = 0;

    itemEst.forEach(function (it, key) {
      var actual = subActuals.get(key) || 0;
      if (it.estimated <= 0 && actual <= 0) return;
      var forecast = Math.max(it.estimated, actual);
      forecastTotal += forecast;
      if (it.tier === "Secondary") secondaryForecast += forecast; else primaryForecast += forecast;
      ensureCat(it.category, false).forecast += forecast;
      budgetedItems += 1;
      if (actual > 0) startedItems += 1;
      items.push({
        category: it.category, subcategory: it.subcategory, tier: it.tier,
        estimated: it.estimated, actual: actual, forecast: forecast,
        variance: it.estimated - actual, started: actual > 0,
        unit: it.unit, estQuantity: it.estQuantity, estRate: it.estRate, usesQtyRate: it.usesQtyRate
      });
    });

    forecastTotal += unplannedSpent;
    catStats.forEach(function (c) { c.forecast += c.unplanned; });

    var categories = Array.from(catStats.values()).map(function (c) {
      var tierScope = "Primary";
      if (c.hasPrimary && c.hasSecondary) tierScope = "Mixed";
      else if (c.hasSecondary) tierScope = "Secondary";
      return {
        category: c.category, tierScope: tierScope,
        primaryEst: c.primaryEst, primaryActual: c.primaryActual,
        secondaryEst: c.secondaryEst, secondaryActual: c.secondaryActual,
        estimated: c.estimated, actual: c.actual, forecast: c.forecast, unplanned: c.unplanned,
        variance: c.estimated - c.actual,
        forecastVariance: c.estimated - c.forecast,
        pct: c.estimated > 0 ? (c.actual / c.estimated) * 100 : (c.actual > 0 ? 100 : 0)
      };
    });

    var activeCategories = categories.filter(function (c) { return c.estimated > 0 || c.actual > 0; });

    var totalEst = primaryEst + secondaryEst;
    var totalSpent = primarySpent + secondarySpent + unplannedSpent;
    var totalFunds = funds.reduce(function (s, f) { return s + (Number(f.sanctionedLimit) || 0); }, 0);
    var remainingFunds = totalFunds - totalSpent;
    var remainingForecastCost = Math.max(0, forecastTotal - totalSpent);
    var fundsVsForecast = totalFunds - forecastTotal;

    var primaryVariance = primaryEst - primarySpent;
    var secondaryOverage = Math.max(0, secondarySpent - secondaryEst);
    var neededForPrimary = Math.max(0, primaryEst - primarySpent);
    var availableCapital = totalFunds > 0 ? remainingFunds : (totalEst - totalSpent);

    var tierAlert = null;
    if (secondaryOverage > 0 && neededForPrimary > availableCapital) {
      tierAlert = { type: "TIER_BREACH", secondaryOverage: secondaryOverage, neededForPrimary: neededForPrimary };
    } else if (primaryEst > 0 && primaryVariance < 0) {
      tierAlert = { type: "PRIMARY_OVERRUN", overage: Math.abs(primaryVariance) };
    }

    var area = Number((state.config && state.config.totalArea)) || 0;

    var a = {
      categories: categories, activeCategories: activeCategories, items: items, subActuals: subActuals,
      totalEst: totalEst, totalSpent: totalSpent, totalVariance: totalEst - totalSpent,
      primaryEst: primaryEst, primarySpent: primarySpent, primaryVariance: primaryVariance,
      secondaryEst: secondaryEst, secondarySpent: secondarySpent, secondaryVariance: secondaryEst - secondarySpent,
      unplannedSpent: unplannedSpent,
      totalFunds: totalFunds, remainingFunds: remainingFunds,
      fundsUsedPct: totalFunds > 0 ? (totalSpent / totalFunds) * 100 : 0,
      forecastTotal: forecastTotal, primaryForecast: primaryForecast, secondaryForecast: secondaryForecast,
      remainingForecastCost: remainingForecastCost, fundsVsForecast: fundsVsForecast,
      fundsCoverPct: remainingForecastCost > 0 ? (remainingFunds / remainingForecastCost) * 100 : (remainingFunds >= 0 ? 100 : 0),
      startedItems: startedItems, budgetedItems: budgetedItems,
      area: area,
      actualPerArea: area > 0 ? totalSpent / area : 0,
      estPerArea: area > 0 ? totalEst / area : 0,
      forecastPerArea: area > 0 ? forecastTotal / area : 0,
      tierAlert: tierAlert
    };
    a.confidence = computeConfidenceScores(state, a);
    return a;
  }

  function computeConfidenceScores(state, a) {
    var warnPct = (state.config && Number(state.config.warningThresholdPct)) || 85;

    function scoreScope(name, scopeEst, scopeSpent, rows) {
      var remainingNeeded = Math.max(0, scopeEst - scopeSpent);

      var fundScore = 22, fundDetail = "Set fund limits to score";
      if (a.totalFunds > 0) {
        if (a.remainingFunds < 0) { fundScore = 0; fundDetail = "Funds exhausted"; }
        else if (remainingNeeded <= 0) { fundScore = 40; fundDetail = "Scope fully covered"; }
        else {
          var ratio = a.remainingFunds / remainingNeeded;
          if (ratio >= 1.10) fundScore = 40;
          else if (ratio >= 1.0) fundScore = Math.round(34 + ((ratio - 1.0) / 0.10) * 6);
          else fundScore = Math.max(0, Math.round(34 * ratio));
          fundDetail = Math.round(ratio * 100) + "% cover";
        }
      }

      var headScore = 18, headDetail = "No estimates";
      if (scopeEst > 0) {
        if (scopeSpent <= scopeEst) { headScore = 25; headDetail = "Within estimate"; }
        else {
          var over = ((scopeSpent - scopeEst) / scopeEst) * 100;
          headScore = Math.max(0, Math.round(25 - over * 1.25));
          headDetail = "+" + over.toFixed(1) + "% over";
        }
      }

      var adhScore = 15, adhDetail = "No budgeted categories";
      if (rows.length > 0) {
        var overCount = 0, nearCount = 0;
        rows.forEach(function (r) {
          var pct = r.est > 0 ? (r.act / r.est) * 100 : 0;
          if (r.act > r.est) overCount++; else if (pct >= warnPct) nearCount++;
        });
        var penalty = (overCount + nearCount * 0.35) / rows.length;
        adhScore = Math.max(0, Math.round(20 * (1 - Math.min(1, penalty))));
        adhDetail = overCount + " over, " + nearCount + " near";
      }

      var upPct = a.totalSpent > 0 ? (a.unplannedSpent / a.totalSpent) * 100 : 0;
      var upScore = Math.max(0, Math.round(15 - upPct * 0.5));
      var upDetail = upPct.toFixed(1) + "% unplanned";

      var total = Math.max(0, Math.min(100, fundScore + headScore + adhScore + upScore));
      var rating = "At Risk", badgeClass = "badge-danger", color = "#ef4444";
      if (total >= 75) { rating = "High"; badgeClass = "badge-success"; color = "#22c55e"; }
      else if (total >= 50) { rating = "Moderate"; badgeClass = "badge-warn"; color = "#f59e0b"; }

      return {
        score: total, rating: rating, badgeClass: badgeClass, color: color, remainingNeeded: remainingNeeded,
        factors: [
          { label: "Fund Coverage", score: fundScore, max: 40, detail: fundDetail },
          { label: "Budget Headroom", score: headScore, max: 25, detail: headDetail },
          { label: "Category Adherence", score: adhScore, max: 20, detail: adhDetail },
          { label: "Unplanned Control", score: upScore, max: 15, detail: upDetail }
        ]
      };
    }

    var pRows = a.categories.filter(function (c) { return c.primaryEst > 0; })
      .map(function (c) { return { est: c.primaryEst, act: c.primaryActual }; });
    var fRows = a.categories.filter(function (c) { return c.estimated > 0; })
      .map(function (c) { return { est: c.estimated, act: c.actual }; });

    return {
      primary: scoreScope("Primary", a.primaryEst, a.primarySpent, pRows),
      full: scoreScope("Full Build", a.totalEst, a.totalSpent, fRows)
    };
  }

  function isoWeekStart(iso) {
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return null;
    var day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + dd;
  }

  function formatShortDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "Unknown";
    var p = iso.split("-");
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return parseInt(p[2], 10) + " " + (months[parseInt(p[1], 10) - 1] || p[1]);
  }

  function computeTrends(state, analytics) {
    var active = activeOnly(state.expenses).filter(function (x) { return /^\d{4}-\d{2}-\d{2}/.test(x.date || ""); });
    var dateMap = new Map(), weekMap = new Map(), userMap = new Map(), fundMap = new Map();

    ((state.config && state.config.users) || []).forEach(function (u) { userMap.set(u, { name: u, amount: 0, count: 0 }); });
    (state.funds || []).forEach(function (f) { fundMap.set(f.fundName, { name: f.fundName, amount: 0, count: 0 }); });

    var allActive = activeOnly(state.expenses);
    allActive.forEach(function (exp) {
      var amt = Number(exp.amount) || 0;
      var u = exp.loggedBy || "Unassigned";
      if (!userMap.has(u)) userMap.set(u, { name: u, amount: 0, count: 0 });
      userMap.get(u).amount += amt; userMap.get(u).count += 1;
      var f = exp.fundSource || "Unassigned";
      if (!fundMap.has(f)) fundMap.set(f, { name: f, amount: 0, count: 0 });
      fundMap.get(f).amount += amt; fundMap.get(f).count += 1;
    });

    active.forEach(function (exp) {
      var amt = Number(exp.amount) || 0;
      var dk = exp.date.slice(0, 10);
      if (!dateMap.has(dk)) dateMap.set(dk, { date: dk, spend: 0, count: 0 });
      dateMap.get(dk).spend += amt; dateMap.get(dk).count += 1;

      var wk = isoWeekStart(dk);
      if (wk) {
        if (!weekMap.has(wk)) weekMap.set(wk, { week: wk, spend: 0, count: 0 });
        weekMap.get(wk).spend += amt; weekMap.get(wk).count += 1;
      }
    });

    var sortedDates = Array.from(dateMap.values()).sort(function (a, b) { return a.date.localeCompare(b.date); });
    var running = 0;
    var runwaySeries = sortedDates.map(function (d) {
      running += d.spend;
      return { date: d.date, label: formatShortDate(d.date), spend: d.spend, cumulative: running, count: d.count };
    });

    var weeklySeries = Array.from(weekMap.values())
      .sort(function (a, b) { return a.week.localeCompare(b.week); })
      .map(function (w) { return { week: w.week, label: formatShortDate(w.week), spend: w.spend, count: w.count }; });
    var peakWeek = weeklySeries.reduce(function (best, w) { return !best || w.spend > best.spend ? w : best; }, null);

    var fundNames = Array.from(fundMap.keys());
    var perFundRun = {};
    fundNames.forEach(function (n) { perFundRun[n] = 0; });
    var byDate = {};
    active.forEach(function (x) {
      var dk = x.date.slice(0, 10);
      (byDate[dk] = byDate[dk] || []).push(x);
    });
    var fundSeries = Object.keys(byDate).sort().map(function (dk) {
      byDate[dk].forEach(function (x) {
        var n = x.fundSource || "Unassigned";
        perFundRun[n] = (perFundRun[n] || 0) + (Number(x.amount) || 0);
      });
      var snap = {};
      Object.keys(perFundRun).forEach(function (n) { snap[n] = perFundRun[n]; });
      return { date: dk, label: formatShortDate(dk), values: snap };
    });

    var avgGapDays = 0;
    if (sortedDates.length > 1) {
      var first = new Date(sortedDates[0].date + "T00:00:00");
      var last = new Date(sortedDates[sortedDates.length - 1].date + "T00:00:00");
      avgGapDays = Math.round((last - first) / 86400000 / (sortedDates.length - 1) * 10) / 10;
    }

    var totalSpent = analytics.totalSpent;
    var topExpenses = allActive.slice().sort(function (a, b) { return (Number(b.amount) || 0) - (Number(a.amount) || 0); }).slice(0, 5);

    var categoryShare = analytics.categories.filter(function (c) { return c.actual > 0; })
      .slice().sort(function (a, b) { return b.actual - a.actual; })
      .map(function (c) {
        return { category: c.category, tierScope: c.tierScope, estimated: c.estimated, actual: c.actual,
          variance: c.variance, sharePct: totalSpent > 0 ? (c.actual / totalSpent) * 100 : 0 };
      });

    var budgetedCats = analytics.categories.filter(function (c) { return c.estimated > 0; });
    var overCats = budgetedCats.filter(function (c) { return c.actual > c.estimated; });
    var warn = (state.config && Number(state.config.warningThresholdPct)) || 85;
    var nearCats = budgetedCats.filter(function (c) { return c.actual <= c.estimated && (c.actual / c.estimated) * 100 >= warn; });

    function attrib(map) {
      return Array.from(map.values()).map(function (v) {
        return { name: v.name, amount: v.amount, count: v.count, pctOfTotal: totalSpent > 0 ? (v.amount / totalSpent) * 100 : 0 };
      }).sort(function (a, b) { return b.amount - a.amount; });
    }

    return {
      runwaySeries: runwaySeries, weeklySeries: weeklySeries, fundSeries: fundSeries, fundNames: fundNames,
      categoryShare: categoryShare, topExpenses: topExpenses,
      userAttribution: attrib(userMap), fundAttribution: attrib(fundMap),
      summary: {
        activeTxnCount: allActive.length,
        avgTxnSize: allActive.length ? totalSpent / allActive.length : 0,
        budgetedCategoryCount: budgetedCats.length,
        overCount: overCats.length, nearCount: nearCats.length,
        topCategory: categoryShare[0] || null,
        peakWeek: peakWeek, avgGapDays: avgGapDays,
        weekCount: weeklySeries.length
      }
    };
  }

  /**
   * Material analytics with Material Family rollups (extracted from "Family - Type").
   */
  function computeMaterials(state, analytics) {
    var active = activeOnly(state.expenses);
    var totalSpent = analytics.totalSpent;
    var map = new Map();

    (state.estimates || []).forEach(function (e) {
      if (!e.unit) return;
      map.set(e.category + "::" + e.subcategory, {
        key: e.category + "::" + e.subcategory,
        material: e.subcategory,
        family: extractFamily(e.subcategory),
        category: e.category,
        tier: e.tier,
        unit: e.unit,
        estQuantity: Number(e.estQuantity) || 0,
        plannedRate: Number(e.estRate) || 0,
        usesQtyRate: !!e.usesQtyRate,
        estCost: Number(e.estimated) || 0,
        cost: 0, qty: 0, qtyCost: 0, txns: 0, purchases: []
      });
    });

    active.slice().reverse().forEach(function (x) {
      var row = map.get(x.category + "::" + x.subcategory);
      if (!row) return;
      var amt = Number(x.amount) || 0;
      row.cost += amt;
      row.txns += 1;
      var q = Number(x.quantity) || 0;
      if (q > 0) {
        row.qty += q;
        row.qtyCost += amt;
        row.purchases.push({ date: x.date, qty: q, amount: amt, rate: amt / q });
      }
    });

    var rows = Array.from(map.values()).map(function (r) {
      r.purchases.sort(function (a, b) { return a.date.localeCompare(b.date); });
      var first = r.purchases[0], last = r.purchases[r.purchases.length - 1];
      r.avgRate = r.qty > 0 ? r.qtyCost / r.qty : 0;
      r.lastRate = last ? last.rate : 0;
      r.firstRate = first ? first.rate : 0;
      r.rateChangePct = first && first.rate > 0 && r.purchases.length > 1
        ? ((last.rate - first.rate) / first.rate) * 100 : null;
      r.qtyPct = r.estQuantity > 0 ? (r.qty / r.estQuantity) * 100 : null;
      r.sharePct = totalSpent > 0 ? (r.cost / totalSpent) * 100 : 0;
      r.overPlanQty = r.estQuantity > 0 && r.qty > r.estQuantity;
      r.overPlannedRate = r.plannedRate > 0 && r.avgRate > r.plannedRate;
      return r;
    });

    var spending = rows.filter(function (r) { return r.cost > 0; })
      .sort(function (a, b) { return b.cost - a.cost; });

    // Material Family rollup (e.g., all "Steel - *" combined, all "Cement - *" combined)
    var famMap = new Map();
    rows.forEach(function (r) {
      if (!famMap.has(r.family)) {
        famMap.set(r.family, {
          family: r.family, units: {}, categories: {}, typeCount: 0, purchasedTypeCount: 0,
          estCost: 0, cost: 0, estQtySum: 0, qtySum: 0, qtyCostSum: 0
        });
      }
      var f = famMap.get(r.family);
      f.units[r.unit] = true;
      f.categories[r.category] = true;
      f.typeCount += 1;
      if (r.cost > 0) f.purchasedTypeCount += 1;
      f.estCost += r.estCost;
      f.cost += r.cost;
      f.estQtySum += r.estQuantity;
      f.qtySum += r.qty;
      f.qtyCostSum += r.qtyCost;
    });

    var byFamily = Array.from(famMap.values()).map(function (f) {
      var unitList = Object.keys(f.units);
      var uniformUnit = unitList.length === 1 ? unitList[0] : "";
      var totalQty = uniformUnit ? f.qtySum : null;
      var totalEstQty = uniformUnit ? f.estQtySum : null;
      var avgRate = (uniformUnit && f.qtySum > 0) ? (f.qtyCostSum / f.qtySum) : 0;

      return {
        family: f.family,
        categories: Object.keys(f.categories),
        uniformUnit: uniformUnit,
        typeCount: f.typeCount,
        purchasedTypeCount: f.purchasedTypeCount,
        estCost: f.estCost,
        cost: f.cost,
        estQty: totalEstQty,
        qty: totalQty,
        avgRate: avgRate,
        sharePct: totalSpent > 0 ? (f.cost / totalSpent) * 100 : 0
      };
    }).sort(function (a, b) { return b.cost - a.cost || b.estCost - a.estCost || a.family.localeCompare(b.family); });

    var catMap = new Map();
    rows.forEach(function (r) {
      if (r.cost <= 0) return;
      if (!catMap.has(r.category)) catMap.set(r.category, { category: r.category, cost: 0, count: 0 });
      var c = catMap.get(r.category);
      c.cost += r.cost; c.count += 1;
    });
    var byCategory = Array.from(catMap.values()).sort(function (a, b) { return b.cost - a.cost; });

    var materialSpend = rows.reduce(function (s, r) { return s + r.cost; }, 0);
    return {
      rows: rows,
      spending: spending,
      byFamily: byFamily,
      byCategory: byCategory,
      summary: {
        materialCount: rows.length,
        purchasedCount: spending.length,
        familyCount: byFamily.length,
        materialSpend: materialSpend,
        materialSharePct: totalSpent > 0 ? (materialSpend / totalSpent) * 100 : 0,
        topMaterial: spending[0] || null,
        topFamily: byFamily.find(function (f) { return f.cost > 0; }) || null,
        overQtyCount: rows.filter(function (r) { return r.overPlanQty; }).length,
        overRateCount: rows.filter(function (r) { return r.overPlannedRate; }).length
      }
    };
  }

  function computeFundMetrics(funds, expenses, analytics) {
    var active = activeOnly(expenses);
    var totalLimit = (funds || []).reduce(function (s, f) { return s + (Number(f.sanctionedLimit) || 0); }, 0);
    var remainingNeed = analytics ? analytics.remainingForecastCost : 0;
    return (funds || []).map(function (f) {
      var limit = Number(f.sanctionedLimit) || 0;
      var drawn = active.filter(function (x) { return x.fundSource === f.fundName; })
        .reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0);
      var share = totalLimit > 0 ? limit / totalLimit : 0;
      return {
        fundName: f.fundName, notes: f.notes || "", sanctionedLimit: limit, drawn: drawn,
        remaining: limit - drawn,
        pct: limit > 0 ? (drawn / limit) * 100 : (drawn > 0 ? 100 : 0),
        forecastNeed: remainingNeed * share
      };
    });
  }

  function filterExpenses(expenses, filters) {
    var search = (filters.search || "").trim().toLowerCase();
    var showVoid = Boolean(filters.showVoid);
    var rows = (expenses || []).filter(function (x) {
      if (!showVoid && x.status === "VOID") return false;
      if (filters.category && x.category !== filters.category) return false;
      if (filters.subcategory && x.subcategory !== filters.subcategory) return false;
      if (filters.fundSource && x.fundSource !== filters.fundSource) return false;
      if (filters.loggedBy && x.loggedBy !== filters.loggedBy) return false;
      if (filters.fromDate && x.date && x.date < filters.fromDate) return false;
      if (filters.toDate && x.date && x.date > filters.toDate) return false;
      if (search) {
        var hay = (x.description + " " + x.category + " " + x.subcategory).toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });
    var activeRows = rows.filter(function (x) { return x.status !== "VOID"; });
    return {
      rows: rows, activeCount: activeRows.length, totalCount: rows.length,
      activeTotal: activeRows.reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0)
    };
  }

  function getBudgetStatus(estimated, actual, warningThresholdPct) {
    var warnPct = Number(warningThresholdPct) || 85;
    if (estimated === 0 && actual > 0) return { label: "UNBUDGETED", badgeClass: "badge-warn" };
    if (estimated === 0) return { label: "NO BUDGET", badgeClass: "badge-muted" };
    if (actual > estimated) return { label: "OVER BUDGET", badgeClass: "badge-danger" };
    if ((actual / estimated) * 100 >= warnPct) return { label: "NEAR LIMIT", badgeClass: "badge-warn" };
    return { label: "UNDER BUDGET", badgeClass: "badge-success" };
  }

  return {
    extractFamily: extractFamily,
    buildTaxonomy: buildTaxonomy,
    computeAnalytics: computeAnalytics,
    computeTrends: computeTrends,
    computeMaterials: computeMaterials,
    computeFundMetrics: computeFundMetrics,
    filterExpenses: filterExpenses,
    getBudgetStatus: getBudgetStatus
  };
})();