# Requirements: Ghost Feed

## Introduction
Ghost Feed is a spooky-retro revival of Google Reader. It is a static, no-backend web app (HTML, CSS, vanilla JS) that runs from the repository root and deploys to GitHub Pages.

## Requirements

### R1: Static delivery
**User Story:** As a maintainer, I want a build-free static site so I can host it anywhere.
1. WHEN the repo root is served by any static server THEN the app SHALL load and work.
2. The app SHALL use no build step, no backend, no external CSS/JS frameworks and no CDN assets.

### R2: Three-pane layout
**User Story:** As a reader, I want the classic Reader layout.
1. The UI SHALL show a feed list (left), article list (middle) and article detail (right).
2. The article list SHALL show unread items before read items, newest first within each group.
3. WHEN the viewport is narrow THEN the panes SHALL collapse into a single-column flow with back navigation.

### R3: Feed management
**User Story:** As a reader, I want to add and remove feeds.
1. WHEN the user submits an RSS/Atom URL THEN the app SHALL validate it (http/https) and add the feed.
2. Feeds SHALL persist in localStorage.
3. WHEN first run THEN the app SHALL preload Hacker News (https://news.ycombinator.com/rss) and Ars Technica (https://feeds.arstechnica.com/arstechnica/index).
4. The user SHALL be able to remove a feed.

### R4: Fetching
**User Story:** As a reader on the deployed site, I want feeds to load even when some public proxies are down or slow.
1. The app SHALL try these routes in order: `https://api.rss2json.com/v1/api.json?rss_url=`, `https://api.allorigins.win/raw?url=`, `https://api.codetabs.com/v1/proxy?quest=`, `https://corsproxy.io/?url=`, `https://api.cors.lol/?url=`.
2. Each route SHALL have its own 20 second timeout.
3. IF a route has a network error, non-2xx status, timeout, or an unparseable or empty payload THEN the app SHALL move on to the next route, until every route has been attempted.
4. Proxy routes SHALL be parsed in-browser as RSS 2.0 or Atom XML.
5. WHILE fetching THEN the status line SHALL show the route being tried (for example "via codetabs (route 3/5)").
6. WHEN a fetch finishes THEN the status line SHALL say which route succeeded, or list each route with its failure reason, plus a Retry action.

### R4a: Offline demo snapshot
**User Story:** As a first-time visitor, I want to see articles and ghost notes even if every proxy is unreachable.
1. The repo SHALL bundle `data/demo-feeds.json` with about 8 items each for Hacker News and Ars Technica (title, url, author, published, summary).
2. IF every route fails for a preloaded demo feed and no cached copy exists THEN the app SHALL render the snapshot items and say in the status line that they came from the offline demo snapshot.
3. WHILE a demo feed with no cache is being fetched for the first time THEN the app MAY show the snapshot as a placeholder, replaced by live items on success.
4. The snapshot SHALL NOT be written to the localStorage cache, and feeds added by the user SHALL never use it.
5. The snapshot SHALL be loaded via a relative URL so it works under the `/ghost-feed/` subdirectory.

### R4b: Feed cache
1. WHEN a fetch succeeds THEN the app SHALL store the payload and the route that worked in localStorage.
2. WHEN the page reloads THEN cached items SHALL render immediately, before any network request.
3. IF every route fails and a cached copy exists THEN the app SHALL keep showing it and state its age in the status line.

### R5: Read and starred state
1. The user SHALL be able to mark items read/unread and star/unstar them.
2. State SHALL persist in localStorage.
3. Each feed SHALL show an unread count; a Starred view SHALL list all starred items.
4. Opening an item SHALL mark it read.

### R6: Ghost notes
1. For each article the app SHALL generate a 2-3 sentence extractive summary in the browser.
2. WHERE the user supplied an OpenAI-compatible API key, base URL and model THEN the app SHALL use them from the browser for the summary, falling back to the extractive one on error.
3. These settings SHALL be stored only in localStorage and sent only to the configured base URL.

### R7: Theme
1. The UI SHALL use a dark, misty, subtle-glow, monospace, ghost-accented theme.
2. Text contrast SHALL meet WCAG AA.
3. The UI SHALL respect `prefers-reduced-motion`.

### R8: Accessibility and keyboard
1. All actions SHALL be keyboard reachable with visible focus.
2. Shortcuts: `j`/`k` next/previous item, `s` star, `m` toggle read, `o` open original, `r` refresh, `?` help.
3. Untrusted article HTML SHALL be sanitized before rendering.
