/**
 * Application Configuration & Constants
 * All project-specific metadata, users, categories, and limits are loaded
 * dynamically from Google Sheets via the Apps Script API.
 */
window.APP_CONFIG = {
  // Paste your deployed Google Apps Script Web App (/exec) URL here:
  API_URL: "https://script.google.com/macros/s/AKfycbyh269BlZ4MppW0kyQVxKXtdwsrNkuGSot0fUihafNB_wQV5fGMQU1y6jpIU9gfbBb7dg/exec",

  // Automatically appended to every Category's Subcategory dropdown
  OTHER_SUBCATEGORY: "Other / Unplanned",

  STORAGE_KEYS: {
    PREFERRED_USER: "construction_tracker_preferred_user",
    STATE_CACHE: "construction_tracker_state_cache_v1",
    THEME: "construction_tracker_theme",
    ADMIN_PIN: "construction_tracker_admin_pin"
  },

  // Palette used for category dots and chart series (works in light and dark)
  PALETTE: [
    "#3b82f6", "#6366f1", "#0ea5e9", "#14b8a6", "#22c55e", "#eab308",
    "#f97316", "#ef4444", "#ec4899", "#a855f7", "#64748b", "#84cc16", "#06b6d4"
  ],


  DEFAULT_PROJECT_CONFIG: {
    projectTitle: "Construction Financial Tracker",
    projectSubtitle: "Connecting to Google Sheets...",
    currencyCode: "INR",
    currencyLocale: "en-IN",
    totalArea: 0,
    areaUnit: "SFT",
    areaBreakdown: "",
    users: [],
    units: [],
    warningThresholdPct: 85
  }
};