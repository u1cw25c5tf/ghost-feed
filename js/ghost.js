// Ghost notes: extractive summary + optional OpenAI-compatible summary.
const STOP = new Set('a an and are as at be but by for from has have he her his i if in into is it its of on or our she so that the their them they this to was we were what when which who will with you your not can more about than also been just there these those would could should'.split(' '));

export function splitSentences(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const parts = t.match(/[^.!?]+(?:[.!?]+["')\]]*|$)/g) || [];
  return parts.map(s => s.trim()).filter(s => s.split(' ').length >= 5 && s.length >= 25);
}

export function extractiveSummary(text, max = 3) {
  const sentences = splitSentences(text);
  if (!sentences.length) {
    const t = String(text || '').trim();
    return t ? t.slice(0, 220) + (t.length > 220 ? '…' : '') : '';
  }
  if (sentences.length <= 2) return sentences.join(' ');
  const freq = new Map();
  const words = s => s.toLowerCase().match(/[a-z0-9']+/g) || [];
  for (const s of sentences) for (const w of words(s)) if (!STOP.has(w) && w.length > 2) freq.set(w, (freq.get(w) || 0) + 1);
  const scored = sentences.map((s, i) => {
    const ws = words(s).filter(w => !STOP.has(w) && w.length > 2);
    const base = ws.reduce((a, w) => a + freq.get(w), 0) / Math.sqrt(ws.length || 1);
    const pos = i === 0 ? 1.3 : i < 3 ? 1.1 : 1;
    const long = s.length > 300 ? 0.6 : 1;
    return { i, s, score: base * pos * long };
  });
  const n = Math.min(max, sentences.length >= 6 ? 3 : 2);
  return scored.sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map(x => x.s).join(' ');
}

export function hasLlm(settings) {
  return !!(settings && settings.apiKey && settings.baseUrl && settings.model);
}

export async function llmSummary(text, settings) {
  const base = settings.baseUrl.replace(/\/+$/, '');
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(base + '/chat/completions', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + settings.apiKey },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: 'Summarize the article in 2-3 short sentences. Plain text only.' },
          { role: 'user', content: String(text).slice(0, 6000) },
        ],
      }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const out = data?.choices?.[0]?.message?.content?.trim();
    if (!out) throw new Error('empty response');
    return out;
  } finally { clearTimeout(t); }
}
