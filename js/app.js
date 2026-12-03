import { load, save, loadFeeds, hashId, DEMO_FEEDS } from './storage.js';
import { fetchFeed, ROUTES, loadDemoSnapshot, snapshotItems } from './feeds.js';
import { sanitizeHtml, htmlToText, safeUrl } from './sanitize.js';
import { extractiveSummary, hasLlm, llmSummary } from './ghost.js';

const $ = id => document.getElementById(id);
const app = $('app');

const S = {
  feeds: loadFeeds(),
  state: load('state', {}),          // itemId -> {read, starred}
  starred: load('starred_items', {}), // itemId -> item snapshot
  cache: load('cache', {}),          // feedId -> {fetchedAt, route, items} (+ unpersisted {source:'snapshot'})
  settings: load('settings', {}),
  view: 'all',                        // 'all' | 'starred' | feedId
  selected: null,
  status: {},                         // feedId -> {state, route, step, attempts, at}
  order: [],                          // ids in the displayed order
};

const st = id => S.state[id] || {};
const persistState = () => save('state', S.state);

function allItems() {
  const out = [];
  for (const f of S.feeds) {
    const c = S.cache[f.id];
    if (c) for (const it of c.items) out.push({ ...it, feedId: f.id, feedTitle: f.title });
  }
  return out;
}

function visibleItems() {
  let items;
  if (S.view === 'starred') {
    const live = new Map(allItems().map(i => [i.id, i]));
    items = Object.keys(S.state).filter(id => S.state[id].starred).map(id => live.get(id) || S.starred[id]).filter(Boolean);
  } else if (S.view === 'all') items = allItems();
  else items = allItems().filter(i => i.feedId === S.view);
  return items.sort((a, b) => (st(a.id).read ? 1 : 0) - (st(b.id).read ? 1 : 0) || b.date - a.date);
}

const unreadCount = feedId => (S.cache[feedId]?.items || []).filter(i => !st(i.id).read).length;

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  kids.forEach(k => e.append(k));
  return e;
}

function fmtDate(t) { return t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''; }

// ---------- rendering ----------
function renderFeeds() {
  const ul = $('feed-list');
  ul.replaceChildren();
  const total = S.feeds.reduce((n, f) => n + unreadCount(f.id), 0);
  const starCount = Object.values(S.state).filter(s => s.starred).length;
  const row = (key, label, count, icon) => {
    const b = el('button', { type: 'button', class: 'feed-btn', 'aria-current': S.view === key ? 'true' : 'false', onclick: () => setView(key, true) },
      el('span', { class: 'ico', 'aria-hidden': 'true', text: icon }), el('span', { class: 'name', text: label }));
    if (count) b.append(el('span', { class: 'badge', text: String(count), 'aria-label': count + (key === 'starred' ? ' starred' : ' unread') }));
    return b;
  };
  ul.append(el('li', {}, row('all', 'All items', total, '👻')));
  ul.append(el('li', {}, row('starred', 'Starred', starCount, '★')));
  for (const f of S.feeds) {
    const li = el('li', { class: 'feed-item' });
    const fs = S.status[f.id]?.state;
    const b = row(f.id, f.title, unreadCount(f.id), fs === 'loading' ? '◌' : ['error', 'cached', 'snapshot'].includes(fs) ? '⚠' : '•');
    li.append(b, el('button', { type: 'button', class: 'rm', 'aria-label': 'Remove ' + f.title, title: 'Remove', text: '×', onclick: () => removeFeed(f.id) }));
    ul.append(li);
  }
}

function renderList() {
  const ul = $('articles');
  const items = visibleItems();
  S.order = items.map(i => i.id);
  ul.replaceChildren();
  $('list-title').textContent = S.view === 'all' ? 'All items' : S.view === 'starred' ? 'Starred' : (S.feeds.find(f => f.id === S.view)?.title || 'Feed');
  const relevant = S.view === 'all' || S.view === 'starred' ? [...S.feeds] : S.feeds.filter(f => f.id === S.view);
  const loading = renderStatus(relevant);
  if (!items.length) {
    ul.append(el('li', { class: 'empty', text: loading ? 'Waking the dead…' : S.view === 'starred' ? 'Nothing starred yet. ☆' : 'No articles. It is eerily quiet.' }));
    return;
  }
  for (const it of items) {
    const s = st(it.id);
    const li = el('li', { class: 'art' + (s.read ? ' read' : ' unread') + (S.selected === it.id ? ' selected' : '') });
    const b = el('button', { type: 'button', 'data-id': it.id, 'aria-current': S.selected === it.id ? 'true' : 'false', onclick: () => select(it.id, true) },
      el('span', { class: 'star', 'aria-hidden': 'true', text: s.starred ? '★' : '☆' }),
      el('span', { class: 'meta' },
        el('span', { class: 'src', text: it.feedTitle || '' }),
        el('span', { class: 'ttl', text: it.title })),
      el('span', { class: 'when', text: it.date ? new Date(it.date).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '' }));
    b.setAttribute('aria-label', `${s.read ? 'Read' : 'Unread'}${s.starred ? ', starred' : ''}: ${it.title}`);
    li.append(b);
    ul.append(li);
  }
}

