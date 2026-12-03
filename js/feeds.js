// Feed fetching through an ordered chain of CORS-friendly routes, plus RSS/Atom parsing.
// Each route gets its own timeout; any network error, non-2xx status, or
// unparseable/empty payload moves on to the next route.

export const TIMEOUT_MS = 20000;

export const ROUTES = [
  { name: 'rss2json', prefix: 'https://api.rss2json.com/v1/api.json?rss_url=', kind: 'json' },
  { name: 'allorigins', prefix: 'https://api.allorigins.win/raw?url=', kind: 'xml' },
  { name: 'codetabs', prefix: 'https://api.codetabs.com/v1/proxy?quest=', kind: 'xml' },
  { name: 'corsproxy.io', prefix: 'https://corsproxy.io/?url=', kind: 'xml' },
  { name: 'cors.lol', prefix: 'https://api.cors.lol/?url=', kind: 'xml' },
];

async function fetchWithTimeout(url, ms = TIMEOUT_MS) {
  const ctl = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => { timedOut = true; ctl.abort(); }, ms);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } catch (e) {
    if (timedOut) throw new Error(`timed out after ${ms / 1000}s`);
    throw new Error(e && e.message ? e.message : 'network error');
  } finally { clearTimeout(t); }
}

function toTime(d) {
  const t = Date.parse(d);
  return Number.isNaN(t) ? 0 : t;
}

export function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('not valid XML');
  const first = (el, name) => {
    for (const c of el.children) if (c.localName === name) return c;
    return null;
  };
  const txt = (el, name) => (first(el, name)?.textContent || '').trim();
  const items = [];
  const root = doc.documentElement;
  const title = txt(root.localName === 'feed' ? root : (first(root, 'channel') || root), 'title');
  for (const el of doc.querySelectorAll('item, entry')) {
    let link = txt(el, 'link');
    if (!link || el.localName === 'entry') {
      const links = Array.from(el.children).filter(c => c.localName === 'link');
      const alt = links.find(l => !l.getAttribute('rel') || l.getAttribute('rel') === 'alternate') || links[0];
      if (alt) link = alt.getAttribute('href') || alt.textContent.trim();
    }
    const content = txt(el, 'encoded') || txt(el, 'content') || txt(el, 'description') || txt(el, 'summary');
    items.push({
      guid: txt(el, 'guid') || txt(el, 'id') || link,
      title: txt(el, 'title') || '(untitled)',
      link,
      date: toTime(txt(el, 'pubDate') || txt(el, 'published') || txt(el, 'updated') || txt(el, 'date')),
      author: txt(el, 'creator') || txt(first(el, 'author') || el, 'name') || txt(el, 'author'),
      content,
    });
  }
  return { title, items };
}

export function parseRss2Json(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('not valid JSON'); }
  if (!data || data.status !== 'ok' || !Array.isArray(data.items)) throw new Error(data && data.message ? String(data.message).slice(0, 60) : 'bad response');
  return {
    title: (data.feed && data.feed.title) || '',
    items: data.items.map(i => ({
      guid: i.guid || i.link,
      title: i.title || '(untitled)',
      link: i.link || '',
      date: toTime((i.pubDate || '').replace(' ', 'T') + (i.pubDate && !/Z|[+-]\d\d:?\d\d$/.test(i.pubDate) ? 'Z' : '')),
      author: i.author || '',
      content: i.content || i.description || '',
    })),
  };
}

/**
 * Try every route in order until one yields at least one item.
 * onAttempt(routeName) is called before each attempt (for the status line).
 * Resolves to {title, items, route, attempts}; rejects with an Error whose
 * `attempts` property lists [{route, error}] for every route tried.
 */
export async function fetchFeed(url, { onAttempt, routes = ROUTES, timeoutMs = TIMEOUT_MS } = {}) {
  const attempts = [];
  for (const r of routes) {
    if (onAttempt) onAttempt(r.name);
    try {
      const text = await fetchWithTimeout(r.prefix + encodeURIComponent(url), timeoutMs);
      const parsed = r.kind === 'json' ? parseRss2Json(text) : parseXml(text);
      if (!parsed.items.length) throw new Error('no items');
      return { ...parsed, route: r.name, attempts };
    } catch (e) {
      attempts.push({ route: r.name, error: e.message || 'failed' });
    }
  }
  const err = new Error(attempts.map(a => `${a.route}: ${a.error}`).join('; '));
  err.attempts = attempts;
  throw err;
}

let snapshotPromise = null;
/** Load the bundled offline snapshot (data/demo-feeds.json), keyed by feed URL. */
export function loadDemoSnapshot() {
  if (!snapshotPromise) {
    const src = new URL('../data/demo-feeds.json', import.meta.url);
    snapshotPromise = fetch(src).then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).catch(() => { snapshotPromise = null; return null; });
  }
  return snapshotPromise;
}

/** Convert a snapshot feed entry into the app's item shape, or null if absent. */
export function snapshotItems(snapshot, feedUrl) {
  const feed = snapshot && snapshot.feeds && snapshot.feeds[feedUrl];
  if (!feed || !Array.isArray(feed.items)) return null;
  return {
    title: feed.title || '',
    items: feed.items.map(i => ({
      guid: i.id || i.url,
      title: i.title || '(untitled)',
      link: i.url || '',
      date: toTime(i.published),
      author: i.author || '',
      content: i.summary ? `<p>${escapeHtml(i.summary)}</p>` : '',
    })),
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
