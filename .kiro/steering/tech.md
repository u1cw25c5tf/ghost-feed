# Tech
- Plain HTML, CSS and vanilla JavaScript (ES modules). No build step, no npm dependencies, no frameworks, no CDN.
- Static hosting only (GitHub Pages from repo root).
- Feeds: rss2json first, CORS proxy + in-browser XML parse as fallback.
- Persistence: localStorage keys prefixed `ghostfeed:`. API keys stay in localStorage and go only to the user's configured base URL.
- Render untrusted content only via `js/sanitize.js`; use `textContent` for plain text.
- Keep every control keyboard reachable with a visible focus ring; respect `prefers-reduced-motion`.
- Check JS with `node --check` and test pure modules in Node; serve locally with `python3 -m http.server`.
