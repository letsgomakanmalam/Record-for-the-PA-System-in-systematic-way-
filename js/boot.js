/* boot.js: the loading picture, clear like glass. The ring shows what is really loading while the DNA is put together.
   Then the DNA moves to the top of the page. A tap skips it, and it never waits longer than 9 seconds.
   Every date has its own Bible verse (js/verses, one file for each month). It stays long enough to read the first time each day. */
(function (root) {
  'use strict';
  const el = document.getElementById('boot'), $ = s => document.querySelector(s), T0 = performance.now(), MOST = 9000;
  const PART = { letters: [1, 'Letters'], page: [2, 'Page'], code3d: [3, '3D engine'], dna: [2, 'DNA'], hall: [3, '3D hall'], notes: [3, 'Team notes'] }, got = {}, lis = [...el.querySelectorAll('li')];
  let calm = false, again = false, shown = 0, done = false, zh = /^zh/i.test(navigator.language || ''), newDay = true; const waiting = [], day = new Date(), month = String(day.getMonth() + 1).padStart(2, '0');
  try { const m = localStorage.getItem('pa-motion'); calm = m ? m === 'off' : matchMedia('(prefers-reduced-motion:reduce)').matches; again = sessionStorage.getItem('pa-seen') === '1'; sessionStorage.setItem('pa-seen', '1'); const l = localStorage.getItem('pa-lang'); if (l) zh = l === 'zh'; newDay = localStorage.getItem('pa-verse') !== day.toDateString(); localStorage.setItem('pa-verse', day.toDateString()); } catch (e) { /* private window */ }
  const lcd = location.hash === '#screen', LEAST = lcd ? 0 : newDay ? 5200 : calm ? 300 : again ? 1100 : 3000;
  const B = { open: false, calm, step(name, v) { if (PART[name]) got[name] = Math.max(got[name] || 0, Math.min(1, v === undefined ? 1 : v)); }, onOpen(f) { if (done) f(); else waiting.push(f); } };

  /* a file with its progress; null when it cannot be loaded, so the page still opens */
  B.file = async (url, name, from, to) => {
    const a = from || 0, b = to === undefined ? 1 : to;
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(r.status); const size = Number(r.headers.get('content-length')) || 0; if (!r.body || !size) { const all = await r.arrayBuffer(); B.step(name, b); return all; }
      const parts = [], rd = r.body.getReader(); let n = 0; for (;;) { const { done: end, value } = await rd.read(); if (end) break; parts.push(value); n += value.length; B.step(name, a + (b - a) * Math.min(1, n / size)); }
      const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } B.step(name, b); return out.buffer;
    } catch (e) { B.step(name, b); return null; }
  };
  B.script = (src, name) => new Promise(ok => { const s = document.createElement('script'); s.src = src; s.onload = () => { if (name) B.step(name); ok(true); }; s.onerror = () => { if (name) B.step(name); ok(false); }; document.head.append(s); });

  if (!lcd) B.script(`js/verses/${month}.js`).then(() => {
    const v = (root.VERSES || [])[day.getDate() - 1], p = $('#bootVerse'); if (!v || done) return;
    p.children[0].textContent = v[zh ? 3 : 1]; p.children[1].textContent = zh ? `${v[2]}（和合本）` : `${v[0]} (BSB)`; p.lang = zh ? 'zh-CN' : 'en'; p.classList.add('on');
  });

  const pct = $('#bootPct'), bar = el.querySelector('.bar'), say = $('#bootSay');
  function tick(now) {
    if (done) return; const age = now - T0; let all = 0, sum = 0, next = ''; for (const k in PART) { const v = got[k] || 0; all += PART[k][0]; sum += PART[k][0] * v; if (v < 1 && !next) next = PART[k][1]; }
    const real = sum / all, may = Math.min(real, LEAST ? age / LEAST : 1); shown = calm ? real : Math.max(shown, shown + (may - shown) * 0.16);
    const n = Math.round(shown * 100); pct.innerHTML = n + '<small>%</small>'; bar.style.strokeDasharray = `${shown * 100} 100`; say.textContent = next && n < 99 ? 'Loading: ' + next : 'Ready'; lis.forEach((li, i) => li.classList.toggle('on', shown > (i + 0.7) / 4.4)); if (root.Dna && !calm) Dna.build = Math.min(1, shown * 1.08);
    if ((real > 0.999 && shown > 0.992 && age >= LEAST) || age > MOST) return finish(); requestAnimationFrame(tick);
  }
  function finish() {
    if (done) return; done = true; B.open = true; const slot = $('#dnaSlot'), had = root.Dna && $('#bootDna canvas'); el.classList.add('bye'); setTimeout(() => el.classList.add('gone'), 800);
    if (had) setTimeout(() => {                            /* the big DNA fades with the glass, then builds itself again at the top */
      Dna.mount(slot); if (calm || lcd) { Dna.build = 1; return; } const t0 = performance.now(), grow = now => { const p = Math.min(1, (now - t0) / 1300); Dna.build = 0.25 + 0.75 * (1 - Math.pow(1 - p, 2)); if (p < 1) requestAnimationFrame(grow); }; requestAnimationFrame(grow);
    }, lcd || calm ? 0 : 480); else if (root.Dna) Dna.build = 1;
    document.body.classList.add('ready'); waiting.forEach(f => f());
  }
  el.addEventListener('click', finish); addEventListener('keydown', e => { if (!done && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); finish(); } });
  if (lcd) { el.classList.add('gone'); requestAnimationFrame(finish); } else requestAnimationFrame(tick);
  if (document.fonts && document.fonts.load) Promise.all(['500 20px Orbitron', '700 20px Orbitron', '300 20px Oxanium', '400 20px Oxanium', '500 20px Oxanium', '600 20px Oxanium'].map(f => document.fonts.load(f))).then(() => B.step('letters'), () => B.step('letters')); else B.step('letters');
  B.engine = B.script('vendor/three-pack.min.js', 'code3d'); B.dna = B.file('models/dna.json', 'dna'); B.hall = lcd ? Promise.resolve(null) : B.dna.then(() => B.file('models/hall.json', 'hall', 0, 0.8));
  setTimeout(() => { B.step('hall'); B.step('letters'); }, 4500);                 /* the hall may arrive later; the page does not wait for it */
  B.view = () => innerWidth > innerHeight ? [6.2, -0.36] : [8.5, -1.05];          /* how the big DNA lies across the screen */
  root.Boot = B;
})(window);
