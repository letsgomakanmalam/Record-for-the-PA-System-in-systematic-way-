/* lcd.js: what the LCD shows. One painter fills the previews, the stage picture and the real LCD. */
(function (root) {
  'use strict';
  const FONT = 'Oxanium,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', TAU = Math.PI * 2;
  const L = { state: { src: 'idle' }, rec: null, pages: 0, note: '', kind: '', busy: false, full: false, title: 'PA Team Notes', onChange() {} };
  let now = null, old = null, at = 0, key = '', turn = 0, deck = null, deckOf = '', video = null, ownVideo = null, lastCmd = null, pdfReady = null;
  const calm = () => document.body.classList.contains('calm');

  function loadPdf() {
    if (pdfReady) return pdfReady;
    const base = Store.mode === 'claude' ? 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/' : 'vendor/';
    pdfReady = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = base + 'pdf.min.js';
      s.onload = () => { root.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; ok(root.pdfjsLib); };
      s.onerror = () => { pdfReady = null; no(new Error('The PDF viewer did not load.')); };
      document.head.append(s);
    });
    return pdfReady;
  }
  function swap(picture, kind) { old = now; now = picture; at = performance.now(); L.kind = kind || ''; L.busy = false; L.onChange(); }
  function say(text, busy) { L.note = text; L.busy = !!busy; L.onChange(); }

  /* s = state/lcd, f = the file it points to */
  async function update(s, f) {
    L.state = s; L.rec = f || null;
    const paged = f && (f.kind === 'pdf' || f.kind === 'slides');
    const k = s.src !== 'file' ? s.src : f ? [f.id, f.pdf, f.state, paged ? s.page : '', L.full].join('|') : 'gone';
    if (k === key) { syncVideo(); return; }
    key = k; const my = ++turn;
    if (s.src !== 'file') { dropVideo(); L.pages = 0; L.note = ''; swap(null); return; }
    if (!f) { dropVideo(); swap(null); say('This file is not here any more.'); return; }
    try {
      if (f.kind === 'slides' && !f.pdf) {
        dropVideo(); swap(null); L.pages = 0;
        say(f.state === 'failed' ? 'This PC has no PowerPoint or LibreOffice. Save the slides as PDF and send that.' : 'Turning PowerPoint into pages', f.state !== 'failed'); return;
      }
      if (f.kind === 'other') { dropVideo(); swap(null); say('The LCD cannot show this kind of file. Save it to a device to open it.'); return; }
      const url = await Store.fileUrl(f); if (my !== turn) return;
      if (f.kind === 'video' || f.kind === 'audio') { L.pages = 0; L.note = ''; startVideo(url, f.kind); return; }
      dropVideo();
      if (f.kind === 'image') {
        const im = new Image(); im.src = url; await im.decode(); if (my !== turn) return;
        L.pages = 0; L.note = ''; swap(im, 'image'); return;
      }
      if (deckOf !== f.id) {
        say('Opening', true); const lib = await loadPdf(), d = await lib.getDocument({ url, isEvalSupported: false }).promise;
        if (my !== turn) return; if (deck) deck.destroy(); deck = d; deckOf = f.id;
      }
      L.pages = deck.numPages;
      const page = await deck.getPage(Math.max(1, Math.min(deck.numPages, s.page || 1))), one = page.getViewport({ scale: 1 });
      const wide = L.full ? Math.min(2560, Math.max(1920, innerWidth * (devicePixelRatio || 1))) : 1000, vp = page.getViewport({ scale: Math.min(wide / one.width, wide * 0.75 / one.height * 1.34) });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      if (my !== turn) return; L.note = ''; swap(cv, 'page');
    } catch (e) { if (my === turn) { swap(null); say('This file could not be opened. Try sending it again as PDF, picture or MP4.'); } }
  }

  function startVideo(url, kind) {
    if (L.full) video = document.getElementById('screenVid');
    else { ownVideo = ownVideo || Object.assign(document.createElement('video'), { playsInline: true, muted: true, loop: false, preload: 'auto' }); video = ownVideo; }
    video.src = url; lastCmd = L.state.cmd; swap(video, kind);
    if (L.full) video.hidden = kind !== 'video'; syncVideo();
  }
  function dropVideo() { if (video) { video.pause(); video.removeAttribute('src'); video.load(); if (L.full) video.hidden = true; video = null; } }
  function syncVideo() {
    const s = L.state; if (!video) return;
    video.muted = !L.full; video.volume = Math.max(0, Math.min(1, (s.vol === undefined ? 80 : s.vol) / 100));
    if (L.full) video.hidden = s.black || L.kind !== 'video';
    if (s.cmd !== lastCmd) {
      lastCmd = s.cmd;
      if (s.cmdk === 'restart') video.currentTime = 0;
      if (s.cmdk === 'back') video.currentTime = Math.max(0, video.currentTime - 10);
      if (s.cmdk === 'fwd') video.currentTime = Math.min(video.duration || 1e9, video.currentTime + 10);
    }
    if (s.play && !s.black) { const p = video.play(); if (p) p.catch(() => { if (video && L.full && !video.muted) { video.muted = true; video.play().catch(() => {}); L.quiet = true; } }); }
    else video.pause();
  }
  function setFull(on) { if (L.full === on) return; dropVideo(); L.full = on; key = ''; update(L.state, L.rec); }

  /* ---------- painting ---------- */
  function font(x, size, weight) { x.font = `${weight || 600} ${size}px ${FONT}`; }
  const fits = new Map();
  function words(x, text, w, h, big) {        /* the largest size that fits, broken into lines */
    const k = [text, Math.round(w), Math.round(h)].join('|');
    if (!fits.has(k)) {
      let size = big || h * 0.6, lines = [];
      for (; size > 8; size *= 0.93) {
        font(x, size); lines = [];
        for (const para of String(text).split('\n')) { let line = ''; for (const word of para.split(/\s+/)) { const tryit = line ? line + ' ' + word : word; if (x.measureText(tryit).width > w && line) { lines.push(line); line = word; } else line = tryit; } lines.push(line); }
        if (lines.length * size * 1.12 <= h && lines.every(l => x.measureText(l).width <= w)) break;
      }
      if (fits.size > 60) fits.clear(); fits.set(k, { size, lines });
    }
    return fits.get(k);
  }
  function write(x, text, cx, cy, w, h, color, age, big) {
    const f = words(x, text, w, h, big); font(x, f.size); x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    f.lines.forEach((l, i) => { const p = calm() ? 1 : Math.min(1, Math.max(0, age * 2.4 - i * 0.25)); x.globalAlpha = p; x.fillText(l, cx, cy + f.size * 0.35 + (i - (f.lines.length - 1) / 2) * f.size * 1.12 + (1 - p) * f.size * 0.3); });
    x.globalAlpha = 1; return f.size;
  }
  function backdrop(x, w, h, t, warm) {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#04222f'); g.addColorStop(1, warm ? '#2a1a3d' : '#073b4c'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.lineWidth = Math.max(1, h / 220);
    for (let i = 0; i < 5; i++) { const r = h * (0.42 + i * 0.13), a = t * (i % 2 ? -0.12 : 0.1) * (i + 1) + i; x.strokeStyle = `rgba(53,220,211,${0.2 - i * 0.03})`; x.beginPath(); x.arc(w / 2, h / 2, r, a, a + 2.1); x.stroke(); x.beginPath(); x.arc(w / 2, h / 2, r, a + 3.2, a + 4.6); x.stroke(); }
  }
  const pad = n => String(n).padStart(2, '0');
  const rnd = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
  function fireworks(x, w, h, s) {
    x.save(); x.globalCompositeOperation = 'lighter';
    x.lineCap = 'round';
    for (let i = Math.max(0, Math.floor(s / 0.3) - 8); i <= s / 0.3; i++) {          /* one new burst every 0.3 s, each lives 2.2 s */
      const age = s - i * 0.3; if (age < 0 || age > 2.2) continue;
      const cx = w * (0.06 + rnd(i) * 0.88), cy = h * (0.1 + rnd(i + 9) * 0.55), size = h * (0.2 + rnd(i + 4) * 0.26), hue = Math.floor(rnd(i + 2) * 360), fade = Math.max(0, 1 - age / 2.2), out = 1 - Math.exp(-age * 2.8), tail = 1 - Math.exp(-Math.max(0, age - 0.16) * 2.8), drop = age * age * h * 0.045;
      if (age < 0.25) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, size * 0.7); g.addColorStop(0, `hsla(${hue},95%,85%,${0.8 - age * 3.2})`); g.addColorStop(1, `hsla(${hue},95%,60%,0)`); x.fillStyle = g; x.fillRect(cx - size, cy - size, size * 2, size * 2); }
      for (let ring = 0; ring < 3; ring++) {
        const n = 22 - ring * 5; x.strokeStyle = `hsla(${hue + ring * 34},95%,${66 + ring * 8}%,${fade})`; x.lineWidth = Math.max(1, h / 210) * (0.5 + fade); x.beginPath();
        for (let k = 0; k < n; k++) { const a = k / n * TAU + rnd(i) * 3 + ring, r = size * (1 - ring * 0.3) * (0.86 + rnd(i * 31 + k) * 0.2); x.moveTo(cx + Math.cos(a) * r * tail, cy + Math.sin(a) * r * tail + drop * 0.8); x.lineTo(cx + Math.cos(a) * r * out, cy + Math.sin(a) * r * out + drop); }
        x.stroke();
      }
    }
    x.restore();
  }
  function fit(x, pic, w, h) {
    const pw = pic.videoWidth || pic.naturalWidth || pic.width, ph = pic.videoHeight || pic.naturalHeight || pic.height; if (!pw || !ph) return;
    const k = Math.min(w / pw, h / ph); x.drawImage(pic, (w - pw * k) / 2, (h - ph * k) / 2, pw * k, ph * k);
  }
  /* seconds left on the countdown (below zero once it is over) */
  L.left = () => ((L.state.untilAt || 0) - Date.now()) / 1000;

  function paint(x, w, h, t, mini) {
    const s = L.state, age = (performance.now() - at) / 1000; x.save();
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    if (s.black) { if (mini) { x.fillStyle = 'rgba(149,189,194,.8)'; font(x, Math.max(11, h * 0.09), 400); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LCD is black', w / 2, h / 2); } x.restore(); return; }
    if (s.src === 'text') { backdrop(x, w, h, t); const z = write(x, s.text || ' ', w / 2, h / 2, w * 0.86, h * 0.72, '#f2ffff', age, h * 0.3); x.fillStyle = '#35dcd3'; const b = w * 0.24 * (calm() ? 1 : Math.min(1, age * 1.4)); x.fillRect(w / 2 - b / 2, h * 0.9, b, Math.max(2, z * 0.03)); }
    else if (s.src === 'count') {
      const left = L.left(); backdrop(x, w, h, t, left < 0);
      if (left > 0) {
        const c = Math.ceil(left), H = Math.floor(c / 3600), M = Math.floor(c / 60) % 60, S = c % 60, last = c <= 10, beat = 1 - (left % 1 === 0 ? 1 : left % 1);
        const text = last ? String(c) : H ? `${H}:${pad(M)}:${pad(S)}` : `${pad(M)}:${pad(S)}`, z = h * (last ? 0.6 : H ? 0.36 : 0.46) * (calm() || !last ? 1 : 1.18 - 0.18 * Math.min(1, beat * 3)), base = h / 2 + z * 0.35;
        font(x, z, last ? 600 : 300); x.fillStyle = last ? '#ffb236' : '#f2ffff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
        if (last) x.fillText(text, w / 2, base); else { const cell = z * 0.6; [...text].forEach((ch, i, a) => x.fillText(ch, w / 2 + (i - (a.length - 1) / 2) * cell, base)); }
        x.strokeStyle = last ? '#ffb236' : '#35dcd3'; x.lineWidth = Math.max(2, h / 90); x.beginPath(); x.arc(w / 2, h / 2, h * 0.45, -TAU / 4, -TAU / 4 + TAU * (last ? left % 1 : (left % 60) / 60)); x.stroke();
      } else { fireworks(x, w, h, calm() ? 1 : -left); write(x, s.say || 'Now!', w / 2, h / 2, w * 0.86, h * 0.5, '#ffffff', -left, h * 0.3); }
    }
    else if (s.src === 'clock') { backdrop(x, w, h, t); const d = new Date(), txt = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, z = h * 0.3; font(x, z, 300); x.fillStyle = '#f2ffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; [...txt].forEach((ch, i) => x.fillText(ch, w / 2 + (i - 3.5) * z * 0.6, h * 0.47)); font(x, h * 0.075, 400); x.fillStyle = '#95bdc2'; x.fillText(d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), w / 2, h * 0.76); }
    else if (s.src === 'file') {
      const p = calm() || !old && !now ? 1 : Math.min(1, age / 0.55), e = 1 - Math.pow(1 - p, 3);
      if (p < 1 && old && L.kind !== 'video') { try { fit(x, old, w, h); } catch (err) { old = null; } }
      if (now && L.kind === 'audio') { backdrop(x, w, h, t); for (let i = 0; i < 24; i++) { const v = s.play ? 0.2 + 0.8 * Math.abs(Math.sin(t * 3 + i * 0.8) * Math.sin(t * 1.7 + i)) : 0.08; x.fillStyle = '#5cabf6'; x.fillRect(w * (0.14 + i * 0.03), h * 0.6 - v * h * 0.3, w * 0.018, v * h * 0.3); } write(x, (L.rec && L.rec.name) || '', w / 2, h * 0.78, w * 0.8, h * 0.16, '#f2ffff', age, h * 0.09); }
      else if (now) { x.save(); if (p < 1) { x.beginPath(); x.rect(0, 0, w * e, h); x.clip(); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); } fit(x, now, w, h); x.restore(); if (p < 1) { x.fillStyle = '#5cabf6'; x.fillRect(w * e - 2, 0, 3, h); } }
      if (!now) { backdrop(x, w, h, t); write(x, L.note || 'Choose a file', w / 2, h / 2, w * 0.76, h * 0.42, '#d5eef0', 1, h * 0.1); if (L.busy) { x.strokeStyle = '#5cabf6'; x.lineWidth = Math.max(2, h / 60); x.beginPath(); x.arc(w / 2, h * 0.8, h * 0.06, t * 5, t * 5 + 4.2); x.stroke(); } }
      if (mini && now && L.kind === 'video' && !s.play) { x.fillStyle = 'rgba(2,12,17,.6)'; x.beginPath(); x.arc(w / 2, h / 2, h * 0.14, 0, TAU); x.fill(); x.fillStyle = '#f2ffff'; x.beginPath(); x.moveTo(w / 2 - h * 0.045, h / 2 - h * 0.07); x.lineTo(w / 2 + h * 0.075, h / 2); x.lineTo(w / 2 - h * 0.045, h / 2 + h * 0.07); x.fill(); }
    }
    else { backdrop(x, w, h, t); write(x, L.title, w / 2, h * 0.47, w * 0.6, h * 0.34, '#f2ffff', 1, h * 0.15); font(x, h * 0.07, 400); x.fillStyle = '#95bdc2'; x.fillText('LCD ready', w / 2, h * 0.76); }
    x.restore();
  }

  /* the small LCD inside the hall picture: the song name in the song's own colour */
  function card(x, w, h, t, o) {
    x.save(); x.fillStyle = '#02090d'; x.fillRect(0, 0, w, h); if (o.black) { x.restore(); return; }
    const rgb = (o.rgb || [53, 220, 211]).join(','), g = x.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, w * 0.7); g.addColorStop(0, `rgba(${rgb},.5)`); g.addColorStop(1, `rgba(${rgb},.08)`); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (o.test) { const n = 8; for (let i = 0; i < n; i++) { x.fillStyle = `hsl(${i * 45},75%,${46 + 8 * Math.sin(t * 2 + i)}%)`; x.fillRect(w * i / n, h * 0.8, w / n + 1, h * 0.2); } }
    x.lineWidth = Math.max(1, h / 120); for (let i = 0; i < 4; i++) { const r = h * (0.3 + i * 0.16 + 0.03 * Math.sin(t * 1.4 + i)), a = t * (i % 2 ? -0.3 : 0.24) + i; x.strokeStyle = `rgba(${rgb},${0.5 - i * 0.1})`; x.beginPath(); x.arc(w / 2, h / 2, r, a, a + 2.2); x.stroke(); x.beginPath(); x.arc(w / 2, h / 2, r, a + 3.2, a + 4.8); x.stroke(); }
    const sub = o.file || o.sub; write(x, o.title, w / 2, h * (sub ? 0.44 : 0.5), w * 0.84, h * (sub ? 0.46 : 0.56), '#ffffff', 9, h * 0.22); if (sub) write(x, sub, w / 2, h * 0.76, w * 0.8, h * 0.16, `rgb(${rgb})`, 9, h * 0.1);
    x.restore();
  }

  root.Lcd = Object.assign(L, { update, paint, card, setFull, live: () => L.state.src === 'count' || L.state.src === 'clock' || (video && !video.paused) });
})(window);
