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
```

## Data model (localStorage, prefix `ghostfeed:`)
- `feeds`: `[{id, url, title}]`
- `state`: `{ [itemId]: {read: bool, starred: bool} }` plus a stored copy of starred items in `starred_items` so the Starred view survives feed refresh.
- `cache`: `{ [feedId]: {fetchedAt, items:[{id, title, link, date, content, author}]} }`
- `settings`: `{apiKey, baseUrl, model}`

Item id = feed id + `|` + (guid or link).

## Fetch flow
1. `GET https://api.rss2json.com/api.json?rss_url=<url>`; accept `status === "ok"`.
2. Else `GET https://api.allorigins.win/raw?url=<url>`, parse XML with `DOMParser` (RSS `item`, Atom `entry`).
3. Else error: show message, keep cached items.
Each request has an 12s timeout via `AbortController`.

## Ghost note
Extractive: strip HTML, split sentences, score by word frequency (stop words removed) with a mild position boost, pick top 3 (min 2 when available), return in original order. With settings present, POST `{baseUrl}/chat/completions` with Bearer key; on failure fall back and show a note.

## Security
Sanitizer removes everything outside an allow-list of tags/attributes, forces `rel="noopener noreferrer"` and `target="_blank"` on links, allows only http/https/mailto URLs. UI text uses `textContent`. API key is never logged or sent elsewhere.

## UI
Left: brand, add-feed form, All items, Starred, feeds with unread badges, settings button. Middle: toolbar (refresh, mark all read, filter), list of items. Right: title, meta, ghost note, sanitized body, actions. Under 800px, panes switch via a `data-view` attribute.
