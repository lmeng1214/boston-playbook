# boston-playbook

Boston 2026 mobile-first trip playbook.

Live page: GitHub Pages from the `main` branch root.

- `index.html` is the app. It loads `./data.json`.
- `data.json` is the redacted plan. Booked stops link to private Drive docs.
- `.nojekyll` keeps Pages from running Jekyll.

Verify on iPhone 15 Pro size:

```
cd verify && npm install && npx playwright install chromium && node verify.mjs
```
