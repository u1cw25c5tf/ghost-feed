# Design: Ghost Feed

## Architecture
Single page, no build. ES modules loaded by `index.html` via `<script type="module">`.

```
index.html          markup shell, three panes, dialogs
css/style.css       haunted retro theme
js/storage.js       localStorage wrapper (feeds, state, settings, cache)
js/feeds.js         fetching: rss2json, XML proxy fallback, parser
js/sanitize.js      allow-list HTML sanitizer (DOMParser based)
js/ghost.js         extractive summarizer + optional OpenAI-compatible call
js/app.js           state, rendering, events, keyboard
data/demo-feeds.json  offline snapshot for the two demo feeds
```

## Data model (localStorage, prefix `ghostfeed:`)
- `feeds`: `[{id, url, title}]`
- `state`: `{ [itemId]: {read: bool, starred: bool} }` plus a stored copy of starred items in `starred_items` so the Starred view survives feed refresh.
- `cache`: `{ [feedId]: {fetchedAt, items:[{id, title, link, date, content, author}]} }`
- `settings`: `{apiKey, baseUrl, model}`

Item id = feed id + `|` + (guid or link).

## Fetch flow (route chain)
`js/feeds.js` exports `ROUTES`, an ordered list of `{name, prefix, kind}`:

| # | name | prefix | kind |
|---|------|--------|------|
| 1 | rss2json | `https://api.rss2json.com/v1/api.json?rss_url=` | json |
| 2 | allorigins | `https://api.allorigins.win/raw?url=` | xml |
| 3 | codetabs | `https://api.codetabs.com/v1/proxy?quest=` | xml |
| 4 | corsproxy.io | `https://corsproxy.io/?url=` | xml |
| 5 | cors.lol | `https://api.cors.lol/?url=` | xml |

`fetchFeed(url, {onAttempt})` walks the list. Each attempt has its own 20 s `AbortController` timeout, reported as "timed out after 20s" instead of the browser's "signal is aborted without reason". Any thrown error, non-2xx status, JSON with `status !== "ok"`, XML parse error, or zero items is recorded as `{route, error}`, and the chain moves on. On success it returns `{title, items, route, attempts}`. If every route fails it throws an Error carrying `attempts`.

## Fallbacks and cache
`app.js` keeps `S.status[feedId] = {state, route, step, attempts, at}` with states `loading | ok | cached | snapshot | error`, and renders one status line per feed.

1. **Fresh cache** (under 5 min, on load): render from localStorage, no network, status "from local cache, fetched via X".
2. **Fetch succeeds**: store `{fetchedAt, route, items}` in `cache`, status "fetched via X", listing any failed routes before it.
3. **All routes fail, cache exists**: keep cached items, status "Showing cached copy from <age>".
4. **All routes fail, demo feed, no cache**: render `data/demo-feeds.json` items, status "Showing the offline demo snapshot instead".
5. **Otherwise**: error line with every route's reason and a Retry button.

The snapshot is loaded with `new URL('../data/demo-feeds.json', import.meta.url)`, so it resolves under `/ghost-feed/`. On a first visit to a demo feed it is shown as a placeholder while the chain runs, which can take up to 5 × 20 s. Snapshot entries are tagged `source: 'snapshot'` and `persistCache()` filters them out, so they never overwrite or pose as real cached data. Concurrent loads of one feed are de-duplicated with an in-flight map. The Pages workflow copies `data/` into the published artifact.

## Ghost note
Extractive: strip HTML, split sentences, score by word frequency (stop words removed) with a mild position boost, pick top 3 (min 2 when available), return in original order. With settings present, POST `{baseUrl}/chat/completions` with Bearer key; on failure fall back and show a note.

## Security
Sanitizer removes everything outside an allow-list of tags/attributes, forces `rel="noopener noreferrer"` and `target="_blank"` on links, allows only http/https/mailto URLs. UI text uses `textContent`. API key is never logged or sent elsewhere.

## UI
Left: brand, add-feed form, All items, Starred, feeds with unread badges, settings button. Middle: toolbar (refresh, mark all read, filter), list of items. Right: title, meta, ghost note, sanitized body, actions. Under 800px, panes switch via a `data-view` attribute.
