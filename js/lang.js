/* lang.js: English and Chinese. The page is written in English; this file swaps every known phrase for Chinese.
   {} stands for a number or a name. Words that people type themselves are never changed. */
(function (root) {
  'use strict';
  const ZH = root.ZH || [];
  const exact = new Map(), rules = [], memo = new Map(), from = new WeakMap(), ATTR = ['placeholder', 'title', 'aria-label'];
  const L = { now: 'en' };
  for (const [en, zh] of ZH) { if (en.includes('{}')) rules.push({ en, zh, re: new RegExp('^' + en.split('{}').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('((?:(?!\\. [A-Z]).)+?)') + '$') }); else exact.set(en, zh); }
  rules.sort((a, b) => b.en.length - a.en.length);                    /* the longest phrase is tried first */
  const fill = (s, v) => { let i = 0; return s.replace(/\{(\d*)\}/g, (_, n) => { const x = v[n ? n - 1 : i++]; return x === undefined ? '' : x; }); };

  /* one phrase, or a few sentences one after another; null when nothing is known */
  function find(s) {
    if (exact.has(s)) return exact.get(s); if (!/[A-Za-z]/.test(s)) return null; if (memo.has(s)) return memo.get(s); let out = null;
    if (s.includes('\n')) { const p = s.split('\n'), q = p.map(x => find(x.trim())); out = q.some(x => x !== null) ? q.map((x, i) => x === null ? p[i] : x).join('\n') : null; memo.set(s, out); return out; }
    for (const r of rules) { const m = r.re.exec(s); if (m) { out = fill(r.zh, m.slice(1).map(x => find(x) || x)); break; } }
    if (out === null && /[.!?:,] /.test(s)) for (const cut of [/(?<=[.!?]) +/, /(?<=:) +/, /, /]) { const p = s.split(cut); if (p.length < 2) continue; const q = p.map(find); if (q.some(x => x !== null) && (cut.source !== ', ' || q.every((x, i) => x !== null || !/[A-Za-z]{3}/.test(p[i])))) { out = q.map((x, i) => x === null ? (cut.source !== ', ' && i ? ' ' : '') + p[i] : x).join(cut.source === ', ' ? '，' : ''); break; } }
    if (memo.size > 3000) memo.clear(); memo.set(s, out); return out;
  }
  function t(s, ...v) {
    s = String(s === undefined || s === null ? '' : s); if (L.now === 'en') return v.length ? fill(s, v) : s; if (!s) return s;
    if (v.length) { const r = rules.find(k => k.en === s); return r ? fill(r.zh, v.map(x => typeof x === 'string' ? find(x) || x : x)) : fill(s, v); }
    const a = /^\s*/.exec(s)[0], b = /\s*$/.exec(s)[0], mid = s.slice(a.length, s.length - b.length), z = find(mid); return z === null ? s : a + z + b;
  }

  /* ---------- the page itself ---------- */
  const skip = el => !el || el.closest('[translate="no"],script,style,code');
  function text(n) {
    const was = from.get(n); if (was && n.data === was.zh && L.now === 'zh') return;
    if (L.now === 'en') { if (was && n.data === was.zh && was.zh !== was.en) n.data = was.en; from.delete(n); return; }
    if (!/[A-Za-z]/.test(n.data) || skip(n.parentElement)) return; const en = n.data, zh = t(en); from.set(n, { en, zh }); if (zh !== en) n.data = zh;
  }
  function attrs(el) {
    let keep = from.get(el); for (const a of ATTR) {
      const v = el.getAttribute(a); if (!v) continue; const was = keep && keep[a]; if (L.now === 'en') { if (was && v === was.zh) el.setAttribute(a, was.en); continue; }
      if (was && v === was.zh || !/[A-Za-z]/.test(v) || el.closest('[translate="no"]')) continue; const zh = t(v); if (!keep) from.set(el, keep = {}); keep[a] = { en: v, zh }; if (zh !== v) el.setAttribute(a, zh);
    }
    if (L.now === 'en') from.delete(el);
  }
  function walk(top) {
    if (top.nodeType === 3) return text(top); if (top.nodeType !== 1) return; attrs(top); const w = document.createTreeWalker(top, 5); let n; const list = []; while ((n = w.nextNode())) list.push(n); list.forEach(k => k.nodeType === 3 ? text(k) : attrs(k));
  }
  const eye = new MutationObserver(ms => { if (L.now === 'en') return; for (const m of ms) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attrs(m.target); } });
  L.set = to => {
    L.now = to === 'zh' ? 'zh' : 'en'; try { localStorage.setItem('pa-lang', L.now); } catch (e) { /* private window */ } document.documentElement.lang = L.now === 'zh' ? 'zh-CN' : 'en';
    walk(document.body); const b = document.getElementById('lang'); if (b) b.textContent = L.now === 'zh' ? 'EN' : '中文'; document.title = t('PA Team Notes');
  };
  L.t = t; L.known = s => exact.has(s); root.Lang = L;
  let first = ''; try { first = localStorage.getItem('pa-lang') || ''; } catch (e) { /* private window */ } if (!first) first = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
  eye.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); L.set(first);
})(window);
