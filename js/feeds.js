// Feed fetching with fallback, plus RSS/Atom parsing.
const RSS2JSON = 'https://api.rss2json.com/api.json?rss_url=';
const PROXY = 'https://api.allorigins.win/raw?url=';

async function fetchWithTimeout(url, ms = 12000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res;
  } finally { clearTimeout(t); }
}

function toTime(d) {
  const t = Date.parse(d);
  return Number.isNaN(t) ? 0 : t;
}

export function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Not valid XML');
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

export async function fetchFeed(url) {
  const errors = [];
  try {
    const res = await fetchWithTimeout(RSS2JSON + encodeURIComponent(url));
    const data = await res.json();
    if (data.status !== 'ok' || !Array.isArray(data.items)) throw new Error(data.message || 'rss2json error');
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
  } catch (e) { errors.push('rss2json: ' + e.message); }
  try {
    const res = await fetchWithTimeout(PROXY + encodeURIComponent(url));
    const parsed = parseXml(await res.text());
    if (!parsed.items.length) throw new Error('no items found');
    return parsed;
  } catch (e) { errors.push('proxy: ' + e.message); }
  throw new Error(errors.join(' | '));
}