const failSummary = attempts => attempts.map(a => `${a.route}: ${a.error}`).join('; ');
const ago = t => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : fmtDate(t);
};

/** One status line per relevant feed: route in progress, route that worked, or what failed. Returns true while any feed loads. */
function renderStatus(feeds) {
  const box = $('list-status');
  box.replaceChildren();
  box.className = 'status';
  let anyLoading = false, anyBad = false;
  for (const f of feeds) {
    const x = S.status[f.id];
    if (!x) continue;
    let text, cls;
    const failed = x.attempts && x.attempts.length ? ` (${failSummary(x.attempts)})` : '';
    switch (x.state) {
      case 'loading':
        anyLoading = true; cls = 'loading';
        text = `Summoning ${f.title} via ${x.route} (route ${x.step}/${ROUTES.length})…` +
          (S.cache[f.id]?.source === 'snapshot' ? ' Showing the offline demo snapshot meanwhile.' : S.cache[f.id] ? ' Showing cached items meanwhile.' : '');
        break;
      case 'ok':
        cls = 'ok';
        text = x.fromCache ? `${f.title}: from local cache, fetched via ${x.route} ${ago(x.at)}.` : `${f.title}: fetched via ${x.route}${x.attempts.length ? ` after ${x.attempts.length} failed route(s)${failed}` : ''}.`;
        break;
      case 'cached':
        anyBad = true; cls = 'error';
        text = `${f.title}: all ${ROUTES.length} routes failed${failed}. Showing cached copy from ${ago(x.at)} (via ${x.route}).`;
        break;
      case 'snapshot':
        anyBad = true; cls = 'error';
        text = `${f.title}: all ${ROUTES.length} routes failed${failed}. Showing the offline demo snapshot instead.`;
        break;
      default:
        anyBad = true; cls = 'error';
        text = `The spirits could not reach ${f.title}: all ${ROUTES.length} routes failed${failed}.`;
    }
    box.append(el('p', { class: 'line ' + cls, text }));
  }
  if (anyLoading) box.classList.add('busy');
  if (anyBad && !anyLoading) box.append(el('button', { type: 'button', text: 'Retry', onclick: () => refresh(true) }));
  return anyLoading;
}

function findItem(id) {
  return allItems().find(i => i.id === id) || S.starred[id] || null;
}

let noteToken = 0;
function renderDetail() {
  const box = $('detail');
  const it = S.selected && findItem(S.selected);
  box.replaceChildren();
  if (!it) { box.append(el('p', { class: 'empty', text: 'Select an article to summon it. 🕯️' })); return; }
  const s = st(it.id);
  const safeLink = safeUrl(it.link || '');
  const title = el('h2', { class: 'title' });
  if (safeLink) title.append(el('a', { href: safeLink, target: '_blank', rel: 'noopener noreferrer', text: it.title })); else title.textContent = it.title;
  const actions = el('div', { class: 'actions' },
    el('button', { type: 'button', id: 'star-btn', 'aria-pressed': String(!!s.starred), text: s.starred ? '★ Starred' : '☆ Star', onclick: () => toggleStar(it.id) }),
    el('button', { type: 'button', id: 'read-btn', text: s.read ? 'Mark unread' : 'Mark read', onclick: () => toggleRead(it.id) }));
  if (safeLink) actions.append(el('a', { class: 'btn', href: safeLink, target: '_blank', rel: 'noopener noreferrer', text: 'Open original ↗' }));
  const note = el('aside', { class: 'ghost-note', 'aria-label': 'Ghost note' },
    el('h3', { text: '👻 Ghost note' }), el('p', { id: 'note-text', text: 'Whispering…' }), el('p', { id: 'note-src', class: 'hint' }));
  const body = el('div', { class: 'body' });
  body.innerHTML = sanitizeHtml(it.content);
  box.append(title, el('p', { class: 'byline', text: [it.feedTitle, it.author, fmtDate(it.date)].filter(Boolean).join(' · ') }), actions, note, body);
  box.scrollTop = 0;
  makeNote(it);
}

