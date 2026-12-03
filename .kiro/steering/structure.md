# Structure
```
index.html        app shell
css/style.css     theme
js/storage.js     localStorage wrapper
js/feeds.js       fetch + parse
js/sanitize.js    HTML sanitizer
js/ghost.js       summarizer + LLM call
js/app.js         UI and state
data/demo-feeds.json  offline demo snapshot for the preloaded feeds
.kiro/specs/ghost-feed/   requirements, design, tasks
.kiro/steering/           these docs
.kiro/hooks/              agent hooks
.github/workflows/pages.yml  Pages deploy
```
Pure logic (parsing, sanitizing, summarizing) must not touch the DOM globals at import time so it can be tested in Node where possible.
