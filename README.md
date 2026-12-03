# 👻 Ghost Feed

A spooky-retro revival of Google Reader. Three panes, keyboard shortcuts, a misty dark theme, and a little ghost that summarizes your articles. It's plain HTML, CSS and vanilla JS. There's no backend, no build step and no framework.

## What it does

- **Classic three-pane layout**: feeds on the left, articles in the middle (unread first), the article on the right.
- **Add any RSS/Atom feed.** Feeds live in your browser's localStorage. Hacker News and Ars Technica come preloaded so it isn't empty on day one.
- **Read and star things.** Unread counts per feed, plus a Starred view. All of it persists locally.
- **Ghost notes**: a 2-3 sentence extractive summary made right in your browser. If you'd like better summaries, plug in your own OpenAI-compatible API key, base URL and model in the settings. They're saved only in localStorage and only ever sent to the base URL you set.
- **Loading and error states** that actually tell you what went wrong, with a retry button.
- **Keyboard friendly**: `j`/`k` move, `s` star, `m` read/unread, `o` open original, `r` refresh, `?` for help.
- **Responsive and accessible**: single-column on phones, visible focus rings, AA contrast, and `prefers-reduced-motion` respected.
- **Zero external dependencies.** No CDNs, no CSS or JS frameworks.

### How feeds are fetched

Browsers can't read most feeds directly because of CORS. Ghost Feed asks the public [rss2json](https://rss2json.com) endpoint first. If that fails, it tries a public CORS proxy and parses the XML itself. If both fail, you get an error banner and any cached articles stay visible. Public free endpoints have rate limits, so the odd failure is expected.

## Run it locally

Any static server works:

```bash
python3 -m http.server 8000
# or
npx serve .
```

Then open http://localhost:8000. (Opening `index.html` straight from disk won't work because it uses ES modules.)

## Deploy to GitHub Pages

The workflow in `.github/workflows/pages.yml` publishes the site on every push to `main`.

1. In the repo go to **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow copies `index.html`, `css/` and `js/` and deploys them.

Everything uses relative paths, so it works under `https://<user>.github.io/ghost-feed/`.

## Privacy

Your feeds, read/starred state and optional API key never leave your browser, except that feed URLs go to the fetch endpoints above, and article text goes to *your* configured model API if you set one up. Note that an API key kept in localStorage is readable by anything running on the same origin, so use a restricted key.

## How Kiro was used

This project was built with [Kiro](https://kiro.dev).

- **Spec mode**: the feature began as a spec in `.kiro/specs/ghost-feed/`: `requirements.md` (user stories with acceptance criteria), `design.md` (architecture, data model, fetch flow, security) and `tasks.md` (the checklist that was implemented step by step).
- **Steering**: `.kiro/steering/` holds `product.md`, `tech.md` and `structure.md`. They keep Kiro on the "no frameworks, no build, localStorage only" rails and tell it where things go.
- **Hooks**: `.kiro/hooks/syntax-check.json` is an agent hook that fires when a `.js` file is saved. It asks Kiro to run `node --check` and confirm there are no CDN imports, no API-key logging and no unsanitized HTML.

## Project layout

```
index.html   css/style.css   js/{app,feeds,ghost,sanitize,storage}.js
.kiro/       specs, steering, hooks
.github/workflows/pages.yml
```

## License

[MIT](LICENSE)
