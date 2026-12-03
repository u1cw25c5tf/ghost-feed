# Tech
- Plain HTML, CSS and vanilla JavaScript (ES modules). No build step, no npm dependencies, no frameworks, no CDN.
- Static hosting only (GitHub Pages from repo root).
- Feeds: the ordered route chain in `js/feeds.js` (`ROUTES`: rss2json v1, allorigins, codetabs, corsproxy.io, cors.lol), 20 s timeout per route, in-browser XML parsing for proxy routes. Add or reorder routes only there.
- Fallbacks: localStorage cache of the last successful payload, then `data/demo-feeds.json` for the two preloaded demo feeds only. The snapshot is never written to the cache.
- Fetch app assets with relative URLs (or `import.meta.url`) so the site works under `/ghost-feed/` on GitHub Pages. Anything new at the top level must also be copied in `.github/workflows/pages.yml`.
- Persistence: localStorage keys prefixed `ghostfeed:`. API keys stay in localStorage and go only to the user's configured base URL.
- Render untrusted content only via `js/sanitize.js`; use `textContent` for plain text.
- Keep every control keyboard reachable with a visible focus ring; respect `prefers-reduced-motion`.
- Check JS with `node --check` and test pure modules in Node; serve locally with `python3 -m http.server`.
