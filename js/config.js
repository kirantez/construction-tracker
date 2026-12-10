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
    STATE_CACHE: "construction_tracker_state_cache_v1"
  },

  DEFAULT_PROJECT_CONFIG: {
    projectTitle: "Construction Financial Tracker",
    projectSubtitle: "Connecting to Google Sheets...",
    currencyCode: "INR",
    currencyLocale: "en-IN",
    totalArea: 0,
    areaUnit: "SFT",
    areaBreakdown: "",
    users: [],
    warningThresholdPct: 85
  }
};