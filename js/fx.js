/* fx.js: the moving pictures. Every picture reads its values from FX.V, which app.js keeps up to date,
   so what moves on the screen is what is set in the system. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, PI = Math.PI, FONT = 'Oxanium,"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', BIG = 'Orbitron,' + FONT;
  const INK = '227,248,248', DIM = '149,189,194', TEAL = '53,220,211', BLUE = '92,171,246', AMBER = '255,178,54', RED = '255,107,110', LINE = '43,116,129';
  const c = (rgb, a) => `rgba(${rgb},${a === undefined ? 1 : a})`, mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const born = performance.now(), kept = new Map(), items = [];
  const FX = { V: null, motion: true, touch() { stale = true; } };
  let stale = true, last = 0, seenAt = 0, gap = 1 / 60, checked = 0, pace = 1 / 62, cost = 4, sharp = Math.min(2, devicePixelRatio || 1);

  function ease(key, to, dt, rate) {
    let v = kept.get(key); if (v === undefined) v = FX.motion ? 0 : to;
    v = FX.motion ? v + (to - v) * (1 - Math.exp(-dt * (rate || 6))) : to; kept.set(key, v); return v;
  }
  function text(x, s, px, py, size, color, align, weight) { x.font = `${weight || 400} ${size}px ${FONT}`; x.fillStyle = color; x.textAlign = align || 'left'; x.textBaseline = 'middle'; x.fillText(typeof s === 'string' ? Lang.t(s) : s, px, py); }
  function line(x, x1, y1, x2, y2, color, w) { x.strokeStyle = color; x.lineWidth = w || 1; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); }
  function arc(x, px, py, r, a, b, color, w) { x.strokeStyle = color; x.lineWidth = w || 1; x.beginPath(); x.arc(px, py, Math.max(0, r), a, b); x.stroke(); }
  function disc(x, px, py, r, color) { x.fillStyle = color; x.beginPath(); x.arc(px, py, Math.max(0, r), 0, TAU); x.fill(); }
  function glow(x, px, py, r, rgb, a) { const g = x.createRadialGradient(px, py, 0, px, py, Math.max(0.1, r)); g.addColorStop(0, c(rgb, a)); g.addColorStop(1, c(rgb, 0)); x.fillStyle = g; x.beginPath(); x.arc(px, py, Math.max(0.1, r), 0, TAU); x.fill(); }

  /* ---------- the loop: draws only pictures you can see, and slows down on a weak phone ---------- */
  const seen = new IntersectionObserver(es => es.forEach(e => { const it = items.find(i => i.cv === e.target); if (it) { it.on = e.isIntersecting; stale = true; } }), { rootMargin: '60px' });
  const sized = new ResizeObserver(es => es.forEach(e => { const it = items.find(i => i.cv === e.target); if (it) size(it); }));
  function size(it) {
    const w = it.cv.clientWidth, h = it.cv.clientHeight; if (!w || !h) { it.w = 0; return; }
    if (it.w === w && it.h === h && it.k === sharp) return;
    it.w = w; it.h = h; it.k = sharp; it.cv.width = Math.round(w * sharp); it.cv.height = Math.round(h * sharp); stale = true;
  }
  FX.add = (cv, paint) => { if (!cv) return; const it = { cv, x: cv.getContext('2d'), paint, on: true, w: 0, h: 0 }; items.push(it); size(it); seen.observe(cv); sized.observe(cv); return it; };
  FX.drop = cv => { const i = items.findIndex(k => k.cv === cv); if (i >= 0) { seen.unobserve(cv); sized.unobserve(cv); items.splice(i, 1); } };
  function loop(t) {
    requestAnimationFrame(loop);
    const since = (t - seenAt) / 1000; seenAt = t; if (since < 0.25) gap += (since - gap) * 0.04;
    if (t - checked > 1500) { checked = t; if (gap > 1 / 38 && t > 2500) { if (sharp > 1) { sharp = Math.max(1, sharp - 0.5); items.forEach(size); } else slow = 1 / 31; } }   /* a tired phone gets lighter pictures */
    const dt = (t - last) / 1000; if (document.hidden || !FX.V || dt < pace * 0.9) return;
    if (!FX.motion && !stale && !Spectrum.view.on && !(Lcd.live() && dt > 0.2)) return;
    last = t; stale = false; const d = Math.min(0.08, dt), T = FX.motion ? (t - born) / 1000 : 2.4, a = performance.now();
    Spectrum.paint(d);
    for (const it of items) if (it.on && it.w) { it.x.setTransform(it.k, 0, 0, it.k, 0, 0); it.x.clearRect(0, 0, it.w, it.h); it.paint(it.x, it.w, it.h, T, d); }
    cost += (performance.now() - a - cost) * 0.05;
    pace = Math.max(slow, cost > 20 ? 1 / 22 : cost > 11 ? 1 / 32 : 1 / 62);
    if (cost > 26 && sharp > 1) { sharp = 1; cost = 12; items.forEach(size); }
  }
  let slow = 0; requestAnimationFrame(loop);
  FX.stats = () => ({ ms: Math.round(cost * 10) / 10, fps: Math.round(1 / pace), sharp });
  let opened = 0; Boot.onOpen(() => { opened = performance.now(); });
  const boot = () => FX.motion ? opened ? clamp((performance.now() - opened) / 1300, 0, 1) : 0 : 1;
  FX.decode = els => els.forEach(el => { if (!el) return; el.classList.remove('dec'); void el.offsetWidth; el.classList.add('dec'); el.addEventListener('animationend', () => el.classList.remove('dec'), { once: true }); });

  /* ---------- logo ---------- */
  FX.logo = (x, w, h, t) => {
    const m = w / 2, lv = FX.V.level; arc(x, m, m, m * 0.88, t * 0.8, t * 0.8 + 4.4, c(TEAL), 2); arc(x, m, m, m * 0.64, -t * 1.2, -t * 1.2 + 3.4, c(BLUE), 2);
    disc(x, m, m, m * (0.24 + 0.1 * lv * (0.5 + 0.5 * Math.sin(t * 9))), c(INK)); arc(x, m, m, m * 0.42, t * 2, t * 2 + 1.7, c(AMBER), 2);
  };

  /* ---------- the big stage picture ---------- */
  const haze = Array.from({ length: 34 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, s: 0.4 + (i * 0.13) % 0.6 }));
  function beamShape(x, x0, y0, x1, y1, rx, w0) {
    const a = Math.atan2(y1 - y0, x1 - x0) + PI / 2, ca = Math.cos(a), sa = Math.sin(a); x.beginPath(); x.moveTo(x0 - ca * w0, y0 - sa * w0); x.lineTo(x0 + ca * w0, y0 + sa * w0); x.lineTo(x1 + rx, y1); x.lineTo(x1 - rx, y1); x.closePath();
  }
  function spot(x, px, py, rx, ry, rgb, a, gobo, t) {
    x.save(); x.translate(px, py); x.scale(1, ry / rx);
    if (gobo === 'Dots') for (let i = 0; i < 7; i++) { const q = i ? i / 6 * TAU + t : 0, r = i ? rx * 0.6 : 0; disc(x, Math.cos(q) * r, Math.sin(q) * r, rx * 0.22, c(rgb, a)); }
    else if (gobo === 'Star') { x.fillStyle = c(rgb, a); x.beginPath(); for (let i = 0; i < 10; i++) { const q = i / 10 * TAU + t * 0.5, r = i % 2 ? rx * 0.42 : rx; x.lineTo(Math.cos(q) * r, Math.sin(q) * r); } x.fill(); }
    else if (gobo === 'Bars') { x.beginPath(); x.arc(0, 0, rx, 0, TAU); x.clip(); x.rotate(t * 0.4); x.fillStyle = c(rgb, a); for (let i = -2; i <= 2; i++) x.fillRect(i * rx * 0.42 - rx * 0.12, -rx, rx * 0.24, rx * 2); }
    else if (gobo === 'Swirl') for (let i = 0; i < 4; i++) arc(x, 0, 0, rx * (0.25 + i * 0.22), t * 1.5 + i, t * 1.5 + i + 3.6, c(rgb, a), rx * 0.12);
    else glow(x, 0, 0, rx, rgb, a);
    x.restore();
  }
  function scene(x, S, t, dt) {
    const V = FX.V.look || FX.V, amb = ease('amb', clamp(V.lux / 340, 0, 1), dt, 4), bpm = V.bpm || 90;
    let g = x.createLinearGradient(0, -S, 0, S); g.addColorStop(0, '#0b3947'); g.addColorStop(0.62, '#061f29'); g.addColorStop(1, '#020d13'); x.fillStyle = g; x.fillRect(-S, -S, 2 * S, 2 * S);
    x.lineWidth = 1; x.strokeStyle = c(TEAL, 0.1); x.beginPath(); for (let i = -9; i <= 9; i++) { x.moveTo(i * S * 0.06, S * 0.36); x.lineTo(i * S * 0.34, S); } for (let i = 0; i < 6; i++) { const y = S * (0.36 + 0.64 * Math.pow(((i + (t * 0.12) % 1) / 6), 1.8)); x.moveTo(-S, y); x.lineTo(S, y); } x.stroke();
    if (amb > 0.01) { g = x.createLinearGradient(0, -S, 0, S); g.addColorStop(0, `rgba(255,232,190,${0.32 * amb})`); g.addColorStop(1, `rgba(255,232,190,${0.07 * amb})`); x.fillStyle = g; x.fillRect(-S, -S, 2 * S, 2 * S); }
    /* ceiling lamps, one per light row */
    V.zones.forEach((z, i) => {
      const n = V.zones.length, px = (i - (n - 1) / 2) * S * Math.min(0.4, 1.4 / n), py = -S * 0.64, k = ease('zl' + z.id, z.on ? 1 : 0, dt, z.on ? 5 : 9), flick = z.on && k < 0.93 && k > 0.05 ? (Math.sin(t * 71 + i) > 0 ? 1 : 0.35) : 1, a = k * flick;
      if (a > 0.02) { x.fillStyle = (g = x.createLinearGradient(0, py, 0, py + S * 0.9), g.addColorStop(0, `rgba(255,226,170,${0.34 * a})`), g.addColorStop(1, 'rgba(255,226,170,0)'), g); x.beginPath(); x.moveTo(px - S * 0.09, py); x.lineTo(px + S * 0.09, py); x.lineTo(px + S * 0.27, py + S * 0.9); x.lineTo(px - S * 0.27, py + S * 0.9); x.fill(); }
      x.fillStyle = a > 0.05 ? `rgba(255,${Math.round(mix(120, 238, a))},${Math.round(mix(90, 205, a))},1)` : '#1b4552'; x.fillRect(px - S * 0.09, py - S * 0.018, S * 0.18, S * 0.03); line(x, px, py - S * 0.02, px, -S, c(LINE, 0.6));
    });
    /* truss */
    const ty = -S * 0.47; line(x, -S * 0.86, ty, S * 0.86, ty, c(DIM, 0.6), 1.5); line(x, -S * 0.86, ty + S * 0.06, S * 0.86, ty + S * 0.06, c(DIM, 0.6), 1.5); x.beginPath(); for (let i = 0; i <= 28; i++) x.lineTo(-S * 0.86 + i * S * 1.72 / 28, ty + (i % 2 ? S * 0.06 : 0)); x.strokeStyle = c(DIM, 0.3); x.lineWidth = 1; x.stroke();
    /* LCD */
    const lw = S * 0.8, lh = lw * 9 / 16, lx = -lw / 2, ly = -S * 0.32; if (!V.lcd.black) { const p = 0.10 + 0.02 * Math.sin(t * 2); glow(x, 0, ly + lh / 2, lw * 0.85, BLUE, p); }
    x.fillStyle = '#0a1a20'; x.fillRect(lx - S * 0.022, ly - S * 0.022, lw + S * 0.044, lh + S * 0.044);
    x.save(); x.translate(lx, ly); x.beginPath(); x.rect(0, 0, lw, lh); x.clip(); Lcd.card(x, lw, lh, t, V.lcd); x.fillStyle = c(INK, 0.05); x.fillRect(0, ((t * 0.22) % 1.2 - 0.1) * lh, lw, lh * 0.1); x.restore();
    x.strokeStyle = c(BLUE, 0.75); x.lineWidth = 1.5; x.strokeRect(lx - S * 0.022, ly - S * 0.022, lw + S * 0.044, lh + S * 0.044);
    /* stage floor */
    x.fillStyle = '#0c2c37'; x.beginPath(); x.moveTo(-S * 0.7, S * 0.3); x.lineTo(S * 0.7, S * 0.3); x.lineTo(S * 0.84, S * 0.43); x.lineTo(-S * 0.84, S * 0.43); x.fill(); x.fillStyle = '#082029'; x.fillRect(-S * 0.84, S * 0.43, S * 1.68, S * 0.05); line(x, -S * 0.84, S * 0.43, S * 0.84, S * 0.43, c(TEAL, 0.55), 1.5);
    /* speakers with sound rings */
    const lv = ease('lv', V.level, dt, 5), beat = lv * Math.pow(0.5 + 0.5 * Math.cos(t * bpm / 60 * TAU), 2);
    for (const s of [-1, 1]) {
      const px = s * S * 0.62, py = S * 0.09, bw = S * 0.17, bh = S * 0.34; x.fillStyle = '#04161d'; x.fillRect(px - bw / 2 - 2, py - bh / 2 - 2, bw + 4, bh + 4); g = x.createLinearGradient(px - bw / 2, 0, px + bw / 2, 0); g.addColorStop(0, '#164453'); g.addColorStop(1, '#0b2833'); x.fillStyle = g; x.fillRect(px - bw / 2, py - bh / 2, bw, bh);
      disc(x, px, py + bh * 0.17, bw * 0.4, '#04161d'); arc(x, px, py + bh * 0.17, bw * 0.4, 0, TAU, c(TEAL, 0.7), 1.3); disc(x, px, py + bh * 0.17, bw * (0.24 + 0.07 * beat), '#1d5a69'); disc(x, px, py + bh * 0.17, bw * 0.1, c(TEAL, 0.5 + 0.5 * beat)); x.fillStyle = '#04161d'; x.fillRect(px - bw * 0.3, py - bh * 0.38, bw * 0.6, bh * 0.17); line(x, px, py + bh / 2, px, S * 0.36, c(DIM, 0.7), 3);
      for (let i = 0; i < 4 && lv > 0.02; i++) { const k = ((t * bpm / 240 + i / 4) % 1), r = bw * 0.5 + k * S * 0.62; arc(x, px, py + bh * 0.1, r, s < 0 ? -0.5 : PI - 0.9, s < 0 ? 0.9 : PI + 0.5, c(TEAL, (1 - k) * lv * 0.75), 1.4 + lv * 1.4); }
    }
    /* mics on stands */
    V.mics.slice(0, 4).forEach((m, i, all) => { const px = (i - (all.length - 1) / 2) * S * 0.17, on = m.open, py = S * 0.17; line(x, px, py, px, S * 0.385, c(DIM, 0.9), 1.6); line(x, px - S * 0.035, S * 0.39, px + S * 0.035, S * 0.39, c(DIM, 0.9), 1.6); disc(x, px, py - S * 0.012, S * 0.019, on ? c(TEAL) : '#38626b'); if (on) arc(x, px, py - S * 0.012, S * (0.03 + 0.03 * ((t * 0.9 + i * 0.3) % 1)), 0, TAU, c(TEAL, 0.8 * (1 - (t * 0.9 + i * 0.3) % 1)), 1.2); });
    /* moving heads and beams */
    x.save(); x.globalCompositeOperation = 'lighter'; const poses = V.heads.map((h, i) => { const p = Calc.pose(h, t, i * PI); return { h, x: ease('hx' + h.id, p.x, dt, 7), y: ease('hy' + h.id, p.y, dt, 7), a: ease('ha' + h.id, h.on ? Math.sqrt(h.dim / 100) : 0, dt, 6) }; });   /* eyes see 25% as about half */
    poses.forEach((p, i) => {
      const n = poses.length, x0 = (n === 1 ? 0 : mix(-0.46, 0.46, i / (n - 1))) * S, y0 = ty + S * 0.13; p.x0 = x0; p.y0 = y0; p.x1 = clamp(x0 * 0.35 + p.x * S * 0.72, -S, S); p.y1 = S * (0.4 + p.y * 0.42);
      const rgb = p.h.rgb.join(','), flash = p.h.strobe > 0 && FX.motion ? (Math.sin(t * (6 + p.h.strobe * 0.12)) > 0 ? 1 : 0.12) : 1, a = p.a * flash; if (a < 0.01) return; const rx = S * 0.17;
      const g2 = x.createLinearGradient(x0, y0, p.x1, p.y1); g2.addColorStop(0, c(rgb, 0.78 * a)); g2.addColorStop(1, c(rgb, 0.1 * a)); x.fillStyle = g2; beamShape(x, x0, y0, p.x1, p.y1, rx, S * 0.016); x.fill(); x.fillStyle = c(rgb, 0.12 * a); beamShape(x, x0, y0, p.x1, p.y1, rx * 0.4, S * 0.01); x.fill();
      spot(x, p.x1, p.y1, rx, rx * 0.36, rgb, 0.8 * a, p.h.gobo, t); glow(x, x0, y0, S * 0.12, rgb, 0.8 * a);
    });
    x.restore();
    poses.forEach(p => { const a = Math.atan2(p.y1 - p.y0, p.x1 - p.x0) - PI / 2; x.save(); x.translate(p.x0, p.y0 - S * 0.02); x.fillStyle = '#0f3947'; x.fillRect(-S * 0.045, -S * 0.07, S * 0.09, S * 0.035); line(x, -S * 0.052, -S * 0.04, -S * 0.052, S * 0.02, c(DIM), 2); line(x, S * 0.052, -S * 0.04, S * 0.052, S * 0.02, c(DIM), 2); x.translate(0, S * 0.012); x.rotate(a); x.fillStyle = '#1a5262'; x.fillRect(-S * 0.038, -S * 0.045, S * 0.076, S * 0.085); x.fillStyle = p.h.on ? c(p.h.rgb.join(','), 0.4 + 0.6 * p.a) : '#04161d'; x.fillRect(-S * 0.03, S * 0.03, S * 0.06, S * 0.016); x.restore(); });
    /* people */
    if (V.people) for (let r = 0; r < 2; r++) { const y = S * (0.71 + r * 0.15), n = 9 - r, gap = S * 0.2; for (let i = 0; i < n; i++) { const px = (i - (n - 1) / 2) * gap, bob = Math.sin(t * 1.3 + i * 1.7 + r) * S * 0.004 * (1 + 4 * lv), k = Math.round(mix(10, 46, amb)); x.fillStyle = `rgb(${k - 6},${k + 14},${k + 22})`; x.beginPath(); x.arc(px, y + bob, S * 0.045, 0, TAU); x.fill(); x.beginPath(); x.ellipse(px, y + S * 0.115 + bob, S * 0.078, S * 0.075, 0, PI, 0); x.fill(); arc(x, px, y + bob, S * 0.045, -2.6, -0.5, c(TEAL, 0.32), 1.2); } }
    haze.forEach(p => { const px = ((p.x + t * 0.008 * p.s) % 1) * 2 - 1, py = ((p.y - t * 0.014 * p.s) % 1 + 1) % 1 * 2 - 1; disc(x, px * S, py * S, 1 * p.s + 0.3, c(INK, 0.28 * p.s)); });
  }
  /* on top of the 3D hall: a ring that stays on the LCD, scales for light and sound, and a line from each person to what they look after */
  const ROLE = [['song', '195,155,255'], ['lcd', BLUE], ['light', AMBER], ['sound', TEAL]], tagAt = {}; let wasNear = null;
  function over(x, w, h, t, dt) {
    const V = FX.V, K = V.look || V, P = Hall.places(), me = root.Team ? Team.me : '', e = 1 - Math.pow(1 - boot(), 3), small = w < 520, inside = p => p.front && p.x > -40 && p.x < w + 40 && p.y > -30 && p.y < h + 30;
    /* four corners, like a camera */
    const m = small ? 11 : 16, q = small ? 15 : 22; x.strokeStyle = c(TEAL, 0.55 * e); x.lineWidth = 1.5; x.beginPath(); for (const [px, py, sx, sy] of [[w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { x.moveTo(px + sx * q, py); x.lineTo(px, py); x.lineTo(px, py + sy * q); } x.stroke();
    if (Hall.split) { (FX.tags || []).forEach(el => { el.style.visibility = 'hidden'; }); FX.tagNew(); const px = Hall.split * w; line(x, px, 0, px, h, c(INK, 0.9), 2); disc(x, px, h * 0.5, 17, 'rgba(3,15,21,.85)'); arc(x, px, h * 0.5, 17, 0, TAU, c(TEAL), 1.6); x.strokeStyle = c(INK); x.lineWidth = 2; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(px + s * 4, h * 0.5 - 5); x.lineTo(px + s * 9, h * 0.5); x.lineTo(px + s * 4, h * 0.5 + 5); } x.stroke(); text(x, Lang.t('Level {}', 0), Math.max(46, px - 46), 26, 16, c(INK), 'center', 600); text(x, Lang.t('Level {}', Hall.level), Math.min(w - 46, px + 46), 26, 16, c(INK), 'center', 600); return; }
    /* the ring */
    const see = ease('ov', inside(P.lcd) && Hall.view !== 'singer' ? 1 : 0, dt, 4) * e, R = clamp(P.lcd.half * 1.55, small ? 46 : 70, Math.min(w, h) * 0.47), cx = P.lcd.x, cy = P.lcd.y;
    if (see > 0.01) {
      const frac = ease('ring', V.ring, dt, 3), sec = new Date().getSeconds(), th = Math.max(3, R * 0.045); x.lineWidth = th;
      for (let i = 0; i < 60; i++) { const a = i / 60 * TAU - PI / 2, lit = i / 60 < frac, now = i === sec; x.strokeStyle = now ? c(INK, see) : lit ? c(V.soon ? AMBER : TEAL, (0.5 + 0.35 * Math.sin(t * 2 - i * 0.25)) * see) : c(INK, 0.11 * see); x.beginPath(); x.arc(cx, cy, R * 1.12, a + 0.016, a + TAU / 60 - 0.016); x.stroke(); }
      arc(x, cx, cy, R * 1.05, 0, TAU * e, c(TEAL, 0.4 * see), 1); x.setLineDash([R * 0.05, R * 0.035]); arc(x, cx, cy, R * 1.2, -t * 0.09, -t * 0.09 + TAU * e, c(INK, 0.22 * see), 1); x.setLineDash([]);
      for (let i = 0; i < 3; i++) { const a = t * (0.35 + i * 0.12) * (i % 2 ? -1 : 1) + i * 2.1, r = R * (i === 1 ? 1.05 : 1.2); disc(x, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.4, c([AMBER, TEAL, BLUE][i], see)); arc(x, cx, cy, r, a - (i % 2 ? -0.35 : 0.35), a, c([AMBER, TEAL, BLUE][i], 0.75 * see), 1.8); }
      const say = ease('sayit', K.mood ? 1 : 0, dt, 4) * see; if (say > 0.02) for (const s of [-1, 1]) {      /* light on the left, sound on the right, with the numbers from the note */
        const v = s < 0 ? ease('sl', clamp(K.mood && K.heads[0] ? K.heads[0].dim / 100 : K.lux / 340, 0, 1), dt, 4) : ease('sr', clamp(K.level, 0, 1), dt, 4), rgb = s < 0 ? AMBER : TEAL, r = R * 1.3, a0 = 0.62, at = a => s < 0 ? PI - a : a;
        x.lineCap = 'round'; x.lineWidth = Math.max(2.5, R * 0.03); x.strokeStyle = c(INK, 0.16 * say); x.beginPath(); x.arc(cx, cy, r, at(a0), at(-a0), s > 0); x.stroke(); x.strokeStyle = c(rgb, 0.95 * say); x.beginPath(); x.arc(cx, cy, r, at(a0), at(a0 - 2 * a0 * Math.max(0.01, v)), s > 0); x.stroke(); x.lineCap = 'butt';
        if (cx + s * (r + 6) > 4 && cx + s * (r + 6) < w - 4) text(x, s < 0 ? `${K.heads[0] ? K.heads[0].dim : 0}%` : `${K.db || 0} dB`, cx + Math.cos(at(a0)) * r + s * (small ? 6 : 10), cy - Math.sin(a0) * r - 11, small ? 12.5 : 14, c(rgb, 0.95 * say), 'center', 500);
      }
    }
    /* names, and lines from each person to their part of the hall */
    const want = P.near ? w * 0.62 : w - 50, head = P.heads.length ? P.heads.reduce((a, b) => Math.abs(b.x - want) < Math.abs(a.x - want) ? b : a) : P.lcd, box = inside(P.boxes[1]) ? P.boxes[1] : P.boxes[0], to = [P.near ? K.mood ? P.song : P.boxes[0] : P.foot, P.top, head, box], near = P.near;
    if (near !== wasNear) { wasNear = near; ROLE.forEach(([id]) => kept.set('tg' + id, 0)); }      /* names go out while the camera flies, and come back at the new place */
    const all = ROLE.map(([id, rgb], i) => {
      const el = (FX.tags || [])[i], home = P.crew[i], thing = to[i], mine = me === id, tw = el ? el.offsetWidth : 80, th = el ? el.offsetHeight : 34, p = near ? home : thing, vis = Hall.view !== 'singer' && inside(p) && (near || !(id === 'song' && !K.mood));
      return { id, rgb, i, el, thing, mine, tw, th, vis, k: ease('tg' + id, vis ? 1 : 0, dt, vis ? 5 : 16) * e, x: clamp(p.x, tw / 2 + 5, w - tw / 2 - 5), y: clamp(p.y - (near ? 7 : 15), th + 6, h - 8) };
    });
    const row = all.filter(q => q.vis);
    if (near) {                                                       /* one row: push right, then back inside the picture */
      row.sort((a, b) => a.x - b.x); row.forEach((q, i) => { if (i) q.x = Math.max(q.x, row[i - 1].x + (row[i - 1].tw + q.tw) / 2 + 6); }); let end = w - 5; for (let i = row.length - 1; i >= 0; i--) { row[i].x = Math.min(row[i].x, end - row[i].tw / 2); end = row[i].x - row[i].tw / 2 - 6; }
    } else ['lcd', 'light', 'sound', 'song'].map(id => row.find(q => q.id === id)).filter(Boolean).forEach((q, i, l) => {      /* a name that would cover another one moves below it */
      for (let go = 0; go < 4; go++) for (const z of l.slice(0, i)) if (Math.abs(q.x - z.x) < (q.tw + z.tw) / 2 + 6 && q.y - q.th < z.y + 5 && q.y > z.y - z.th - 5) q.y = z.y + q.th + 6;
    });
    for (const q of all) {
      const { id, rgb, i, el, thing, mine, k, x: x2, y: y2 } = q;
      if (el) { const o = tagAt[id] || (tagAt[id] = {}), a = Math.round(x2 * 2) / 2, b = Math.round(y2 * 2) / 2, al = Math.round(k * (near && me && !mine ? 0.45 : 1) * 50) / 50; if (q.vis && (o.a !== a || o.b !== b)) { o.a = a; o.b = b; el.style.transform = `translate(${a}px,${b}px) translate(-50%,-100%)`; } if (o.k !== al) { o.k = al; el.style.opacity = al; el.style.visibility = al < 0.05 ? 'hidden' : 'visible'; } }
      if (k < 0.02) continue;
      if (near && inside(thing)) {
        const x0 = x2, y0 = y2 - q.th - 3, x1 = thing.x, y1 = thing.y, qx = mix(x0, x1, 0.16), qy = mix(y0, y1, 0.86), a = ease('ln' + id, me ? (mine ? 1 : 0.2) : 0.62, dt, 4) * k, g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, c(rgb, 0.12 * a)); g.addColorStop(1, c(rgb, 0.95 * a)); x.strokeStyle = g; x.lineWidth = mine ? 2.2 : 1.4; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(qx, qy, x1, y1); x.stroke();
        for (let j = 0; j < 2; j++) { const u = (t * 0.24 * (K.bpm || 90) / 90 + j / 2 + i * 0.13) % 1, v = 1 - u, px = v * v * x0 + 2 * v * u * qx + u * u * x1, py = v * v * y0 + 2 * v * u * qy + u * u * y1; glow(x, px, py, 9, rgb, 0.55 * a * Math.sin(u * PI)); disc(x, px, py, 1.9, c(INK, a * Math.sin(u * PI))); }
      }
      const marks = id === 'light' ? P.heads : id === 'sound' ? P.boxes : id === 'lcd' ? [P.top] : K.mood ? [P.song] : [], beat = (t * (K.bpm || 90) / 120 + i * 0.25) % 1, al = (near ? (me && !mine ? 0.15 : 0.7) : 0.9) * k, r = small ? 5.5 : 7.5;
      for (const z of marks) if (inside(z)) { x.strokeStyle = c(rgb, 0.9 * al); x.lineWidth = small ? 1.2 : 1.5; x.beginPath(); for (let j = 0; j < 4; j++) { const a = PI / 4 + j * PI / 2 + t * 0.35; x.moveTo(z.x + Math.cos(a - 0.42) * r, z.y + Math.sin(a - 0.42) * r); x.arc(z.x, z.y, r, a - 0.42, a + 0.42); } x.stroke(); if (K.mood) arc(x, z.x, z.y, r + beat * 11, 0, TAU, c(rgb, 0.4 * (1 - beat) * al), 1.2); }
    }
  }
  FX.tagNew = () => { for (const k in tagAt) delete tagAt[k]; };
  FX.stage = (x, w, h, t, dt) => {
    if (root.Hall && Hall.ok && Hall.place === 'eye') { over(x, w, h, t, dt); return; }
    const V = FX.V, K = V.look || V, cap = 0, R = Math.min(w / 2 - (w < 520 ? 14 : 58), (h - cap) / 2 - 8), k = boot(), e = 1 - Math.pow(1 - k, 3); x.save(); x.translate(w / 2, (h - cap) / 2);
    const S = R * 0.8; x.save(); x.beginPath(); x.arc(0, 0, S * e, 0, TAU); x.clip(); scene(x, S, t, dt); x.restore();
    arc(x, 0, 0, S * e, 0, TAU, c(TEAL, 0.8), 1.5);
    /* 60 blocks: time left to the next item in the plan, or the seconds */
    const frac = ease('ring', V.ring, dt, 3), sec = new Date().getSeconds();
    for (let i = 0; i < 60; i++) {
      if (i / 60 > e) break; const a = i / 60 * TAU - PI / 2, lit = i / 60 < frac, me = i === sec, big = i % 5 === 0;
      x.beginPath(); x.arc(0, 0, R * 0.94, a + 0.014, a + TAU / 60 - 0.014); x.arc(0, 0, R * (big ? 0.865 : 0.878), a + TAU / 60 - 0.014, a + 0.014, true); x.closePath();
      x.fillStyle = me ? c(INK) : lit ? c(V.soon ? AMBER : TEAL, 0.55 + 0.4 * Math.sin(t * 2 - i * 0.25) * 0.6) : c(LINE, 0.34); x.fill();
    }
    x.save(); x.rotate(t * 0.03); x.beginPath(); for (let i = 0; i < 120; i++) { const a = i / 120 * TAU, r0 = R * 0.965, r1 = R * (i % 10 ? 0.98 : 1); x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); } x.strokeStyle = c(DIM, 0.5); x.lineWidth = 1; x.stroke(); x.restore();
    x.setLineDash([R * 0.05, R * 0.03]); arc(x, 0, 0, R * 0.838, -t * 0.09, -t * 0.09 + TAU * e, c(TEAL, 0.35), 1); x.setLineDash([]);
    for (let i = 0; i < 3; i++) { const a = t * (0.35 + i * 0.12) * (i % 2 ? -1 : 1) + i * 2.1, r = R * (i === 1 ? 0.838 : 0.965); disc(x, Math.cos(a) * r, Math.sin(a) * r, 3, c([AMBER, TEAL, BLUE][i])); arc(x, 0, 0, r, a - (i % 2 ? -0.35 : 0.35), a, c([AMBER, TEAL, BLUE][i], 0.7), 2); }
    /* side scales: light on the left, sound on the right */
    if (w >= 520) for (const s of [-1, 1]) {
      const v = s < 0 ? ease('sl', clamp(K.mood ? K.heads[0].dim / 100 : K.lux / 340, 0, 1), dt, 4) : ease('sr', clamp(K.level, 0, 1), dt, 4), px = s * (R + 26), H = R * 1.1, rgb = s < 0 ? AMBER : TEAL;
      for (let i = 0; i <= 28; i++) { const y = H / 2 - i / 28 * H, on = i / 28 <= v; x.fillStyle = c(on ? rgb : LINE, on ? 0.9 : 0.5); x.fillRect(px - (s < 0 ? 0 : (i % 7 ? 9 : 15)), y - 1, i % 7 ? 9 : 15, 2); }
      const y = H / 2 - v * H; x.fillStyle = c(INK); x.beginPath(); x.moveTo(px + s * -3 + s * 6, y); x.lineTo(px + s * 14, y - 5); x.lineTo(px + s * 14, y + 5); x.fill(); text(x, s < 0 ? 'light' : 'sound', px + s * 4, H / 2 + 18, 14, c(DIM), 'center');
    }
    x.restore();
  };

  /* ---------- the glowing wave in its frame. It shows the real sound while the spectrum listens: low notes left, high notes right ---------- */
  const SILK = '127,238,224';
  FX.ribbon = (x, w, h, t, dt) => {
    const S = Spectrum.view, real = S.on, lv = ease('rib', real ? 0.8 : FX.V.level, dt, 4), small = w < 560, N = small ? 20 : 34, P = small ? 54 : 96, m = h * 0.56, l = 9, rr = w - 9, tp = 8, bt = h - 8, q = 15, hx = w * 0.3, dash = Math.min(46, w * 0.07), v0 = h * 0.42, v1 = h * 0.6;
    x.lineWidth = 2; x.strokeStyle = c('120,150,158', 0.75); x.beginPath();                      /* four corners with gaps, like the picture */
    x.moveTo(l, v0); x.lineTo(l, tp + q); x.quadraticCurveTo(l, tp, l + q, tp); x.lineTo(l + hx, tp); x.moveTo(rr - hx, tp); x.lineTo(rr - q, tp); x.quadraticCurveTo(rr, tp, rr, tp + q); x.lineTo(rr, v0); x.moveTo(rr, v1); x.lineTo(rr, bt - q); x.quadraticCurveTo(rr, bt, rr - q, bt); x.lineTo(rr - hx, bt); x.moveTo(l + hx, bt); x.lineTo(l + q, bt); x.quadraticCurveTo(l, bt, l, bt - q); x.lineTo(l, v1); x.stroke();
    x.lineWidth = 4; x.strokeStyle = c(INK, 0.75 + 0.25 * Math.sin(t * 2.2)); x.beginPath(); for (const y of [tp, bt]) { x.moveTo(l + hx - dash, y); x.lineTo(l + hx, y); x.moveTo(rr - hx, y); x.lineTo(rr - hx + dash, y); } x.stroke();
    const a = l + w * 0.045, b = rr - w * 0.045, A = h * (0.045 + 0.22 * lv), band = [];
    for (let j = 0; j <= P; j++) { const u = j / P; let g = 1; if (real) { const f = u * (S.bands.length - 1), i = Math.floor(f), d = mix(S.bands[i], S.bands[Math.min(i + 1, S.bands.length - 1)], f - i); g = 0.16 + 1.5 * clamp((d + 78) / 58, 0, 1); } band.push(Math.pow(Math.sin(u * PI), 0.62) * ease('rb' + j, g, dt, 11)); }
    const at = (p, j) => { const u = j / P; return m + band[j] * A * (Math.sin(u * 7.3 + t * 0.95 + p * 2.1) * (0.8 - p * 0.42) + Math.sin(u * 13.7 - t * 1.25 + p * 4.9) * (0.24 + 0.42 * p) + Math.sin(u * 26 + t * 2 + p * 8.5) * 0.2); };
    x.save(); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round'; let up = null;
    for (const [wd, al] of [[h * 0.2, 0.035], [h * 0.09, 0.06]]) { x.lineWidth = wd; x.strokeStyle = c(SILK, al * (0.5 + lv)); x.beginPath(); for (let j = 0; j <= P; j += 2) x.lineTo(mix(a, b, j / P), at(0.45, j)); x.stroke(); }
    for (let i = 0; i < N; i++) {
      const p = i / (N - 1), ys = band.map((_, j) => at(p, j)), k = 0.5 + 0.5 * Math.sin(p * 17 + t * 0.7);
      if (up) { x.fillStyle = c(SILK, 0.05 + 0.06 * k); x.beginPath(); for (let j = 0; j <= P; j++) x.lineTo(mix(a, b, j / P), ys[j]); for (let j = P; j >= 0; j--) x.lineTo(mix(a, b, j / P), up[j]); x.fill(); }
      x.lineWidth = 0.7 + 0.8 * k; x.strokeStyle = c(SILK, 0.13 + 0.3 * k * k); x.beginPath(); for (let j = 0; j <= P; j++) x.lineTo(mix(a, b, j / P), ys[j]); x.stroke(); up = ys;
    }
    const run = (t * 0.22) % 1, rj = Math.floor(run * P); glow(x, mix(a, b, run), at(0.45, rj), h * 0.16, SILK, 0.5 * Math.sin(run * PI) * (0.3 + lv)); x.restore();
  };

  /* ---------- radar: aim of the moving heads ---------- */
  FX.radarAt = (cv, e) => { const b = cv.getBoundingClientRect(), R = Math.min(b.width, b.height) / 2 - 20, px = (e.clientX - b.left - b.width / 2) / R, py = -(e.clientY - b.top - b.height / 2) / R, r = Math.min(1, Math.hypot(px, py)); return { pan: Math.round(Math.atan2(px, py) * 180 / PI), tilt: Math.round(r * 90) }; };
  FX.radar = (x, w, h, t, dt) => {
    const R = Math.min(w, h) / 2 - 20, V = FX.V; x.save(); x.translate(w / 2, h / 2);
    for (let i = 1; i <= 3; i++) arc(x, 0, 0, R * i / 3, 0, TAU, c(LINE, i === 3 ? 1 : 0.6), i === 3 ? 1.5 : 1); line(x, -R, 0, R, 0, c(LINE, 0.6)); line(x, 0, -R, 0, R, c(LINE, 0.6));
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r1 = R + (i % 6 ? 3 : 7); line(x, Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * r1, Math.sin(a) * r1, c(DIM, 0.55)); }
    const s = t * 0.9; for (let i = 0; i < 26; i++) { x.fillStyle = c(TEAL, 0.17 * (1 - i / 26)); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, s - (i + 1) * 0.035, s - i * 0.035 + 0.003); x.fill(); } line(x, 0, 0, Math.cos(s) * R, Math.sin(s) * R, c(TEAL, 0.8), 1.4);
    V.heads.forEach((hd, i) => {
      const p = Calc.pose(hd, t, i * PI), px = ease('rx' + hd.id, p.x, dt, 10) * R, py = -ease('ry' + hd.id, p.y, dt, 10) * R, rgb = hd.rgb.join(','), on = hd.on, mine = V.pick === hd.id || V.pick === 'all';
      if (on) { x.fillStyle = c(rgb, 0.13); const a = Math.atan2(py, px), q = Math.hypot(px, py); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, q, a - 0.14, a + 0.14); x.fill(); glow(x, px, py, 24, rgb, 0.7 * hd.dim / 100 + 0.15); }
      line(x, 0, 0, px, py, c(on ? rgb : DIM, 0.55)); disc(x, px, py, 9, '#04141b'); arc(x, px, py, 9, 0, TAU, c(on ? rgb : DIM), 2); text(x, String(i + 1), px, py + 0.5, 13, c(INK), 'center', 600);
      if (mine) { x.setLineDash([5, 4]); arc(x, px, py, 15, t, t + TAU, c(INK, 0.9), 1.4); x.setLineDash([]); }
      if (on) { const k = (t * 0.7 + i * 0.5) % 1; arc(x, px, py, 9 + k * 18, 0, TAU, c(rgb, 0.7 * (1 - k)), 1.4); }
    });
    text(x, 'Back', 0, -R - 13, 13, c(DIM), 'center'); text(x, 'Stage', 0, R + 14, 13, c(DIM), 'center'); x.restore();
  };

  /* ---------- the hall as a fan: loudness by distance ---------- */
  FX.fan = (x, w, h, t, dt) => {
    const V = FX.V, tall = h > 235, room = w - 104, r0 = h * 0.4, r1 = h * 1.04, oy = -h * 0.16, a0 = Math.max(PI * 0.24, Math.acos(clamp(room / 2 / (r1 + 12), 0, 1))), a1 = PI - a0, ox = w > 520 ? w * 0.44 : room / 2, rows = 9, sweep = (t * 0.42) % 1.25;
    for (let i = 0; i < rows; i++) {
      const u = i / (rows - 1), d = mix(V.first, V.last, u), lv = V.at(d), k = ease('fan' + i + tall, clamp((lv - 45) / 55, 0, 1), dt, 5), r = mix(r0, r1, u), n = 11 + i * 3, wave = Math.exp(-Math.pow((u - sweep) * 7, 2));
      for (let j = 0; j < n; j++) { const a = mix(a0, a1, j / (n - 1)); disc(x, ox + Math.cos(a) * r, oy + Math.sin(a) * r, 1.6 + 2.2 * k + wave * 1.6 * k, lv > 100.05 ? c(RED, 0.95) : c(TEAL, 0.16 + 0.66 * k + 0.3 * wave * k)); }
    }
    arc(x, ox, oy, r0 - 13, a0, a1, c(DIM, 0.8), 1.5); arc(x, ox, oy, r1 + 10, a0, a1, c(LINE), 1);
    for (const s of [-1, 1]) { const a = s < 0 ? a1 : a0; line(x, ox + Math.cos(a) * (r0 - 13), oy + Math.sin(a) * (r0 - 13), ox + Math.cos(a) * (r1 + 10), oy + Math.sin(a) * (r1 + 10), c(LINE), 1); }
    for (const s of [-1, 1]) { const px = ox + s * h * 0.17, py = 13; x.fillStyle = '#164453'; x.fillRect(px - 9, py - 11, 18, 23); disc(x, px, py + 3, 5 + 1.6 * V.level * Math.sin(t * 9), c(TEAL, 0.9)); }
    [[0, 'First row'], [0.5, 'Middle'], [1, 'Last row']].forEach(([u, name]) => {
      const d = mix(V.first, V.last, u), r = mix(r0, r1, u), a = a0 - 0.02, px = w > 520 ? ox + Math.cos(a) * r + 16 : w - 94, py = clamp(oy + Math.sin(a) * r, 16, h - 18), lv = V.at(d);
      text(x, V.silent ? 'no sound' : Math.round(lv) + ' dB', px, py - 8, 16, lv > 100.05 ? c(RED) : c(INK), 'left', 500); text(x, `${name}, ${Number(d.toFixed(1))} m`, px, py + 9, 13, c(DIM));
    });
  };

  /* ---------- room lights from above ---------- */
  FX.planHit = (cv, e) => { const b = cv.getBoundingClientRect(), n = FX.V.zones.length, top = 34, py = e.clientY - b.top - top, H = b.height - top - 8, i = Math.floor(py / (H / n)); return py > 0 && i >= 0 && i < n ? FX.V.zones[i] : null; };
  FX.plan = (x, w, h, t, dt) => {
    const V = FX.V, n = V.zones.length, top = 34, H = h - top - 8, rh = H / Math.max(1, n); x.strokeStyle = c(LINE); x.lineWidth = 1.5; x.strokeRect(4, 4, w - 8, h - 8);
    x.fillStyle = c(BLUE, V.lcd.black ? 0.25 : 0.65 + 0.2 * Math.sin(t * 2)); x.fillRect(w * 0.32, 8, w * 0.36, 5); text(x, 'LCD and stage', w / 2, 23, 13, c(DIM), 'center');
    V.zones.forEach((z, i) => {
      const y = top + i * rh, my = y + rh / 2, k = ease('zp' + z.id + (h > 230), z.on ? 1 : 0, dt, z.on ? 5 : 9), f = z.on && k < 0.9 && k > 0.05 && Math.sin(t * 64) < 0 ? 0.4 : 1, a = k * f, lamps = clamp(z.lamps, 1, 14), x0 = 14, x1 = w - 14;
      if (a > 0.01) { const g = x.createLinearGradient(0, y, 0, y + rh); g.addColorStop(0, 'rgba(255,205,110,0)'); g.addColorStop(0.5, `rgba(255,205,110,${(0.32 + 0.04 * Math.sin(t * 1.4 + i)) * a})`); g.addColorStop(1, 'rgba(255,205,110,0)'); x.fillStyle = g; x.fillRect(6, y, w - 12, rh); }
      const cell = (x1 - x0) / lamps, tube = Math.min(46, cell * 0.66); for (let j = 0; j < lamps; j++) { const px = x0 + cell * (j + 0.5), on = a > 0.05 && j / lamps <= k * 1.1; x.fillStyle = on ? `rgba(255,232,180,${0.35 + 0.65 * a})` : '#164050'; x.fillRect(px - tube / 2, my + 3, tube, 4); if (on) glow(x, px, my + 5, tube * 0.62, '255,205,110', 0.42 * a); }
      text(x, z.name, 14, my - 8, 14, z.on ? c(INK) : c(DIM), 'left', 500); text(x, z.on ? `${Math.round(z.lux)} lux` : 'off', w - 14, my - 8, 14, z.on ? c(AMBER) : c(DIM), 'right'); if (i) line(x, 8, y, w - 8, y, c(LINE, 0.45));
    });
  };

  /* ---------- lux gauge ---------- */
  FX.gauge = (x, w, h, t, dt) => {
    const V = FX.V, R = Math.min(w / 2 - 20, h - 34), cx = w / 2, cy = h - 16, max = Math.max(600, V.want.lux * 1.5, V.lux * 1.15), v = ease('gg', clamp(V.lux / max, 0, 1), dt, 4), tg = ease('gt', clamp(V.want.lux / max, 0, 1), dt, 4), a = u => PI + u * PI;
    for (let i = 0; i < 48; i++) { const u = i / 48, on = u < v; arc(x, cx, cy, R - 7, a(u) + 0.012, a(u + 1 / 48) - 0.012, on ? c(AMBER, 0.6 + 0.4 * Math.sin(t * 3 - i * 0.3) * 0.5) : c(LINE, 0.4), 14); }
    x.save(); x.translate(cx, cy); x.rotate(a(tg)); x.fillStyle = c(INK); x.beginPath(); x.moveTo(R + 2, 0); x.lineTo(R + 13, -6); x.lineTo(R + 13, 6); x.fill(); x.restore(); line(x, cx + Math.cos(a(tg)) * (R - 18), cy + Math.sin(a(tg)) * (R - 18), cx + Math.cos(a(tg)) * R, cy + Math.sin(a(tg)) * R, c(INK), 2);
    const wob = V.lux > 0 && FX.motion ? Math.sin(t * 7) * 0.004 : 0; line(x, cx + Math.cos(a(v + wob)) * R * 0.32, cy + Math.sin(a(v + wob)) * R * 0.32, cx + Math.cos(a(v + wob)) * (R - 20), cy + Math.sin(a(v + wob)) * (R - 20), c(AMBER), 2.5);
    text(x, String(Math.round(v * max)), cx, cy - R * 0.17, Math.max(26, R * 0.32), c(INK), 'center', 300); text(x, 'lux now', cx, cy + 4, 14, c(DIM), 'center'); text(x, '0', cx - R + 7, cy + 9, 13, c(DIM), 'center'); text(x, String(Math.round(max)), cx + R - 7, cy + 9, 13, c(DIM), 'center');
  };

  /* ---------- side view of a beam ---------- */
  FX.beam = (x, w, h, t, dt) => {
    const V = FX.V, b = V.beam, x0 = 34, x1 = w - 62, y = h / 2, half = Math.atan(b.spot / 2 / b.dist), px = Math.min(h * 0.44, Math.tan(half) * (x1 - x0)), r = ease('bmr', px, dt, 5), rgb = b.rgb.join(','), a = ease('bma', b.on ? 0.25 + 0.75 * b.dim / 100 : 0.14, dt, 5);
    const g = x.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, c(rgb, 0.75 * a)); g.addColorStop(1, c(rgb, 0.12 * a)); x.fillStyle = g; x.beginPath(); x.moveTo(x0, y - 4); x.lineTo(x1, y - r); x.lineTo(x1, y + r); x.lineTo(x0, y + 4); x.fill();
    for (let i = 0; i < 12; i++) { const u = (t * 0.35 + i / 12) % 1, px2 = mix(x0, x1, u), yy = y + Math.sin(i * 2.4) * mix(3, r * 0.85, u); disc(x, px2, yy, 1.5, c(rgb, 0.8 * a)); }
    x.fillStyle = '#1a5262'; x.fillRect(x0 - 24, y - 11, 24, 22); x.fillStyle = c(rgb, 0.5 + 0.5 * a); x.fillRect(x0 - 3, y - 9, 4, 18);
    line(x, x1, y - r, x1, y + r, c(INK), 2); line(x, x1 - 4, y - r, x1 + 4, y - r, c(INK), 2); line(x, x1 - 4, y + r, x1 + 4, y + r, c(INK), 2); text(x, `${b.spot.toFixed(1)} m`, x1 + 9, y, 16, c(INK), 'left', 500); line(x, x0, h - 10, x1, h - 10, c(LINE)); text(x, `${Number(b.dist)} m away`, (x0 + x1) / 2, h - 10, 14, c(DIM), 'center');
  };

  /* ---------- small bars behind a fader: a picture of the setting ---------- */
  FX.meter = id => (x, w, h, t, dt) => {
    const m = FX.V.chan(id), lv = ease('m' + id, m, dt, 6), n = Math.max(12, Math.floor(w / 9)), live = lv * (0.74 + 0.16 * Math.sin(t * 6.1 + id.charCodeAt(1)) + 0.1 * Math.sin(t * 13.7 + id.length));
    for (let i = 0; i < n; i++) { const u = i / n; x.fillStyle = u < live ? c(u > 0.92 ? RED : u > 0.8 ? AMBER : TEAL, 0.9) : c(LINE, 0.35); x.fillRect(u * w, 2, w / n - 2, h - 4); }
  };

  /* ---------- frequency spectrum ---------- */
  let hover = null; FX.hover = p => { hover = p; stale = true; };
  const NOTES = [[63, 'rumble'], [160, 'bass, boom'], [500, 'body, mud'], [2000, 'voice'], [5000, 'clear speech, bite'], [20000, 'air, hiss']];
  FX.spec = (x, w, h, t, dt) => {
    const S = Spectrum, v = S.view, L = 34, B = 26, T = 24, W = w - L - 6, H = h - B - T, fx = f => L + (Math.log2(f / 17.8) / Math.log2(22400 / 17.8)) * W, y = d => T + H * (1 - clamp((d + 96) / 88, 0, 1)), n = S.BANDS.length, bw = W / n;
    x.lineWidth = 1; for (const d of [-20, -40, -60, -80]) { line(x, L, y(d), w - 6, y(d), c(LINE, 0.45)); text(x, d, L - 6, y(d), 13, c(DIM), 'right'); }
    for (const f of w < 480 ? [50, 200, 1000, 5000] : [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]) { line(x, fx(f), T, fx(f), T + H, c(LINE, 0.3)); text(x, f >= 1000 ? f / 1000 + 'k' : f, fx(f), h - 12, 13, c(DIM), 'center'); }
    if (!v.on && FX.motion) { const sx = L + ((t * 0.16) % 1) * W; const g = x.createLinearGradient(sx - 90, 0, sx, 0); g.addColorStop(0, c(TEAL, 0)); g.addColorStop(1, c(TEAL, 0.16)); x.fillStyle = g; x.fillRect(Math.max(L, sx - 90), T, Math.min(90, sx - L), H); line(x, sx, T, sx, T + H, c(TEAL, 0.8)); }
    v.problems.filter(p => p.hi - p.lo < 15000).forEach((p, i) => { const a = fx(Math.max(20, p.lo)) - 3, b = Math.max(a + 10, fx(Math.min(20000, p.hi)) + 3), rgb = p.weight >= 70 ? RED : AMBER, k = 0.5 + 0.5 * Math.sin(t * 5); x.fillStyle = c(rgb, 0.1 + 0.1 * k); x.fillRect(a, T, b - a, H); x.strokeStyle = c(rgb, 0.6 + 0.4 * k); x.lineWidth = 1.5; x.strokeRect(a, T, b - a, H); });
    if (!v.on) {                                              /* resting: the shape of good sound, breathing softly */
      const good = S.target(v.kind), top = Math.max(...good); x.strokeStyle = c(INK, 0.7); x.setLineDash([6, 5]); x.lineDashOffset = -t * 12; x.lineWidth = 1.6;
      good.forEach((g, i) => { const d = -26 + (g - top) + 2.2 * Math.sin(t * 1.6 + i * 0.55); x.fillStyle = c(TEAL, 0.13); x.fillRect(L + i * bw + 1, y(d), bw - 2, T + H - y(d)); });
      x.beginPath(); good.forEach((g, i) => { if (S.BANDS[i] >= 100 && S.BANDS[i] <= 12500) x.lineTo(L + (i + 0.5) * bw, y(-26 + g - top)); }); x.stroke(); x.setLineDash([]);
    }
    if (v.on || v.bands.some(b => b > -88)) for (let i = 0; i < n; i++) {
      const f = S.BANDS[i], idle = !v.on && FX.motion ? -93 + 3 * Math.sin(t * 2 + i * 0.5) : -96, d = Math.max(v.bands[i], idle), px = L + i * bw + 1, top = y(d), bad = v.problems.find(p => p.hi - p.lo < 15000 && f * 1.12 >= p.lo && f / 1.12 <= p.hi), g = x.createLinearGradient(0, T + H, 0, top), rgb = bad ? (bad.weight >= 70 ? RED : AMBER) : TEAL;
      g.addColorStop(0, c(rgb, 0.25)); g.addColorStop(1, c(rgb, 0.95)); x.fillStyle = g; x.beginPath(); if (x.roundRect) x.roundRect(px, top, bw - 2, T + H - top, [3, 3, 0, 0]); else x.rect(px, top, bw - 2, T + H - top); x.fill(); if (v.on) { x.fillStyle = c(INK, 0.9); x.fillRect(px, y(v.caps[i]) - 3, bw - 2, 2); }
    }
    line(x, L, T + H, w - 6, T + H, c(DIM, 0.7));
    if (v.on && v.result && v.result.seconds > 2) { x.setLineDash([6, 5]); x.lineDashOffset = -t * 12; x.strokeStyle = c(INK, 0.75); x.lineWidth = 1.6; x.beginPath(); v.result.want.forEach((d, i) => { if (S.BANDS[i] >= 100 && S.BANDS[i] <= 12500) x.lineTo(L + (i + 0.5) * bw, y(d)); }); x.stroke(); x.setLineDash([]); text(x, 'dashed line: good sound', w - 8, 12, 13, c(DIM), 'right'); }
    else text(x, v.on ? 'listening' : `the shape of good ${v.kind === 'pink' ? 'test noise' : v.kind}`, w - 8, 12, 13, c(DIM), 'right');
    if (v.problems[0]) { const p = v.problems[0], rgb = p.weight >= 70 ? RED : AMBER; text(x, p.title, L + 2, 12, 15, c(rgb), 'left', 600); }
    if (hover && hover.x > L) { const i = clamp(Math.floor((hover.x - L) / bw), 0, n - 1), f = S.BANDS[i], what = NOTES.find(k => f <= k[0])[1], s = `${S.nice(f)}: ${v.on ? Math.round(v.bands[i]) + ' dB, ' : ''}${what}`; line(x, L + (i + 0.5) * bw, T, L + (i + 0.5) * bw, T + H, c(INK, 0.7)); x.font = `500 14px ${FONT}`; const tw = x.measureText(s).width + 18, tx = clamp(L + (i + 0.5) * bw - tw / 2, L, w - tw - 4); x.fillStyle = '#0f4e5c'; x.fillRect(tx, T + 6, tw, 26); text(x, s, tx + 9, T + 19, 14, c(INK), 'left', 500); }
  };

  /* ---------- phone, page, LCD: the way a file travels ---------- */
  FX.sending = 0;
  FX.link = names => (x, w, h, t, dt) => {
    const y = h * 0.42, n = names.length, busy = ease('ls', FX.sending, dt, 5), gap = (w - 90) / (n - 1), px = i => 45 + i * gap;
    for (let i = 0; i < n - 1; i++) { const a = px(i) + 27, b = px(i + 1) - 27; line(x, a, y, b, y, c(LINE), 1.5); const m = 5; for (let k = 0; k < m; k++) { const u = (t * (0.22 + busy * 0.8) + k / m) % 1, q = mix(a, b, u); x.fillStyle = c(busy > 0.3 ? AMBER : BLUE, Math.sin(u * PI)); x.fillRect(q - 4 - busy * 3, y - 2 - busy, 8 + busy * 6, 4 + busy * 2); } }
    names.forEach(([name, kind], i) => {
      const cx = px(i), p = 1 + 0.03 * Math.sin(t * 2 + i); arc(x, cx, y, 25 * p, t * 0.6 * (i % 2 ? -1 : 1), t * 0.6 * (i % 2 ? -1 : 1) + 4.9, c(BLUE, 0.85), 1.5); x.strokeStyle = c(INK); x.lineWidth = 1.7;
      if (kind === 'phone') { x.strokeRect(cx - 6, y - 11, 12, 22); line(x, cx - 2, y + 8, cx + 2, y + 8, c(INK), 1.5); }
      else if (kind === 'lcd') { x.strokeRect(cx - 13, y - 9, 26, 15); line(x, cx - 5, y + 10, cx + 5, y + 10, c(INK), 1.7); x.fillStyle = c(BLUE, 0.4 + 0.3 * Math.sin(t * 3)); x.fillRect(cx - 11, y - 7, 22, 11); }
      else if (kind === 'gear') { x.strokeRect(cx - 11, y - 10, 9, 20); arc(x, cx - 6.5, y + 3, 2.6, 0, TAU, c(INK), 1.5); x.beginPath(); x.moveTo(cx + 5, y - 9); x.lineTo(cx + 2, y + 10); x.moveTo(cx + 7, y - 9); x.lineTo(cx + 13, y + 10); x.stroke(); }
      else { x.strokeRect(cx - 11, y - 8, 22, 14); line(x, cx - 14, y + 9, cx + 14, y + 9, c(INK), 1.8); }
      text(x, name, cx, y + 43, 14, c(DIM), 'center');
    });
  };

  /* ---------- AI orb ---------- */
  FX.thinking = 0;
  const pts = Array.from({ length: 190 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 190, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  FX.orb = (x, w, h, t, dt) => {
    const R = Math.min(w, h) * 0.36, k = ease('orb', FX.thinking, dt, 3), sp = t * 0.35 + (kept.get('orbt') || 0); kept.set('orbt', (kept.get('orbt') || 0) + dt * k * 2.4); x.save(); x.translate(w / 2, h / 2); glow(x, 0, 0, R * 1.35, TEAL, 0.16 + 0.12 * k + 0.03 * Math.sin(t * 2));
    const ca = Math.cos(sp), sa = Math.sin(sp), small = R < 40; pts.forEach((p, i) => { if (small && i % 3) return; const wob = 1 + (0.05 + 0.2 * k) * Math.sin(t * (2 + 3 * k) + p[1] * 5 + p[0] * 3), X = p[0] * ca - p[2] * sa, Z = p[0] * sa + p[2] * ca, z = (Z + 1.6) / 2.6; disc(x, X * R * wob, p[1] * R * wob, (small ? 0.8 : 1) + 1.4 * z * (small ? 0.6 : 1), c(i % 5 ? TEAL : BLUE, 0.15 + 0.85 * z * z)); });
    for (let i = 0; i < 3; i++) { const a = t * (0.5 + i * 0.3 + k) * (i % 2 ? -1 : 1); arc(x, 0, 0, R * (1.14 + i * 0.09), a, a + 1.2 + i * 0.6, c([TEAL, BLUE, AMBER][i], 0.75), small ? 1 : 1.6); } x.restore();
  };

  /* ---------- DMX values leaving the PC ---------- */
  FX.dmx = (x, w, h, t, dt) => { const v = (Store.out && Store.out.dmx) || [], n = 48; for (let i = 0; i < n; i++) { const k = ease('d' + i, (v[i] || 0) / 255, dt, 12), bw = w / n; x.fillStyle = c(LINE, 0.35); x.fillRect(i * bw, 6, bw - 2, h - 26); x.fillStyle = c(BLUE, 0.9); x.fillRect(i * bw, 6 + (h - 26) * (1 - k), bw - 2, (h - 26) * k); if (i % 8 === 0) text(x, i + 1, i * bw, h - 8, 13, c(DIM)); } };

  root.FX = FX;
})(window);
