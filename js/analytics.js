/**
 * Financial Analytics Engine (Pure Calculations)
 * Includes Total Funds tracking, Dual Completion Confidence Scores (excluding 0-estimate placeholders),
 * Cumulative Spend Runway, Top Cost Drivers, and Attribution breakdowns.
 */
window.TrackerAnalytics = (function () {
  function buildTaxonomy(estimates) {
    var catMap = new Map();

    (estimates || []).forEach(function (item) {
      if (!item.category) return;
      if (!catMap.has(item.category)) {
        catMap.set(item.category, {
          category: item.category,
          hasPrimary: false,
          hasSecondary: false,
          subcategories: []
        });
      }

      var entry = catMap.get(item.category);
      if (item.tier === "Secondary") {
        entry.hasSecondary = true;
      } else {
        entry.hasPrimary = true;
      }

      if (item.subcategory && !entry.subcategories.some(function (s) { return s.name === item.subcategory; })) {
        entry.subcategories.push({
          name: item.subcategory,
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

      return {
        category: c.category,
        tierScope: tierScope,
        subcategories: c.subcategories
      };
    });
  }

  function computeAnalytics(state) {
    var estimates = state.estimates || [];
    var expenses = state.expenses || [];
    var funds = state.funds || [];

    var activeExpenses = expenses.filter(function (x) {
      return x.status !== "VOID";
    });

    var catStats = new Map();
    var itemTierMap = new Map();
    var subActuals = new Map();

    var primaryEst = 0;
    var secondaryEst = 0;

    estimates.forEach(function (item) {
      var estAmt = Number(item.estimated) || 0;
      var tier = item.tier === "Secondary" ? "Secondary" : "Primary";

      if (!catStats.has(item.category)) {
        catStats.set(item.category, {
          category: item.category,
          hasPrimary: false,
          hasSecondary: false,
          primaryEst: 0,
          primaryActual: 0,
          secondaryEst: 0,
          secondaryActual: 0,
          estimated: 0,
          actual: 0
        });
      }

      var cat = catStats.get(item.category);
      if (tier === "Secondary") {
        cat.hasSecondary = true;
        cat.secondaryEst += estAmt;
        secondaryEst += estAmt;
      } else {
        cat.hasPrimary = true;
        cat.primaryEst += estAmt;
        primaryEst += estAmt;
      }
      cat.estimated += estAmt;

      if (item.subcategory) {
        itemTierMap.set(item.category + "::" + item.subcategory, tier);
      }
    });

    var primarySpent = 0;
    var secondarySpent = 0;
    var unplannedSpent = 0;

    activeExpenses.forEach(function (exp) {
      var amt = Number(exp.amount) || 0;
      var catName = exp.category || "Uncategorized";
      var subName = exp.subcategory || (window.APP_CONFIG && window.APP_CONFIG.OTHER_SUBCATEGORY) || "Other / Unplanned";

      if (!catStats.has(catName)) {
        catStats.set(catName, {
          category: catName,
          hasPrimary: true,
          hasSecondary: false,
          primaryEst: 0,
          primaryActual: 0,
          secondaryEst: 0,
          secondaryActual: 0,
          estimated: 0,
          actual: 0
        });
      }
      var catObj = catStats.get(catName);
      catObj.actual += amt;

      var itemKey = catName + "::" + subName;
      subActuals.set(itemKey, (subActuals.get(itemKey) || 0) + amt);

      var matchedTier = itemTierMap.get(itemKey);
      if (matchedTier === "Primary") {
        primarySpent += amt;
        catObj.primaryActual += amt;
      } else if (matchedTier === "Secondary") {
        secondarySpent += amt;
        catObj.secondaryActual += amt;
      } else {
        unplannedSpent += amt;
      }
    });

    var categories = Array.from(catStats.values()).map(function (c) {
      var tierScope = "Primary";
      if (c.hasPrimary && c.hasSecondary) tierScope = "Mixed";
      else if (c.hasSecondary) tierScope = "Secondary";

      var variance = c.estimated - c.actual;
      var pct = c.estimated > 0 ? (c.actual / c.estimated) * 100 : (c.actual > 0 ? 100 : 0);

      return {
        category: c.category,
        tierScope: tierScope,
        primaryEst: c.primaryEst,
        primaryActual: c.primaryActual,
        secondaryEst: c.secondaryEst,
        secondaryActual: c.secondaryActual,
        estimated: c.estimated,
        actual: c.actual,
        variance: variance,
        pct: pct
      };
    });

    var activeCategories = categories.filter(function (c) {
      return c.estimated > 0 || c.actual > 0;
    });

    var totalEst = primaryEst + secondaryEst;
    var totalSpent = primarySpent + secondarySpent + unplannedSpent;
    var totalVariance = totalEst - totalSpent;
    var primaryVariance = primaryEst - primarySpent;
    var secondaryVariance = secondaryEst - secondarySpent;

    var totalFunds = funds.reduce(function (sum, f) {
      return sum + (Number(f.sanctionedLimit) || 0);
    }, 0);
    var remainingFunds = totalFunds - totalSpent;
    var fundsUsedPct = totalFunds > 0 ? (totalSpent / totalFunds) * 100 : 0;
    var fundingSurplusVsEst = totalFunds - totalEst;

    // Dual-Tier Protection Evaluation
    var secondaryOverage = Math.max(0, secondarySpent - secondaryEst);
    var neededForPrimary = Math.max(0, primaryEst - primarySpent);
    var availableCapital = totalFunds > 0 ? remainingFunds : totalVariance;

    var tierAlert = null;
    if (secondaryOverage > 0 && neededForPrimary > availableCapital) {
      tierAlert = {
        type: "TIER_BREACH",
        secondaryOverage: secondaryOverage,
        neededForPrimary: neededForPrimary
      };
    } else if (primaryEst > 0 && primaryVariance < 0) {
      tierAlert = {
        type: "PRIMARY_OVERRUN",
        overage: Math.abs(primaryVariance)
      };
    }

    var baseAnalytics = {
      categories: categories,
      activeCategories: activeCategories,
      subActuals: subActuals,
      totalEst: totalEst,
      totalSpent: totalSpent,
      totalVariance: totalVariance,
      primaryEst: primaryEst,
      primarySpent: primarySpent,
      primaryVariance: primaryVariance,
      secondaryEst: secondaryEst,
      secondarySpent: secondarySpent,
      secondaryVariance: secondaryVariance,
      unplannedSpent: unplannedSpent,
      totalFunds: totalFunds,
      remainingFunds: remainingFunds,
      fundsUsedPct: fundsUsedPct,
      fundingSurplusVsEst: fundingSurplusVsEst,
      tierAlert: tierAlert
    };

    baseAnalytics.confidence = computeConfidenceScores(state, baseAnalytics);
    return baseAnalytics;
  }

  /**
   * Computes objective 0-100% Completion Confidence Scores for both:
   * 1. Primary (Mandatory) scope
   * 2. Full Scope (Primary + Secondary)
   * Automatically excludes 0-estimate placeholder items/categories.
   */
  function computeConfidenceScores(state, a) {
    var warnPct = (state.config && Number(state.config.warningThresholdPct)) || 85;

    function scoreScope(scopeName, scopeEst, scopeSpent, budgetedRows) {
      var remainingNeeded = Math.max(0, scopeEst - scopeSpent);

      // 1. Fund Coverage (40 pts)
      var fundScore = 22;
      var fundDetail = "Set Fund_Sources limits to score cash coverage";
      if (a.totalFunds > 0) {
        if (a.remainingFunds < 0) {
          fundScore = 0;
          fundDetail = "Funds exhausted (" + Math.abs(Math.round(a.fundsUsedPct)) + "% drawn)";
        } else if (remainingNeeded <= 0) {
          fundScore = 40;
          fundDetail = "Remaining funds fully cover scope";
        } else {
          var ratio = a.remainingFunds / remainingNeeded;
          if (ratio >= 1.10) {
            fundScore = 40;
          } else if (ratio >= 1.0) {
            fundScore = Math.round(34 + ((ratio - 1.0) / 0.10) * 6);
          } else {
            fundScore = Math.max(0, Math.round(34 * ratio));
          }
          fundDetail = "Remaining funds cover " + Math.round(ratio * 100) + "% of remaining est.";
        }
      }

      // 2. Budget Headroom (25 pts)
      var headroomScore = 18;
      var headroomDetail = "No baseline estimates entered yet";
      if (scopeEst > 0) {
        if (scopeSpent <= scopeEst) {
          headroomScore = 25;
          headroomDetail = "Within " + scopeName + " estimate";
        } else {
          var overrunPct = ((scopeSpent - scopeEst) / scopeEst) * 100;
          headroomScore = Math.max(0, Math.round(25 - overrunPct * 1.25));
          headroomDetail = "Over baseline by " + overrunPct.toFixed(1) + "%";
        }
      }

      // 3. Category Adherence (20 pts) - excludes 0-estimate placeholders
      var adherenceScore = 15;
      var adherenceDetail = "No budgeted categories to evaluate";
      if (budgetedRows.length > 0) {
        var overCount = 0;
        var nearCount = 0;
        budgetedRows.forEach(function (r) {
          var pct = r.est > 0 ? (r.act / r.est) * 100 : 0;
          if (r.act > r.est) overCount += 1;
          else if (pct >= warnPct) nearCount += 1;
        });
        var penalty = (overCount + nearCount * 0.35) / budgetedRows.length;
        adherenceScore = Math.max(0, Math.round(20 * (1 - Math.min(1, penalty))));
        adherenceDetail = overCount + " over budget, " + nearCount + " near limit (of " + budgetedRows.length + ")";
      }

      // 4. Unplanned Control (15 pts)
      var unplannedPct = a.totalSpent > 0 ? (a.unplannedSpent / a.totalSpent) * 100 : 0;
      var unplannedScore = Math.max(0, Math.round(15 - unplannedPct * 0.5));
      var unplannedDetail = unplannedPct.toFixed(1) + "% unbudgeted/unplanned spend";

      var totalScore = Math.max(0, Math.min(100, fundScore + headroomScore + adherenceScore + unplannedScore));
      var rating = "At Risk";
      var badgeClass = "badge-danger";
      if (totalScore >= 75) {
        rating = "High";
        badgeClass = "badge-success";
      } else if (totalScore >= 50) {
        rating = "Moderate";
        badgeClass = "badge-warn";
      }

      return {
        score: totalScore,
        rating: rating,
        badgeClass: badgeClass,
        remainingNeeded: remainingNeeded,
        factors: [
          { label: "Fund Coverage", score: fundScore, max: 40, detail: fundDetail },
          { label: "Budget Headroom", score: headroomScore, max: 25, detail: headroomDetail },
          { label: "Category Adherence", score: adherenceScore, max: 20, detail: adherenceDetail },
          { label: "Unplanned Control", score: unplannedScore, max: 15, detail: unplannedDetail }
        ]
      };
    }

    var primaryBudgetedCats = a.categories
      .filter(function (c) { return c.primaryEst > 0; })
      .map(function (c) { return { est: c.primaryEst, act: c.primaryActual }; });

    var fullBudgetedCats = a.categories
      .filter(function (c) { return c.estimated > 0; })
      .map(function (c) { return { est: c.estimated, act: c.actual }; });

    var primary = scoreScope("Primary", a.primaryEst, a.primarySpent, primaryBudgetedCats);
    var full = scoreScope("Full Build", a.totalEst, a.totalSpent, fullBudgetedCats);

    return { primary: primary, full: full };
  }

  function computeTrends(state, analytics) {
    var activeExpenses = (state.expenses || []).filter(function (x) {
      return x.status !== "VOID";
    });

    var dateMap = new Map();
    var userMap = new Map();
    var fundMap = new Map();

    ((state.config && state.config.users) || []).forEach(function (u) {
      userMap.set(u, { name: u, amount: 0, count: 0 });
    });
    (state.funds || []).forEach(function (f) {
      fundMap.set(f.fundName, { name: f.fundName, amount: 0, count: 0, limit: Number(f.sanctionedLimit) || 0 });
    });

    activeExpenses.forEach(function (exp) {
      var amt = Number(exp.amount) || 0;
      var dateKey = exp.date && /^\d{4}-\d{2}-\d{2}/.test(exp.date) ? exp.date.slice(0, 10) : "Unknown";

      if (!dateMap.has(dateKey)) {
        dateMap.set(dateKey, { date: dateKey, spend: 0, count: 0 });
      }
      var dEntry = dateMap.get(dateKey);
      dEntry.spend += amt;
      dEntry.count += 1;

      var uName = exp.loggedBy || "Unassigned";
      if (!userMap.has(uName)) userMap.set(uName, { name: uName, amount: 0, count: 0 });
      userMap.get(uName).amount += amt;
      userMap.get(uName).count += 1;

      var fName = exp.fundSource || "Unassigned";
      if (!fundMap.has(fName)) fundMap.set(fName, { name: fName, amount: 0, count: 0, limit: 0 });
      fundMap.get(fName).amount += amt;
      fundMap.get(fName).count += 1;
    });

    var sortedDates = Array.from(dateMap.values()).sort(function (a, b) {
      if (a.date === "Unknown") return 1;
      if (b.date === "Unknown") return -1;
      return a.date.localeCompare(b.date);
    });

    var running = 0;
    var runwaySeries = sortedDates.map(function (d) {
      running += d.spend;
      return {
        date: d.date,
        label: formatShortDate(d.date),
        spend: d.spend,
        cumulative: running,
        count: d.count
      };
    });

    var totalSpent = analytics ? analytics.totalSpent : running;
    var avgTxnSize = activeExpenses.length > 0 ? totalSpent / activeExpenses.length : 0;

    var topExpenses = activeExpenses
      .slice()
      .sort(function (a, b) { return (Number(b.amount) || 0) - (Number(a.amount) || 0); })
      .slice(0, 5);

    var topCostDrivers = (analytics.categories || [])
      .filter(function (c) { return c.actual > 0; })
      .slice()
      .sort(function (a, b) { return b.actual - a.actual; })
      .slice(0, 5)
      .map(function (c) {
        return {
          category: c.category,
          tierScope: c.tierScope,
          estimated: c.estimated,
          actual: c.actual,
          variance: c.variance,
          sharePct: totalSpent > 0 ? (c.actual / totalSpent) * 100 : 0
        };
      });

    var budgetedCats = (analytics.categories || []).filter(function (c) { return c.estimated > 0; });
    var overBudgetCats = budgetedCats.filter(function (c) { return c.actual > c.estimated; });

    var userAttribution = Array.from(userMap.values())
      .map(function (u) {
        return {
          name: u.name,
          amount: u.amount,
          count: u.count,
          pctOfTotal: totalSpent > 0 ? (u.amount / totalSpent) * 100 : 0
        };
      })
      .sort(function (a, b) { return b.amount - a.amount; });

    var fundAttribution = Array.from(fundMap.values())
      .map(function (f) {
        return {
          name: f.name,
          amount: f.amount,
          count: f.count,
          limit: f.limit,
          pctOfTotal: totalSpent > 0 ? (f.amount / totalSpent) * 100 : 0
        };
      })
      .sort(function (a, b) { return b.amount - a.amount; });

    return {
      runwaySeries: runwaySeries,
      topCostDrivers: topCostDrivers,
      topExpenses: topExpenses,
      userAttribution: userAttribution,
      fundAttribution: fundAttribution,
      summary: {
        activeTxnCount: activeExpenses.length,
        avgTxnSize: avgTxnSize,
        budgetedCategoryCount: budgetedCats.length,
        overBudgetCategoryCount: overBudgetCats.length,
        topCategory: topCostDrivers.length > 0 ? topCostDrivers[0] : null,
        largestExpense: topExpenses.length > 0 ? topExpenses[0] : null
      }
    };
  }

  function formatShortDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "Unknown";
    var parts = iso.split("-");
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var mIdx = parseInt(parts[1], 10) - 1;
    return parseInt(parts[2], 10) + " " + (months[mIdx] || parts[1]);
  }

  function computeFundMetrics(funds, expenses) {
    var activeExpenses = (expenses || []).filter(function (x) {
      return x.status !== "VOID";
    });

    return (funds || []).map(function (f) {
      var limit = Number(f.sanctionedLimit) || 0;
      var drawn = activeExpenses
        .filter(function (x) { return x.fundSource === f.fundName; })
        .reduce(function (sum, x) { return sum + (Number(x.amount) || 0); }, 0);
      var remaining = limit - drawn;
      var pct = limit > 0 ? (drawn / limit) * 100 : (drawn > 0 ? 100 : 0);

      return {
        fundName: f.fundName,
        notes: f.notes || "",
        sanctionedLimit: limit,
        drawn: drawn,
        remaining: remaining,
        pct: pct
      };
    });
  }

  function filterExpenses(expenses, filters) {
    var search = (filters.search || "").trim().toLowerCase();
    var category = filters.category || "";
    var subcategory = filters.subcategory || "";
    var fundSource = filters.fundSource || "";
    var loggedBy = filters.loggedBy || "";
    var fromDate = filters.fromDate || "";
    var toDate = filters.toDate || "";
    var showVoid = Boolean(filters.showVoid);

    var rows = (expenses || []).filter(function (x) {
      if (!showVoid && x.status === "VOID") return false;
      if (category && x.category !== category) return false;
      if (subcategory && x.subcategory !== subcategory) return false;
      if (fundSource && x.fundSource !== fundSource) return false;
      if (loggedBy && x.loggedBy !== loggedBy) return false;
      if (fromDate && x.date && x.date < fromDate) return false;
      if (toDate && x.date && x.date > toDate) return false;
      if (search) {
        var hay = (x.description + " " + x.category + " " + x.subcategory).toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    var activeRows = rows.filter(function (x) { return x.status !== "VOID"; });
    var activeTotal = activeRows.reduce(function (sum, x) {
      return sum + (Number(x.amount) || 0);
    }, 0);

    return {
      rows: rows,
      activeCount: activeRows.length,
      totalCount: rows.length,
      activeTotal: activeTotal
    };
  }

  function getBudgetStatus(estimated, actual, warningThresholdPct) {
    var warnPct = Number(warningThresholdPct) || 85;
    if (estimated === 0 && actual > 0) {
      return { label: "UNBUDGETED", badgeClass: "badge-warn" };
    }
    if (actual > estimated) {
      return { label: "OVER BUDGET", badgeClass: "badge-danger" };
    }
    var pct = estimated > 0 ? (actual / estimated) * 100 : 0;
    if (pct >= warnPct) {
      return { label: "NEAR LIMIT", badgeClass: "badge-warn" };
    }
    return { label: "UNDER BUDGET", badgeClass: "badge-success" };
  }

  return {
    buildTaxonomy: buildTaxonomy,
    computeAnalytics: computeAnalytics,
    computeTrends: computeTrends,
    computeFundMetrics: computeFundMetrics,
    filterExpenses: filterExpenses,
    getBudgetStatus: getBudgetStatus
  };
})();