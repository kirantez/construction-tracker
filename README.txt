CONSTRUCTION TRACKER MOBILE SOURCE

1. Copy mobile.css, mobile.webmanifest, mobile-192.png, mobile-512.png,
   and js/mobile.js into your existing GitHub Pages project.
2. If you have not already installed the bootstrap, open js/app.js and paste
   mobile-bootstrap.js inside its first (function () {, directly before
   var state = {. Do not replace app.js or load the snippet as a separate script.
   If a mobile bootstrap is already there, replace that block, not the whole file.
3. Push to GitHub Pages. Open your existing index URL with ?view=mobile or
   ?view=desktop. A narrow touchscreen defaults to mobile without the parameter.
4. In Safari (iPhone) or Chrome (Android), open ?view=mobile and add it to
   your home screen using the browser menu. The menu wording varies.

Requires the existing desktop forms and the material-aware js/ui-forms.js
(syncQtyGroup and updateRateLine), plus the existing API and configuration.
No Apps Script changes. Online saves only. The mobile page does not queue writes.
Test an add and an edit on a non-production or test ledger before using live data.
