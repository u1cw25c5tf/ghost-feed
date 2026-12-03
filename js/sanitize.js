// Allow-list HTML sanitizer for untrusted feed content.
const TAGS = new Set(['a','p','br','ul','ol','li','strong','b','em','i','blockquote','pre','code','h1','h2','h3','h4','h5','h6','img','figure','figcaption','hr','table','thead','tbody','tr','th','td','span','div','sup','sub','small']);
const DROP = new Set(['script','style','iframe','object','embed','form','input','button','textarea','select','link','meta','svg','math','noscript','template']);
const ATTRS = { a: ['href','title'], img: ['src','alt','title','width','height'] };

export function safeUrl(u, allowMail = false) {
  try {
    const url = new URL(u, 'https://example.invalid/');
    const ok = ['http:', 'https:'].concat(allowMail ? ['mailto:'] : []);
    if (!ok.includes(url.protocol)) return null;
    if (url.hostname === 'example.invalid' && !/^https?:/i.test(u.trim())) return null;
    return url.href;
  } catch { return null; }
}

function clean(node, doc) {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) continue;
    if (child.nodeType !== 1) { child.remove(); continue; }
    const tag = child.tagName.toLowerCase();
    if (DROP.has(tag)) { child.remove(); continue; }
    if (!TAGS.has(tag)) {
      clean(child, doc);
      while (child.firstChild) node.insertBefore(child.firstChild, child);
      child.remove();
      continue;
    }
    const allowed = ATTRS[tag] || [];
    for (const attr of Array.from(child.attributes)) {
      if (!allowed.includes(attr.name)) child.removeAttribute(attr.name);
    }
    if (tag === 'a') {
      const href = child.getAttribute('href');
      const safe = href && safeUrl(href, true);
      if (safe) {
        child.setAttribute('href', safe);
        child.setAttribute('target', '_blank');
        child.setAttribute('rel', 'noopener noreferrer');
      } else child.removeAttribute('href');
    }
    if (tag === 'img') {
      const safe = child.getAttribute('src') && safeUrl(child.getAttribute('src'));
      if (!safe) { child.remove(); continue; }
      child.setAttribute('src', safe);
      child.setAttribute('loading', 'lazy');
      child.setAttribute('referrerpolicy', 'no-referrer');
    }
    clean(child, doc);
  }
}

export function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  clean(doc.body, doc);
  return doc.body.innerHTML;
}

export function htmlToText(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script,style').forEach(n => n.remove());
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