async function makeNote(it) {
  const token = ++noteToken;
  const text = htmlToText(it.content);
  const local = extractiveSummary(text) || 'This spirit left no words to summarize.';
  const set = (t, src) => { if (token !== noteToken) return; $('note-text').textContent = t; $('note-src').textContent = src; };
  set(local, 'Extractive summary, made in your browser.');
  if (hasLlm(S.settings) && text.length > 80) {
    set(local, 'Asking your configured model…');
    try {
      const out = await llmSummary(text, S.settings);
      set(out, 'Summary by ' + S.settings.model + ' (your API key).');
    } catch (e) {
      set(local, 'Model call failed (' + e.message + '). Showing local extractive summary.');
    }
  }
}

function renderAll() { renderFeeds(); renderList(); }

// ---------- actions ----------
function setView(v, focus) {
  S.view = v;
  S.selected = null;
  renderAll(); renderDetail();
  app.dataset.view = 'list';
  if (focus) $('articles').querySelector('button')?.focus({ preventScroll: true });
}

function select(id, userClick) {
  S.selected = id;
  if (!st(id).read) { S.state[id] = { ...st(id), read: true }; persistState(); }
  renderAll(); renderDetail();
  app.dataset.view = 'detail';
  $('articles').querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: !!userClick });
  $('detail').scrollTop = 0;
}

function snapshotStar(id) {
  const it = findItem(id);
  if (it && st(id).starred) { S.starred[id] = it; } else delete S.starred[id];
  save('starred_items', S.starred);
}

function toggleStar(id) {
  S.state[id] = { ...st(id), starred: !st(id).starred };
  persistState(); snapshotStar(id);
  renderAll(); if (S.selected === id) renderDetail();
}
function toggleRead(id) {
  S.state[id] = { ...st(id), read: !st(id).read };
  persistState(); renderAll(); if (S.selected === id) renderDetail();
}

function markAllRead() {
  for (const id of S.order) S.state[id] = { ...st(id), read: true };
  persistState(); renderAll();
}

function move(delta) {
  if (!S.order.length) return;
  const i = S.order.indexOf(S.selected);
  const n = Math.min(S.order.length - 1, Math.max(0, i === -1 ? (delta > 0 ? 0 : S.order.length - 1) : i + delta));
  select(S.order[n], false);
}

const isDemo = feed => DEMO_FEEDS.some(d => d.url === feed.url);
const withIds = (feed, items) => items.slice(0, 50).map(i => ({ ...i, id: feed.id + '|' + (i.guid || i.link || i.title) }));

/** Persist only real fetched payloads; the demo snapshot is never written to the cache. */
function persistCache() {
  const real = Object.fromEntries(Object.entries(S.cache).filter(([, c]) => c.source !== 'snapshot'));
  if (save('cache', real)) return;
  for (const c of Object.values(real)) c.items = c.items.slice(0, 20).map(i => ({ ...i, content: (i.content || '').slice(0, 4000) }));
  save('cache', real);
}

/** Show the bundled snapshot for a demo feed unless real items are already cached. Returns true if the snapshot is displayed. */
async function applySnapshot(feed) {
  const cur = S.cache[feed.id];
  if (cur) return cur.source === 'snapshot';
  const snap = snapshotItems(await loadDemoSnapshot(), feed.url);
  if (!snap || S.cache[feed.id]) return S.cache[feed.id]?.source === 'snapshot';
  S.cache[feed.id] = { source: 'snapshot', fetchedAt: 0, items: withIds(feed, snap.items) };
  return true;
}

const inflight = new Map();
function loadOne(feed, force) {
  if (inflight.has(feed.id)) return inflight.get(feed.id);
  const p = doLoad(feed, force).finally(() => inflight.delete(feed.id));
  inflight.set(feed.id, p);
  return p;
}

