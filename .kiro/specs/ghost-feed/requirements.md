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
1. The app SHALL fetch feeds via the rss2json public endpoint (`api.rss2json.com/api.json?rss_url=`).
2. IF that fails THEN the app SHALL fall back to a second CORS proxy and parse the XML in-browser (RSS 2.0 and Atom).
3. IF everything fails THEN the app SHALL show a visible error with a retry action and use cached items if available.
4. WHILE fetching THEN a visible loading state SHALL be shown.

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
