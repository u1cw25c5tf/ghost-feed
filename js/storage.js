// localStorage wrapper. All keys are prefixed. Never logs values.
const P = 'ghostfeed:';

export const DEMO_FEEDS = [
  { url: 'https://news.ycombinator.com/rss', title: 'Hacker News' },
  { url: 'https://feeds.arstechnica.com/arstechnica/index', title: 'Ars Technica' },
];

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(P + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}

export function save(key, value) {
  try { localStorage.setItem(P + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export function hashId(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return 'f' + (h >>> 0).toString(36);
}

export function loadFeeds() {
  const feeds = load('feeds', null);
  if (Array.isArray(feeds)) return feeds;
  const seeded = DEMO_FEEDS.map(f => ({ ...f, id: hashId(f.url) }));
  save('feeds', seeded);
  return seeded;
}