async function doLoad(feed, force) {
  const c = S.cache[feed.id];
  if (!force && c && c.source !== 'snapshot' && Date.now() - c.fetchedAt < 5 * 60 * 1000) {
    S.status[feed.id] = { state: 'ok', fromCache: true, route: c.route || 'network', at: c.fetchedAt, attempts: [] };
    renderAll();
    return;
  }
  // A fresh visitor sees the demo snapshot while the route chain runs (up to 5 x 20s).
  if (!c && isDemo(feed)) await applySnapshot(feed);
  const status = { state: 'loading', route: ROUTES[0].name, step: 0, attempts: [] };
  S.status[feed.id] = status;
  renderAll();
  try {
    const data = await fetchFeed(feed.url, { onAttempt: name => { status.route = name; status.step++; renderList(); } });
    if (data.title && (!feed.title || feed.title === feed.url || feed.title === safeHost(feed.url))) { feed.title = data.title; save('feeds', S.feeds); }
    S.cache[feed.id] = { fetchedAt: Date.now(), route: data.route, items: withIds(feed, data.items) };
    persistCache();
    S.status[feed.id] = { state: 'ok', route: data.route, at: Date.now(), attempts: data.attempts };
  } catch (e) {
    const attempts = e.attempts || [{ route: 'fetch', error: e.message || 'failed' }];
    const cached = S.cache[feed.id];
    if (cached && cached.source !== 'snapshot') S.status[feed.id] = { state: 'cached', route: cached.route || 'network', at: cached.fetchedAt, attempts };
    else if (isDemo(feed) && await applySnapshot(feed)) S.status[feed.id] = { state: 'snapshot', attempts };
    else S.status[feed.id] = { state: 'error', attempts };
  } finally {
    renderAll();
    if (S.selected && !findItem(S.selected)) { S.selected = null; renderDetail(); }
  }
}

function safeHost(u) { try { return new URL(u).hostname; } catch { return ''; } }

function refresh(force = true) {
  const targets = S.view === 'all' || S.view === 'starred' ? S.feeds : S.feeds.filter(f => f.id === S.view);
  return Promise.all(targets.map(f => loadOne(f, force)));
}

async function addFeed(e) {
  e.preventDefault();
  const input = $('feed-url'), msg = $('add-msg');
  const url = safeUrl(input.value.trim());
  if (!url || !/^https?:\/\//i.test(input.value.trim())) { msg.textContent = 'Please enter a valid http(s) feed URL.'; return; }
  if (S.feeds.some(f => f.url === url || f.url === input.value.trim())) { msg.textContent = 'You already haunt that feed.'; return; }
  const feed = { id: hashId(url), url, title: new URL(url).hostname };
  S.feeds.push(feed); save('feeds', S.feeds);
  input.value = ''; msg.textContent = '';
  S.view = feed.id; renderAll();
  await loadOne(feed, true);
}

function removeFeed(id) {
  const f = S.feeds.find(x => x.id === id);
  if (!f || !confirm(`Banish "${f.title}"?`)) return;
  S.feeds = S.feeds.filter(x => x.id !== id);
  delete S.cache[id]; delete S.status[id];
  save('feeds', S.feeds); persistCache();
  if (S.view === id) S.view = 'all';
  if (S.selected && S.selected.startsWith(id + '|')) S.selected = null;
  renderAll(); renderDetail();
}

// ---------- dialogs ----------
const sd = $('settings-dialog'), hd = $('help-dialog');
$('settings-btn').onclick = () => {
  $('set-base').value = S.settings.baseUrl || ''; $('set-model').value = S.settings.model || ''; $('set-key').value = S.settings.apiKey || '';
  sd.showModal();
};
$('settings-form').addEventListener('submit', () => {
  const base = $('set-base').value.trim();
  S.settings = { baseUrl: base && safeUrl(base) ? base : '', model: $('set-model').value.trim(), apiKey: $('set-key').value.trim() };
  save('settings', S.settings);
  if (S.selected) renderDetail();
});
$('set-clear').onclick = () => { S.settings = {}; localStorage.removeItem('ghostfeed:settings'); ['set-base', 'set-model', 'set-key'].forEach(i => $(i).value = ''); };
$('set-cancel').onclick = () => sd.close();
$('help-btn').onclick = () => hd.showModal();
$('help-close').onclick = () => hd.close();

// ---------- wiring ----------
$('add-form').addEventListener('submit', addFeed);
$('refresh-btn').onclick = () => refresh(true);
$('markall-btn').onclick = markAllRead;
$('back-feeds').onclick = () => { app.dataset.view = 'feeds'; };
$('back-list').onclick = () => { app.dataset.view = 'list'; };

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t.matches('input, textarea, select') || document.querySelector('dialog[open]')) return;
  const sel = S.selected;
  switch (e.key) {
    case 'j': move(1); break;
    case 'k': move(-1); break;
    case 's': if (sel) toggleStar(sel); break;
    case 'm': if (sel) toggleRead(sel); break;
    case 'o': { const l = sel && safeUrl(findItem(sel)?.link || ''); if (l) window.open(l, '_blank', 'noopener,noreferrer'); break; }
    case 'r': refresh(true); break;
    case '?': hd.showModal(); break;
    default: return;
  }
  e.preventDefault();
});

renderAll();
renderDetail();
refresh(false);
