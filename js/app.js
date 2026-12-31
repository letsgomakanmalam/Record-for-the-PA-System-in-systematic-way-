/* app.js: the pages and buttons. Data lives in Store, sums in Calc, pictures in FX, the note for the day in Team. */
(function () {
  'use strict';
  const NAME = 'PA Team Notes', T = (s, ...v) => Lang.t(s, ...v);
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
  const pad = n => String(n).padStart(2, '0'), ico = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`, clamp = Calc.clamp;
  /* the glass icons made in Blender: a strip of 16 pictures, turned by the style sheet. LCD is the Monkey King, Lights is Kelip the firefly, Sound is the DJ */
  const ICON3 = { home: 'home', time: 'times', lcd: 'king', lights: 'kelip', sound: 'dj', song: 'song', report: 'report', ai: 'ai', setup: 'setup', talk: 'talk', pack: 'pack' };
  const i3 = n => ICON3[n] ? `<em class="i3" style="background-image:url(img/${ICON3[n]}.webp)" aria-hidden="true"></em>` : '';
  const load3 = () => Promise.all(Object.values(ICON3).map(n => new Promise((ok, no) => { const p = new Image(); p.onload = ok; p.onerror = no; p.src = `img/${n}.webp`; }))).then(() => document.body.classList.add('has-i3'), () => {});
  const rows = o => Object.entries(o || {}).filter(e => e[1]).map(([id, v]) => Object.assign({}, v, { id })).sort((a, b) => (a.n || 0) - (b.n || 0));
  const fmt = v => Number(Number(v).toFixed(1)), thousands = v => Math.round(v).toLocaleString('en-US');
  const mem = { get(k) { try { return localStorage.getItem('pa-' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('pa-' + k, v); } catch (e) { /* private window */ } } };

  /* ---------- time. A day runs until 5 in the morning, so a midnight service stays in one plan ---------- */
  const dayOf = d => { const x = new Date(d.getTime() - 5 * 3600e3); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const today = () => dayOf(new Date());
  const mins = t => { const [h, m] = String(t).split(':').map(Number); return (h < 5 ? h + 24 : h) * 60 + m; };
  const nowMins = () => { const d = new Date(), h = d.getHours(); return (h < 5 ? h + 24 : h) * 60 + d.getMinutes() + d.getSeconds() / 60; };
  const clock = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  const hm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const longDay = s => new Date(s + 'T12:00').toLocaleDateString(Lang.now === 'zh' ? 'zh-CN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  /* ---------- start settings. The hall and equipment numbers are examples until you type your own ---------- */
  function newHead(n) { return { n, name: 'Head ' + n, on: false, pan: n % 2 ? 150 : -150, tilt: 32, dim: 40, strobe: 0, color: 'White', gobo: 'Open', move: 'still', speed: 40, size: 50 }; }
  const D = {
    'state/info': { name: NAME, event: '', place: '', who: '', notes: '', mode: 'talk' },
    'state/lcd': { src: 'ready', file: '', page: 1, play: false, cmd: 0, cmdk: '', vol: 80, black: false, text: '', untilAt: 0, say: '' },
    'state/room': { zones: { a: { n: 1, name: 'Front row', lamps: 8, lm: 2100, on: true }, b: { n: 2, name: 'Middle', lamps: 8, lm: 2100, on: true }, c: { n: 3, name: 'Middle back', lamps: 8, lm: 2100, on: true }, d: { n: 4, name: 'Back row', lamps: 8, lm: 2100, on: true } } },
    'state/heads': Object.fromEntries([1, 2, 3, 4].map(n => ['h' + n, newHead(n)])),
    'state/audio': { master: { db: -20, mute: false }, ch: { m1: { n: 1, name: 'Mic 1', kind: 'mic', db: 0, mute: false, lo: 0, mid: 0, hi: 0 }, m2: { n: 2, name: 'Mic 2', kind: 'mic', db: 0, mute: true, lo: 0, mid: 0, hi: 0 }, m3: { n: 3, name: 'Mic 3', kind: 'mic', db: 0, mute: true, lo: 0, mid: 0, hi: 0 }, pc: { n: 9, name: 'PC sound', kind: 'line', db: 0, mute: false, lo: 0, mid: 0, hi: 0 } }, eq: Object.fromEntries(Spectrum.EQ.map(f => [f, 0])) },
    'state/calc': { act: 'talk', len: 12, wid: 9, uf: 0.6, mf: 0.8, luxT: 0, dbT: 0, bl: 10000, bd: 15, bm: 8, sens: 97, watts: 250, count: 2, first: 2, last: 12, noise: 50, circ: { type: 'notch', hz: 2500, r: 10000, db: 10, n: 2, ohm: 8, min: 4, w: 250, len: 20, mm: 1.5, how: 'parallel' } }
  };

  /* what one tap on a mode changes, worked out from the hall's own numbers */
  function plan4(id, room, heads, audio, calc) {
    const m = Calc.mode(id), zs = rows(room.zones), area = calc.len * calc.wid, pick = Calc.pickZones(zs, area, calc.uf, calc.mf, m.lux, m.front), L = Calc.loudness(Object.assign({}, calc, { target: m.db, kind: m.kind }));
    const spot = Calc.beam(calc.bl, calc.bd, calc.bm).lux, dim = clamp(Math.round(Math.max(500, pick.lux * 3) / spot * 100), 15, 100);
    let mics = 0; const ch = {};
    for (const c of rows(audio.ch)) { const open = c.kind === 'mic' ? mics++ < m.mics : m.pc; ch[c.id] = open ? { mute: false, db: 0 } : { mute: true }; }
    return {
      room: { zones: Object.fromEntries(zs.map((z, i) => [z.id, { on: pick.on[i] }])) },
      heads: Object.fromEntries(rows(heads).map((h, i) => [h.id, m.heads ? Object.assign({ dim }, m.heads, { pan: (i % 2 ? -1 : 1) * m.heads.pan }) : { on: false }])),
      audio: { master: { db: L.fader, mute: m.db === 0 }, ch }, m, L, lux: pick.lux
    };
  }
  { const s = plan4('talk', D['state/room'], D['state/heads'], D['state/audio'], D['state/calc']); D['state/room'] = Store.merge(D['state/room'], s.room); D['state/heads'] = Store.merge(D['state/heads'], s.heads); D['state/audio'] = Store.merge(D['state/audio'], s.audio); }
  Store.defaults = D;

  /* ---------- reading and changing settings ---------- */
  let cache = new Map();
  const get = p => { if (!cache.has(p)) cache.set(p, Team.wear(p, Store.get(p) || {})); return cache.get(p); };
  const peek = b => { const i = b.indexOf(':'); return b.slice(i + 1).split('.').reduce((o, k) => o === undefined || o === null ? undefined : o[k], get(b.slice(0, i))); };
  const nest = (keys, v) => keys.reduceRight((o, k) => ({ [k]: o }), v);
  const set = (p, data) => { cache.delete(p); Store.patch(p, data); };
  const poke = (b, v) => { const i = b.indexOf(':'); set(b.slice(0, i), nest(b.slice(i + 1).split('.'), v)); };
  /* typed words are saved after a short pause, or at once when you leave the box */
  const typing = new Map();
  function flush(el) { if (!typing.has(el)) return; clearTimeout(typing.get(el)); typing.delete(el); poke(el.dataset.b, el.value); }
  const later = el => { clearTimeout(typing.get(el)); typing.set(el, setTimeout(() => flush(el), 600)); };
  document.addEventListener('focusout', e => flush(e.target));
  const device = /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Phone' : 'PC';
  let prev = {};
  function log(text, key) {                               /* the same slider moved again within 6 seconds keeps one line */
    if (!Store.canWrite) return; const again = key && prev.key === key && Date.now() - prev.t < 6000, id = again ? prev.id : Store.uid(); prev = { key, id, t: Date.now() };
    set('log/' + today(), { e: { [id]: { t: Date.now(), x: text, by: device } } });
  }
  function toast(text, bad) { text = T(text); const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = text; t.translate = false; $('#toasts').append(t); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); setTimeout(() => t.classList.add('bye'), 3400); setTimeout(() => t.remove(), 3900); }

  function applyMode(id) {
    const s = plan4(id, get('state/room'), get('state/heads'), get('state/audio'), get('state/calc'));
    set('state/room', s.room); set('state/heads', s.heads); set('state/audio', s.audio); set('state/info', { mode: id });
    set('state/calc', Object.assign({ luxT: 0, dbT: 0 }, id === 'off' ? {} : { act: id })); if (id === 'off') lcd({ black: true }); else if (get('state/lcd').black) lcd({ black: false });
    log(`Room set to ${s.m.name}`); toast(s.m.db ? `${s.m.name}: ${Math.round(s.lux)} lux, master ${s.L.fader} dB` : s.m.name);
  }
  const touched = () => { if (get('state/info').mode) set('state/info', { mode: '' }); };   /* a change by hand: no mode is lit */

  /* ---------- the picture of everything, for the drawings and the numbers ---------- */
  let V = null, pick = 'all';
  const loud = () => { const c = get('state/calc'), m = Calc.mode(c.act), o = Object.assign({}, c, { target: c.dbT > 0 ? c.dbT : m.db, kind: m.kind }); return Object.assign(Calc.loudness(o), { mode: m, target: o.target }); };
  function model() {
    const c = get('state/calc'), a = get('state/audio'), l = get('state/lcd'), area = c.len * c.wid;
    const zones = rows(get('state/room').zones).map(z => Object.assign(z, { lux: Calc.lux(z.lamps * z.lm, area, c.uf, c.mf) })), heads = rows(get('state/heads')).map(h => Object.assign(h, { rgb: Calc.COLORS[h.color] || Calc.COLORS.White }));
    const chans = rows(a.ch).map(k => Object.assign(k, { open: !k.mute && k.db > -59 })), open = chans.filter(k => k.open), top = a.master, silent = top.mute || top.db <= -59.5 || !open.length, hot = open.length ? Math.max(...open.map(k => k.db)) : -60;
    const at = d => silent ? 0 : Calc.levelAt(c, top.db + hot, d), b = Calc.beam(c.bl, c.bd, c.bm), first = heads.find(h => h.id === pick) || heads[0] || { dim: 0, rgb: [255, 255, 255] };
    V = { zones, heads, chans, mics: chans.filter(k => k.kind === 'mic'), lcd: l, silent, at, back: at(c.last), front: at(c.first), first: c.first, last: c.last, pick, lux: zones.reduce((s, z) => s + (z.on ? z.lux : 0), 0), want: { lux: c.luxT > 0 ? c.luxT : Calc.mode(c.act).lux },
      beam: Object.assign(b, { dist: c.bm, dim: first.dim, on: first.on, rgb: first.rgb }), ring: V ? V.ring : 0, soon: V ? V.soon : false, songs: V ? V.songs : [],
      chan: id => { if (id === 'master') return silent ? 0 : clamp((top.db + 60) / 70, 0, 1); const k = chans.find(q => q.id === id); return k && k.open ? clamp((k.db + 60) / 70, 0, 1) : 0; } };
    V.level = silent ? 0 : clamp((V.back - 45) / 55, 0.05, 1); if (Team.ready) V.look = Team.look(V); FX.V = V;
  }

  /* ---------- LCD ---------- */
  const files = () => Store.list('files').sort((a, b) => b.t - a.t), fileOf = id => files().find(f => f.id === id);
  const lcd = d => set('state/lcd', d);
  const canShow = f => f.kind !== 'other';
  function showFile(id) { const f = fileOf(id); if (!f) return; lcd({ src: 'file', file: id, page: 1, play: f.kind === 'video' || f.kind === 'audio', black: false, cmd: Date.now(), cmdk: 'restart' }); log(`LCD: ${f.name}`); }
  function turn(by) { const l = get('state/lcd'), n = Lcd.pages; if (l.src !== 'file' || !n) return false; const p = clamp((l.page || 1) + by, 1, n); if (p !== l.page) lcd({ page: p, black: false }); return true; }
  const cmd = k => lcd({ cmd: Date.now(), cmdk: k });
  const lcdName = () => { const l = get('state/lcd'), f = l.src === 'file' ? fileOf(l.file) : null; return l.black ? 'Black' : f ? f.name : { text: 'Words', count: 'Countdown', clock: 'Clock', file: 'File' }[l.src] || 'Ready'; };

  async function send(list) {
    for (const f of list) {
      const kind = Store.kindOf(f.name, f.type), row = document.createElement('div'); row.className = 'send new'; row.innerHTML = `<span></span><div class="bar busy"><i></i></div>`; $('#sending').append(row); const say = s => { row.firstChild.textContent = s; };
      if (Store.mode !== 'pc' && kind === 'slides') { row.lastChild.remove(); say(`${f.name}: this web page shows PDF, pictures and MP4. In PowerPoint choose File, Save As, PDF, then send the PDF. The PC program takes PowerPoint files directly.`); setTimeout(() => row.remove(), 16000); continue; }
      say(`Sending ${f.name}`); FX.sending = 1;
      try {
        await Store.upload(f, p => { row.lastChild.classList.remove('busy'); row.querySelector('.bar i').style.transform = `scaleX(${p})`; say(`Sending ${f.name}: ${Math.round(p * 100)}%`); });
        row.remove(); toast(Store.mode === 'device' ? `${f.name} is ready` : `${f.name} is ready on all your devices`); log(`File sent: ${f.name}`);
      } catch (e) { row.lastChild.remove(); say(`${f.name}: ${(e && e.message) || 'it could not be sent.'}`); setTimeout(() => row.remove(), 12000); }
      FX.sending = 0;
    }
  }

  /* ---------- the plan ---------- */
  let planDay = today(), editing = '';
  const planOf = day => Store.list('plan').filter(p => p.day === day).sort((a, b) => mins(a.time) - mins(b.time) || (a.t || 0) - (b.t || 0));
  function where() {                                      /* what is on now, what is next */
    const list = planOf(today()), n = nowMins(), next = list.find(p => !p.done && mins(p.time) > n), on = [...list].reverse().find(p => mins(p.time) <= n);
    return { list, next, on, left: next ? mins(next.time) - n : 0, gap: next ? Math.max(1, mins(next.time) - (on ? mins(on.time) : n)) : 1 };
  }
  const modeName = id => { const m = Calc.MODES.find(k => k.id === id); return m ? m.name : ''; };
  function runItem(id) { const p = Store.get('plan/' + id); if (!p) return; if (p.mode) applyMode(p.mode); if (p.file && fileOf(p.file)) showFile(p.file); set('plan/' + id, { done: true }); log(`Plan: ${p.what}`); }
  function openDay(d) { planDay = d; $('#planDay').value = d; $('#homeDay').value = d; Team.open(d); cache.delete('team/' + d); soon(); }
  function fillPlan(start, end) {
    const day = planDay, s = mins(start), e = Math.max(mins(end), s + 5), here = day === today(), room = here ? s - nowMins() - 1 : 999, k = room >= 95 ? 1 : Math.max(0, room / 95);
    const church = Team.kind === 'church', sung = Team.songs().reduce((a, x) => { const [m, q] = String(x.len).split(':').map(Number); return a + m + q / 60; }, 0) || 25, talk = Math.min(e - 5, s + Math.ceil((sung + 5) / 5) * 5);
    const steps = [[-90, 'Power on: mixer and PC first, amplifiers last', 'pack'], [-80, church ? 'LCD test: song words, Bible verses, sermon slides' : 'LCD test: open the LCD screen and send the files', ''], [-65, 'Light test: each row, each moving head', ''], [-45, church ? 'Sound check: every mic, the band, the pastor\'s mic' : 'Sound check: every mic, music, walk to the last row', ''], [-20, 'Doors open', 'doors']];
    Store.list('plan').filter(p => p.day === day && p.auto && !p.done).forEach(p => Store.drop('plan/' + p.id));
    const out = (k > 0.08 ? steps.map(([o, w, m]) => [s + o * k, w, m]) : []).concat(church ? [[s, 'Service starts: worship songs', ''], [talk, 'Sermon', 'talk']] : [[s, 'Start', 'talk']], [[e, 'End, soft music', 'doors'], [e + 20, 'Power off: amplifiers first, mixer last. Keep the record', 'off']]);
    out.forEach(([t, what, mode], i) => set('plan/' + Store.uid() + i, { day, time: clock(t), what, mode, who: '', file: '', done: false, auto: true, t: Date.now() + i }));
    log('Plan filled'); toast(k < 1 && k > 0.08 ? 'Plan ready. The setup steps are squeezed into the time left.' : 'Plan ready. Change any line you like.');
  }

  /* ---------- report ---------- */
  function sections() {
    const i = get('state/info'), c = get('state/calc'), a = get('state/audio'), L = loud(), chk = Store.get('state/check'), list = planOf(today()), ev = rows((Store.get('log/' + today()) || {}).e).sort((x, y) => x.t - y.t);
    const S = [['Event', [['Event', i.event], ['Place', i.place], ['In charge', i.who], ['Problems and notes', i.notes]]],
      ['Songs and team', Team.rows(today())], ['LCD', [['Showing', lcdName()], ['Files', files().map(f => f.name).join(', ')]]],
      ['Lights', [['Room light', `${Math.round(V.lux)} lux (target ${V.want.lux})`], ['Hall', `${c.len} × ${c.wid} m`], ...V.zones.map(z => [z.name, `${z.on ? 'On' : 'Off'}, ${z.lamps} × ${z.lm} lm`]), ...V.heads.map(h => [h.name, h.on ? `${h.dim}%, ${h.color}, ${Calc.MOVES[h.move]}, pan ${h.pan}°, tilt ${h.tilt}°` : 'Off'])]],
      ['Sound', [['Last row', V.silent ? 'No sound' : `${Math.round(V.back)} dB`], ['First row', V.silent ? '' : `${Math.round(V.front)} dB`], ['Master', a.master.mute ? 'Muted' : `${fmt(a.master.db)} dB (advised ${L.fader} dB)`], ...V.chans.map(k => [k.name, k.mute ? 'Muted' : `${fmt(k.db)} dB`]), ['EQ', Spectrum.EQ.filter(f => a.eq[f]).map(f => `${Spectrum.nice(f)} ${a.eq[f] > 0 ? '+' : ''}${a.eq[f]} dB`).join(', ') || 'Flat'], ['Speakers', `${c.count} × ${c.watts} W, ${c.sens} dB`], ['Sound check', chk ? `${hm(chk.t)}: ${chk.problems.length ? chk.problems.map(p => p.title).join(', ') : 'nothing wrong found'}` : 'Not done']]],
      ['Plan', list.map(p => [p.time, `${p.done ? '✓ ' : ''}${p.what}${p.who ? ` (${p.who})` : ''}`])], ['What happened', ev.slice(-40).map(e => [hm(e.t), e.x])]];
    return S.map(([title, r]) => ({ title, rows: r.filter(x => x[1] !== '' && x[1] !== undefined).map(([k, v]) => ({ k: String(k), v: String(v) })) })).filter(s => s.rows.length);
  }
  const paper = secs => secs.map(s => `<section${/^(Plan|What happened)$/.test(s.title) ? ' class="times"' : ''}><h3>${esc(T(s.title))}</h3><dl>${s.rows.map(r => `<div><dt>${esc(T(r.k))}</dt><dd>${esc(T(r.v))}</dd></div>`).join('')}</dl></section>`).join('');
  const asText = (secs, day, short) => `${T('PA TEAM REPORT')}\n${longDay(day)}\n\n` + secs.filter(s => !short || s.title !== 'What happened').map(s => `*${T(s.title)}*\n` + s.rows.map(r => `${T(r.k)}${Lang.now === 'zh' ? '：' : ': '}${T(r.v)}`).join('\n')).join('\n\n');
  const asHtml = (secs, day) => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PA report ${day}</title><style>body{font:16px/1.5 system-ui,sans-serif;color:#0a2530;max-width:900px;margin:0 auto;padding:24px}h1{font-size:30px;margin:0;border-bottom:6px solid #0fa9a1;padding-bottom:10px}h3{margin:22px 0 4px;font-size:18px}div{display:grid;grid-template-columns:11em 1fr;gap:12px;border-bottom:1px solid #d5e3e5;padding:4px 0}dl,dd{margin:0}dt{color:#4b6a72}section{break-inside:avoid}</style><h1>${esc(T('PA team report'))}</h1><p>${esc(longDay(day))}</p>${paper(secs)}</html>`;
  const asCsv = secs => '\ufeff' + ['Part', 'Item', 'Value'].map(v => T(v)).join() + '\r\n' + secs.flatMap(s => s.rows.map(r => [s.title, r.k, r.v].map(v => T(v)).map(v => `"${(/^[=+@]|^-(?!\d)/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`).join(','))).join('\r\n');
  async function save(name, data) { try { await Store.saveAs(name, data); } catch (e) { if (!e || e.code !== 'declined') toast('This view cannot save files. Use Copy as text.', true); } }

  /* ---------- drawing lists: rebuilt only when their shape changes, so typing is never lost ---------- */
  const shape = {}, known = new Set();
  function build(id, sig, html) {
    if (shape[id] === sig) return false; shape[id] = sig; const el = $('#' + id), a = document.activeElement, mine = a && el.contains(a) ? a.dataset.b : '', at = mine && a.selectionStart;
    if (mine) flush(a); el.innerHTML = html();                /* someone else changed the list while you type: keep your words and your place */
    if (mine) { const n = $$('[data-b]', el).find(k => k.dataset.b === mine); if (n) { put(n, peek(mine)); n.focus({ preventScroll: true }); try { n.setSelectionRange(at, at); } catch (e) { /* not a text box */ } } }
    return true;
  }
  const fresh = k => { if (known.has(k)) return ''; known.add(k); return ' new'; };
  const field = (b, label, unit, min, max, step) => { const id = 'f-' + b.replace(/\W/g, '-'); return `<label for="${id}">${label}<span class="u"><input type="number" inputmode="decimal" id="${id}" data-b="${b}" min="${min}" max="${max}" step="${step || 1}"><i>${unit}</i></span></label>`; };
  const choice = (b, label, opts) => { const id = 'f-' + b.replace(/\W/g, '-'); return `<label for="${id}">${label}<select id="${id}" data-b="${b}">${opts.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></label>`; };
  const sw = (b, label, inv) => `<button class="sw" type="button" role="switch" data-sw="${b}"${inv ? ' data-inv="1"' : ''} aria-label="${esc(label)}"><i></i></button>`;
  const size = n => n > 1e6 ? fmt(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';

  function lists() {
    const info = get('state/info'), l = get('state/lcd'), F = files(), live = l.src === 'file' ? l.file : '';
    build('files', JSON.stringify([F.map(f => [f.id, f.state, f.pdf]), live, armed, Store.canWrite, Store.mode]), () => F.length ? F.map(f => {
      const tag = { pdf: 'PDF', slides: 'PPT', image: 'PIC', video: 'VID', audio: 'MP3' }[f.kind] || Store.ext(f.name).slice(0, 4).toUpperCase();
      return `<div class="file${f.id === live ? ' live' : ''}${f.state === 'converting' ? ' busy' : ''}${fresh('f' + f.id)}"><span class="ty">${esc(tag)}</span><span><b>${esc(f.name)}</b><small>${size(f.size)}, ${hm(f.t)}${f.state === 'converting' ? ', turning into pages' : f.state === 'failed' ? ', needs PDF' : ''}</small></span><span class="row">${canShow(f) ? `<button class="btn" type="button" data-show="${esc(f.id)}">${f.id === live ? 'On LCD' : 'Show'}</button>` : ''}<button class="btn sq" type="button" data-take="${esc(f.id)}" aria-label="Save ${esc(f.name)} on this device" title="Save on this device">${ico('save')}</button><button class="btn ${armed === f.id ? 'warn' : 'sq'}" type="button" data-del="${esc(f.id)}" aria-label="Delete ${esc(f.name)}" title="Delete">${armed === f.id ? 'Delete?' : ico('trash')}</button></span></div>`;
    }).join('') : `<p class="empty">${Store.mode === 'device' ? 'No files yet. Choose slides, pictures or video. They stay on this device.' : 'No files yet. Send slides, pictures or video from your phone or PC. They appear here on every device.'}</p>`);

    const kind = l.src === 'file' ? (fileOf(l.file) || {}).kind : '', paged = Lcd.pages > 0, vid = kind === 'video' || kind === 'audio', sig = JSON.stringify([l.src, l.black, l.play, vid, paged, Lcd.pages, l.page, Store.info.windows && kind === 'slides']);
    $$('.lcdkeys').forEach((k, i) => {
      const full = k.classList.contains('full'); if (shape['keys' + i] === sig) return; shape['keys' + i] = sig;
      k.innerHTML = (paged ? `<button class="btn" type="button" data-lcd="prev">${ico('prev')}Back</button><button class="btn main" type="button" data-lcd="next">Next${ico('next')}</button>` : '')
        + (vid ? `<button class="btn" type="button" data-lcd="back">-10 s</button><button class="btn main" type="button" data-lcd="play">${ico(l.play ? 'pause' : 'play')}${l.play ? 'Pause' : 'Play'}</button><button class="btn" type="button" data-lcd="fwd">+10 s</button>` : '')
        + `<button class="btn" type="button" data-lcd="black" aria-pressed="${!!l.black}">${ico('black')}Black</button>` + (l.src !== 'ready' && (full || !paged && !vid) ? '<button class="btn" type="button" data-lcd="ready">Clear</button>' : '')
        + (full && vid ? '<label class="sl blue" style="flex:1 1 100%" for="vol"><span>Volume</span><input type="range" id="vol" min="0" max="100" data-b="state/lcd:vol"><output data-o="state/lcd:vol" data-f="pct"></output></label>' : '')
        + (full && Store.info.windows && kind === 'slides' ? '<span class="row" style="flex:1 1 100%"><button class="btn" type="button" data-lcd="office">Open in PowerPoint on the PC</button><button class="btn" type="button" data-key="start">Start show</button><button class="btn" type="button" data-key="prev">Key back</button><button class="btn" type="button" data-key="next">Key next</button></span>' : '');
    });

    build('zones', V.zones.map(z => z.id).join(), () => V.zones.map(z => `<div class="zone">${sw(`state/room:zones.${z.id}.on`, z.name + ' lights')}<input data-b="state/room:zones.${z.id}.name" maxlength="24" aria-label="Name of this light row"><label><input type="number" data-b="state/room:zones.${z.id}.lamps" min="1" max="99" aria-label="How many lamps"> lamps</label><label><input type="number" data-b="state/room:zones.${z.id}.lm" min="50" max="60000" step="50" aria-label="Lumens of one lamp"> lm each</label><button class="x" type="button" data-zdel="${z.id}" aria-label="Remove this row">${ico('trash')}</button></div>`).join(''));
    if (build('mixer', V.chans.map(k => k.id).join(), () => `<div class="ch top" data-row="master">${sw('state/audio:master.mute', 'Master', 1)}<b>Master</b><div class="tr"><canvas data-m="master"></canvas><input type="range" min="-60" max="10" step="0.5" data-b="state/audio:master.db" aria-label="Master"></div><output data-o="state/audio:master.db" data-f="db"></output></div>` + V.chans.map(k => { const p = `state/audio:ch.${k.id}.`; return `<div class="ch" data-row="${k.id}">${sw(p + 'mute', k.name, 1)}<input data-b="${p}name" maxlength="24" aria-label="Name of this channel"><div class="tr"><canvas data-m="${k.id}"></canvas><input type="range" min="-60" max="10" step="0.5" data-b="${p}db" aria-label="${esc(k.name)}"></div><output data-o="${p}db" data-f="db"></output><div class="tone">${[['lo', 'Low'], ['mid', 'Mid'], ['hi', 'High']].map(([q, n]) => `<label>${n}<input type="range" min="-12" max="12" step="1" data-b="${p}${q}" aria-label="${esc(k.name)} ${n}"><output data-o="${p}${q}" data-f="sign"></output></label>`).join('')}</div></div>`; }).join('')))
      $$('#mixer canvas').forEach(cv => FX.add(cv, FX.meter(cv.dataset.m)));
    build('luxFields', 'x', () => choice('state/calc:act', 'What is happening', Calc.MODES.slice(0, 5).map(m => [m.id, m.name])) + field('state/calc:len', 'Hall length', 'm', 2, 200, 0.5) + field('state/calc:wid', 'Hall width', 'm', 2, 200, 0.5) + field('state/calc:luxT', 'My own target, 0 = auto', 'lux', 0, 3000, 10) + field('state/calc:uf', 'Light that arrives', '', 0.2, 1, 0.05) + field('state/calc:mf', 'Dust and age', '', 0.4, 1, 0.05));
    build('beamFields', 'x', () => field('state/calc:bl', 'Moving head', 'lm', 100, 200000, 100) + field('state/calc:bd', 'Beam angle', '°', 1, 90, 0.5) + field('state/calc:bm', 'Distance', 'm', 1, 60, 0.5));
    build('splFields', 'x', () => choice('state/calc:act', 'What is happening', Calc.MODES.slice(0, 5).map(m => [m.id, m.name])).replace(/f-state-calc-act/g, 'f-act2') + field('state/calc:count', 'Speakers', '', 1, 40) + field('state/calc:watts', 'Power of each', 'W', 1, 5000) + field('state/calc:sens', 'Sensitivity, 1 W 1 m', 'dB', 70, 120) + field('state/calc:first', 'First row', 'm', 1, 100, 0.5) + field('state/calc:last', 'Last row', 'm', 1, 200, 0.5) + choice('state/calc:noise', 'Room noise', [[40, 'Quiet, 40 dB'], [50, 'Some talking, 50 dB'], [60, 'People talking, 60 dB'], [70, 'Loud crowd, 70 dB']]) + field('state/calc:dbT', 'My own target, 0 = auto', 'dB', 0, 110));
    build('eq', 'x', () => Spectrum.EQ.map(f => `<label><output data-o="state/audio:eq.${f}" data-f="sign"></output><input type="range" min="-12" max="6" step="1" data-b="state/audio:eq.${f}" aria-label="EQ ${Spectrum.nice(f)}">${f >= 1000 ? f / 1000 + 'k' : f}</label>`).join(''));
    if (document.activeElement !== $('#headMany')) $('#headMany').value = V.heads.length; build('headPick', V.heads.map(h => h.id).join() + pick, () => [['all', 'All'], ...V.heads.map(h => [h.id, h.name])].map(([id, n]) => `<button type="button" data-pick="${id}" aria-pressed="${pick === id}">${esc(n)}</button>`).join(''));
    build('headSet', 'x', () => `<div class="row"><button class="sw amber" type="button" role="switch" data-hsw="on" aria-label="Moving head"><i></i></button><span>On</span></div>` + [['dim', 'Bright', 0, 100, 'pct'], ['pan', 'Turn', -180, 180, 'deg'], ['tilt', 'Tilt', 0, 90, 'deg'], ['strobe', 'Flash', 0, 100, 'pct']].map(([k, n, a, b, f]) => `<label class="sl"><span>${n}</span><input type="range" min="${a}" max="${b}" data-h="${k}" aria-label="${n}"><output data-ho="${k}" data-f="${f}"></output></label>`).join('')
      + '<p class="note">Fast flashing can trigger seizures. Keep it short, and warn people first.</p>' + `<div class="sws" role="group" aria-label="Colour">${Object.entries(Calc.COLORS).map(([n, rgb]) => `<button class="dot" type="button" data-hc="${n}" aria-label="${n}" title="${n}" style="--c:rgb(${rgb})"><i></i></button>`).join('')}</div><div class="grid2"><label>Movement<select data-h="move" aria-label="Movement">${Object.entries(Calc.MOVES).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label><label>Pattern<select data-h="gobo" aria-label="Pattern">${Calc.GOBOS.map(g => `<option>${g}</option>`).join('')}</select></label></div>` + [['speed', 'Speed'], ['size', 'Size']].map(([k, n]) => `<label class="sl"><span>${n}</span><input type="range" min="0" max="100" data-h="${k}" aria-label="${n}"><output data-ho="${k}" data-f="pct"></output></label>`).join(''));
    if ($('#pFile').dataset.sig !== F.map(f => f.id).join()) { const s = $('#pFile'), v = s.value; s.dataset.sig = F.map(f => f.id).join(); s.innerHTML = '<option value="">Leave as it is</option>' + F.filter(canShow).map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join(''); s.value = v; }
    const R = Store.list('records').sort((a, b) => b.t - a.t);
    build('records', JSON.stringify([R.map(r => r.id), opened, armed]), () => R.length ? R.map(r => `<div class="file${fresh('r' + r.id)}"><span class="ty">${esc(r.day.slice(8))}</span><span><b>${esc(r.title || 'Record')}</b><small>${esc(longDay(r.day))}, kept at ${hm(r.t)}</small></span><span class="row"><button class="btn" type="button" data-open="${esc(r.id)}">${opened === r.id ? 'Close' : 'Open'}</button><button class="btn sq" type="button" data-rsave="${esc(r.id)}" aria-label="Save this record">${ico('save')}</button><button class="btn ${armed === r.id ? 'warn' : 'sq'}" type="button" data-rdel="${esc(r.id)}" aria-label="Delete this record">${armed === r.id ? 'Delete?' : ico('trash')}</button></span>${opened === r.id ? `<div class="paper wide" style="margin-top:12px">${paper(r.sections || [])}</div>` : ''}</div>`).join('') : '<p class="empty">Nothing kept yet. Press Keep today\'s record after the event, and it stays here with its date.</p>');
    Lcd.title = info.event || NAME;
  }
  let armed = '', opened = '', armTimer;
  function arm(id) { armed = id; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = ''; soon(); }, 4000); soon(); }

  function planUI() {
    if (document.activeElement !== $('#aKind')) $('#aKind').value = Team.kind;
    const list = planOf(planDay), here = planDay === today(), w = where(), F = files();
    const row = p => { const small = false, f = F.find(k => k.id === p.file), on = w.on && w.on.id === p.id && here; return `<div class="it${p.done ? ' done' : ''}${on ? ' now' : ''}${fresh('p' + p.id)}"><span class="pt"></span><time>${esc(p.time)}</time><span><b>${esc(p.what)}</b>${small ? '' : `<small>${[p.who, modeName(p.mode), f && 'LCD: ' + f.name].filter(Boolean).map(esc).join(', ')}</small>`}</span><span class="row">${p.done ? `<button class="btn sq" type="button" data-undo="${p.id}" aria-label="Mark as not done">${ico('check')}</button>` : `<button class="btn" type="button" data-run="${p.id}">Go</button>`}${small ? '' : `<button class="btn sq" type="button" data-edit="${p.id}" aria-label="Change">${ico('edit')}</button><button class="btn sq" type="button" data-pdel="${p.id}" aria-label="Remove">${ico('trash')}</button>`}</span></div>`; };
    build('planList', JSON.stringify([list, w.on && w.on.id, here, F.map(f => f.id)]), () => list.length ? list.map(row).join('') : `<p class="empty">No plan for ${esc(longDay(planDay))} yet. Use Make a plan for me, or add your own lines.</p>`);
    tickPlan(w);
  }
  function tickPlan(w) {
    w = w || where(); const n = w.next, s = Math.max(0, Math.round(w.left * 60)), big = s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`, d = new Date();
    const g = Team.playing(), rd = Team.readiness();
    if (V) { V.ring = g ? g.left / g.len : rd.of ? rd.ok / rd.of : 0; V.soon = !!g && g.left < 20; }
    $('#hubClock').textContent = g ? Team.mmss(g.left) : n ? big : `${pad(d.getHours())}:${pad(d.getMinutes())}`; $('#leftBox').classList.toggle('soon', g ? g.left < 20 : !!n && w.left < 5);
    $('#hubSub').textContent = g ? T('left in song {}', g.i + 1) : n ? T('until {} at {}', T(n.what.split(':')[0]), n.time) : T('Add the times');
    $('#planNow').innerHTML = n ? `<span class="big">${big}</span><span><b>${esc(n.what)}</b><br><span class="note">Next, at ${esc(n.time)}${w.on ? `. Now: ${esc(w.on.what)}` : ''}</span></span><span class="row"><button class="btn main" type="button" data-run="${esc(n.id)}">Go now</button></span>` : `<span class="big">${pad(d.getHours())}:${pad(d.getMinutes())}</span><span><b>${w.list.length ? 'Nothing more in the plan' : 'No plan for today yet'}</b></span>`;
  }

  /* ---------- the advice boxes ---------- */
  function answer(id, html, bad) { const el = $('#' + id); el.classList.toggle('bad', !!bad); if (el.dataset.h === html) return; el.dataset.h = html; el.innerHTML = html; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  const names = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
  const example = p => Store.docs.has(p) || Store.mine.has(p) ? '' : ' These are example numbers. Type your own.';
  function advice() {
    const c = get('state/calc'), area = c.len * c.wid, act = Calc.mode(c.act), zs = V.zones, p = Calc.pickZones(zs, area, c.uf, c.mf, V.want.lux, act.front), all = zs.reduce((s, z) => s + z.lux, 0), same = zs.every((z, i) => z.on === p.on[i]), lit = zs.filter((z, i) => p.on[i]).map(z => esc(z.name)), short = V.want.lux - all, one = zs[0] ? zs[0].lm : 2000;
    const lm = zs.reduce((s, z) => s + (z.on ? z.lamps * z.lm : 0), 0);
    answer('luxAnswer', short > V.want.lux * 0.15
      ? `<b>All lights together give ${Math.round(all)} lux. You want ${V.want.lux}.</b><span>Add about ${thousands(Calc.lumensFor(short, area, c.uf, c.mf))} lumens, which is ${Math.ceil(Calc.lumensFor(short, area, c.uf, c.mf) / one)} more lamps of ${thousands(one)} lm.</span>`
      : `<b>${same ? `Good for ${act.name.toLowerCase()}: ${Math.round(V.lux)} lux` : lit.length ? `Switch on ${lit.length === zs.length ? 'all rows' : names(lit)}` : 'Switch all room lights off'}</b><span>${same ? `The target is ${V.want.lux} lux.` : `That gives ${Math.round(p.lux)} lux. The target is ${V.want.lux}.`}${act.front && !same ? ' The front row stays dark so the LCD is easy to read.' : ''}</span>${same ? '' : '<button class="btn main" type="button" data-do="setLux">Set it for me</button>'}`, short > V.want.lux * 0.15);
    $('#luxSum').innerHTML = `lux = lumens × ${c.uf} × ${c.mf} ÷ area = ${thousands(lm)} × ${fmt(c.uf * c.mf * 100) / 100} ÷ ${fmt(area)} m² = <b>${Math.round(V.lux)} lux</b>. MS 1525 asks for 300 to 500 lux in classrooms and halls.${example('state/calc')}`;
    const b = V.beam, need = Math.max(500, V.lux * 3), dim = Math.round(need / b.lux * 100);
    answer('beamAnswer', dim > 110 ? `<b>Too weak from ${fmt(c.bm)} m: ${thousands(b.lux)} lux</b><span>To stand out you need about ${thousands(need)} lux. Move the light closer or use a narrower beam.</span>` : `<b>Set the moving head to ${clamp(dim, 1, 100)}%</b><span>At full power the spot has ${thousands(b.lux)} lux and is ${fmt(b.spot)} m wide. ${thousands(need)} lux is enough to stand out from the room.</span><button class="btn main" type="button" data-do="setBeam">Set it for me</button>`, dim > 110);
    const L = loud(), top = get('state/audio').master, hot = V.chans.filter(k => k.open).length ? Math.max(...V.chans.filter(k => k.open).map(k => k.db)) : 0, good = !top.mute && Math.abs(top.db + hot - L.fader) < 0.6;
    if (L.target <= 0) answer('splAnswer', '<b>Keep the master muted</b><span>No sound is needed for this.</span><button class="btn main" type="button" data-do="setSpl">Mute it</button>');
    else {
      const free = Calc.safeMinutes(L.front), lines = [`Last row ${Math.round(L.back)} dB, first row ${Math.round(L.front)} dB.`];
      if (L.capped) lines.push(`<span class="bad">You want ${Math.round(L.want)} dB at the back, but then the first row passes 100 dB. Move the first row further away, raise the speakers, or add speakers half way down the hall.</span>`);
      else if (L.short > 0.5) lines.push(`<span class="bad">These speakers are ${Math.round(L.short)} dB too weak for the last row. Use more speakers or put them closer.</span>`);
      else if (L.want > L.target) lines.push(`The room is noisy, so aim for ${Math.round(L.want)} dB at the back.`);
      if (free < 480) lines.push(`At the first row, ${free >= 60 ? fmt(free / 60) + ' hours' : Math.round(free) + ' minutes'} a day is the safe limit.`);
      answer('splAnswer', `<b>${good ? `Good: the master is at ${fmt(top.db)} dB` : `Set the master to ${L.fader} dB`}</b><span>${lines.join(' ')}</span>${good ? '' : '<button class="btn main" type="button" data-do="setSpl">Set it for me</button>'}`, L.capped || L.short > 0.5);
    }
    $('#splSum').innerHTML = `dB at the last row = ${c.sens} + 10 log(${c.watts} W) + 10 log(${c.count}) − 20 log(${c.last} m) = ${fmt(L.top)}. Keep 10 dB free for peaks: ${fmt(L.clean)}. ${L.target > 0 ? `Master = ${fmt(L.back)} − ${fmt(L.clean)} = <b>${L.fader} dB</b>. ` : ''}Start here with the amplifier turned up and the mixer meter near 0, then check with a sound meter app.${example('state/calc')}`;
    const open = V.mics.filter(m => m.open).length, near = 20 * Math.log10(Math.max(c.last, 1) / Math.max(c.first, 1)), pw = Calc.loudness(Object.assign({}, c, { target: V.back, kind: 'x', noise: 0 }));
    build('soundTips', JSON.stringify([open, c.first, c.last, Math.round(V.back)]), () => [open > 1 ? `${open} mics are open. That leaves ${fmt(10 * Math.log10(open))} dB less room before howling. Mute the ones nobody uses.` : 'One open mic is safest against howling. Each time you double the open mics, you lose 3 dB.', `The first row hears ${Math.round(near)} dB more than the last row. Raise the speakers and tilt them down to even it out.`, `Extra speakers half way down the hall? Delay them by ${fmt(Calc.delayMs(c.last / 2))} ms, so the sound arrives together.`, V.silent ? 'Switch on: mixer first, amplifiers last. Switch off: amplifiers first.' : `Each speaker now uses ${pw.average < 1 ? 'less than 1' : 'about ' + Math.round(pw.average)} W, with peaks near ${Math.max(1, Math.round(pw.peak))} W.`].map((t, i) => `<li style="--k:${i}">${t}</li>`).join(''));
  }

  /* ---------- electronics ---------- */
  function circuitUI() {
    const v = get('state/calc').circ, k = Circuit.KIND[v.type] ? v.type : 'notch', K = Circuit.KIND[k], r = Circuit.make(k, v);
    build('circPick', k, () => Object.entries(Circuit.KIND).map(([id, c]) => `<button type="button" data-circ="${id}" aria-pressed="${id === k}">${esc(c.name.split(':')[0])}</button>`).join(''));
    build('circFields', k, () => K.fields.map(([q, n, u, a, b, s]) => field('state/calc:circ.' + q, n, u, a, b, s)).join('') + (K.how ? choice('state/calc:circ.how', 'Wiring', [['parallel', 'Side by side (parallel)'], ['series', 'One after another (series)'], ['pairs', 'Pairs in series']]) : ''));
    if (shape.circ !== r.svg) { shape.circ = r.svg; $('#circDraw').innerHTML = r.svg; }
    answer('circAnswer', `<span>${esc(K.name)}</span><b>${r.answer}</b>${(r.lines || []).map(x => `<span>${x}</span>`).join('')}`, r.bad); $('#circSum').innerHTML = r.sum; $('#circNote').textContent = r.note || '';
  }

  /* ---------- spectrum ---------- */
  let lastCheck = '';
  function specUI() {
    const v = Spectrum.view, src = v.source.startsWith('example') ? 'Example: ' + Spectrum.EXAMPLES[v.source.slice(8)] : v.source === 'mic' ? 'Listening to the microphone' : 'Playing your recording';
    $('#listen span').textContent = v.on ? 'Stop' : 'Listen now'; $('#listen').classList.toggle('warn', v.on); $('#listen').classList.toggle('main', !v.on); $('#specState').textContent = v.busy ? 'Opening the recording' : v.on ? src : 'Not listening';
    $('#specHear').closest('label').hidden = !v.on || v.source === 'mic'; build('specKind', v.kind, () => [['speech', 'Speech'], ['music', 'Music'], ['pink', 'Test noise']].map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${v.kind === k}">${n}</button>`).join(''));
    $('#specNote').textContent = { 'mic-off': 'The microphone is not available here. If you just allowed it, press Listen now again. In the Claude phone app, record 10 seconds with your voice recorder and press Open a recording.', 'mic-none': 'This device has no microphone. Open a recording instead.', 'bad-file': 'That file has no sound this browser can read. Try MP3, WAV or M4A.' }[v.error] || (v.on && v.source === 'mic' ? 'Hold the device where the audience sits. Small microphones hear little below 100 Hz.' : v.on ? 'This is checked in the same way as a real microphone.' : 'Turn the speakers on, talk or play music, then press Listen now.');
    const saved = Store.get('state/check'), P = v.on ? v.problems : (saved && saved.problems) || [], real = v.on ? '' : saved ? `Last check at ${hm(saved.t)}` : '';
    build('faults', JSON.stringify([P.map(p => p.title), v.on, v.on && v.result && v.result.seconds > 3, real, Store.canWrite]), () => (real ? `<p class="note" style="margin-bottom:8px">${esc(real)}</p>` : '') + (P.length ? P.map(p => `<div class="fault new${p.weight < 70 ? ' soft' : ''}"><h3><i></i>${esc(p.title)}</h3><p>${esc(p.why)}</p><ol>${p.fix.map(f => `<li>${esc(f)}</li>`).join('')}</ol><div class="row">${p.eq && p.eq.length ? `<button class="btn main" type="button" data-eq="${esc(JSON.stringify(p.eq))}">Put it on the EQ</button>` : ''}${p.circuit ? `<button class="btn" type="button" data-fix="${esc(JSON.stringify(p.circuit))}">Circuit parts</button>` : ''}<button class="btn" type="button" data-ask="${esc(`The spectrum says: ${p.title}. What should I do first?`)}">Ask the AI</button></div></div>`).join('')
      : v.on ? (v.result && v.result.seconds > 3 ? '<div class="fault ok new"><h3><i></i>Sounds good</h3><p>No howl, hum, boom, harshness or overload in what I hear now. Keep talking or playing while I listen.</p></div>' : '<p class="empty">Listening. Keep talking or playing for a few seconds.</p>')
      : saved ? '<div class="fault ok"><h3><i></i>Nothing wrong was found</h3></div>' : '<p class="empty">Nothing checked yet. I look for howling, hum, boomy, muddy, harsh or dull sound, hiss, overload and silence, and tell you what to change.</p>'));
    if (v.on && !v.source.startsWith('example') && v.result && v.result.seconds > 4) {
      const s = v.problems.map(p => p.id).join() || 'ok'; if (s !== lastCheck && Store.canWrite) { lastCheck = s; set('state/check', { t: Date.now(), source: v.source, kind: v.kind, level: Math.round(v.result.level), problems: v.problems.map(p => ({ id: p.id, title: p.title, why: p.why, fix: p.fix, eq: p.eq, circuit: p.circuit, weight: p.weight })) }); log(v.problems.length ? `Spectrum: ${v.problems[0].title}` : 'Spectrum: sounds good'); }
    }
    $('#toneOff').hidden = !v.tone; $$('[data-tone]').forEach(b => b.setAttribute('aria-pressed', String(!!v.tone && b.dataset.tone === toneNow))); FX.touch();
  }
  let toneNow = '';

  /* ---------- putting values on the page ---------- */
  const SHOW = { db: v => v <= -60 ? 'off' : fmt(v) + ' dB', pct: v => Math.round(v) + '%', deg: v => Math.round(v) + '°', sign: v => (v > 0 ? '+' : '') + v };
  let held = null;
  const fill = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min)).toFixed(4));
  function put(el, v) { if (v === undefined || el === held || el === document.activeElement && el.type !== 'range' && el.tagName !== 'SELECT') return; let s = String(v); if (Lang.now === 'zh' && /:(zones|ch)\..*name$|\.(note|setup|talk|pack)$/.test(el.dataset.b || '') ) s = Lang.t(s); if (el.value !== s) el.value = s; if (el.type === 'range') fill(el); }
  function sync() {
    for (const el of $$('[data-b]')) put(el, peek(el.dataset.b));
    for (const el of $$('[data-sw]')) { let v = !!peek(el.dataset.sw); if (el.dataset.inv) v = !v; el.setAttribute('aria-checked', v); }
    for (const el of $$('[data-o]')) { const v = peek(el.dataset.o); if (v !== undefined) { const s = SHOW[el.dataset.f](v); if (el.textContent !== s) el.textContent = s; } }
    const h = V.heads.find(k => k.id === pick) || V.heads[0]; if (h) { $$('[data-h]').forEach(el => put(el, h[el.dataset.h])); $$('[data-ho]').forEach(el => { el.textContent = SHOW[el.dataset.f](h[el.dataset.ho] || 0); }); $$('[data-hc]').forEach(el => el.setAttribute('aria-pressed', el.dataset.hc === h.color)); const s = $('[data-hsw]'); if (s) s.setAttribute('aria-checked', !!h.on); }
    $$('#mixer .ch').forEach(r => r.classList.toggle('off', r.dataset.row === 'master' ? !!peek('state/audio:master.mute') : !!peek(`state/audio:ch.${r.dataset.row}.mute`)));
    $$('#eq label').forEach((l, i) => l.classList.toggle('cut', peek('state/audio:eq.' + Spectrum.EQ[i]) < 0));
  }
  const tweens = {};
  function count(name, to) { $$(`[data-n="${name}"]`).forEach((el, i) => { const k = name + i, from = tweens[k] === undefined ? 0 : tweens[k].v; if (tweens[k] && tweens[k].to === to) return; const t = tweens[k] = { v: from, to, t: performance.now() }; const go = () => { if (tweens[k] !== t) return; const p = FX.motion ? Math.min(1, (performance.now() - t.t) / 700) : 1; t.v = from + (to - from) * (1 - Math.pow(1 - p, 3)); el.textContent = Math.round(t.v); if (p < 1) requestAnimationFrame(go); }; go(); }); }
  const words = (k, s) => $$(`[data-t="${k}"]`).forEach(el => { if (el.textContent !== s) el.textContent = s; });
  const wide = (k, v) => $$(`[data-w="${k}"]`).forEach(el => { el.style.transform = `scaleX(${clamp(v, 0, 1)})`; });

  let waiting = false;
  function soon() { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; update(); }); } }
  function update() {
    cache = new Map(); model(); const l = V.lcd, a = get('state/audio'), f = l.src === 'file' ? fileOf(l.file) : null;
    lists(); planUI(); gotUI(); Team.draw(); advice(); circuitUI(); specUI(); sync();
    count('lux', Math.round(V.lux)); count('back', Math.round(V.back)); wide('luxBar', V.lux / 500); wide('backBar', (V.back - 40) / 60);
    words('lcdNum', l.black ? 'Off' : Lcd.pages ? String(l.page) : f && (f.kind === 'video' || f.kind === 'audio') ? (l.play ? 'Play' : 'Stop') : 'On'); words('lcdUnit', Lcd.pages && !l.black ? `of ${Lcd.pages} pages` : lcdName().slice(0, 26)); wide('lcdBar', Lcd.pages ? l.page / Lcd.pages : l.black ? 0 : 1);
    words('masterText', V.silent ? 'no sound' : `master ${fmt(a.master.db)} dB`); words('zonesText', `${V.zones.filter(z => z.on).length} of ${V.zones.length} on`); words('lcdText', lcdName() + (Lcd.pages && !l.black ? `, page ${l.page} of ${Lcd.pages}` : ''));
    words('paMaster', V.silent ? T('muted') : `${fmt(a.master.db)} dB`); words('paBack', V.silent ? '0 dB' : `${Math.round(V.back)} dB`); words('paMics', T('{} of {} mics open', V.mics.filter(m => m.open).length, V.mics.length)); words('paState', Spectrum.view.on ? T('Real sound') : T('Picture of your settings'));
    { const L = Team.songs(); build('lookBox', JSON.stringify([L.map(s => [s.id, s.title]), Lang.now]), () => L.length ? `<div class="row"><select id="lookSong" aria-label="Song">${L.map((s, i) => `<option value="${s.id}">${i + 1}. ${esc(s.title)}</option>`).join('')}</select><button class="btn" type="button" data-do="useLook">Use this look in the song</button></div>` : ''); }
    Lcd.update(l, f);
    if (route === 'report') { const s = sections(); if (build('paper', JSON.stringify(s), () => paper(s))) $('#waLink').href = 'https://wa.me/?text=' + encodeURIComponent(asText(s, today(), true).slice(0, 3000)); }
    linkUI(); if (route === 'connect') gearStatus(); FX.touch(); place();
  }

  /* ---------- pages ---------- */
  const PAGES = { home: 'home', plan: 'home', times: 'times', lcd: 'lcd', lights: 'lights', sound: 'sound', spectrum: 'sound', circuit: 'sound', report: 'report', ai: 'ai', connect: 'connect', screen: 'screen' };
  let route = '';
  function go() {
    if (location.hash.startsWith('#note=')) { came = location.hash.slice(6); history.replaceState(null, '', location.pathname + location.search + '#home'); incoming(); }
    const r = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'home', was = route; if (r === was) return; route = r; const page = PAGES[r];
    document.body.dataset.page = page; screen(r === 'screen'); if (r === 'screen') return;
    $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + page)); $$('[data-tab]').forEach(t => t.classList.toggle('on', t.dataset.tab === r)); $$('.tabs a').forEach(a => a.setAttribute('aria-selected', a.hash === '#' + r));
    $$('#nav a').forEach(a => { if (a.hash === '#' + page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); slide(); if (was && PAGES[was] !== page) scrollTo(0, 0); eyeAt(page); if (page === 'connect') connectUI(); if (page === 'ai') greet(); if (was && FX.motion) FX.decode($$('#v-' + page + ' h2')); soon(); place();
  }
  /* a note that came with a link: opened at once when this day is still empty, else you choose */
  let came = '', offered = null; const HALL = { len: [2, 200], wid: [2, 200], uf: [0.2, 1], mf: [0.4, 1], bl: [100, 200000], bd: [1, 90], bm: [1, 60], sens: [70, 120], watts: [1, 5000], count: [1, 40], first: [1, 100], last: [1, 200], noise: [40, 70] };
  function extra(d) { const o = {}, c = get('state/calc'), h = {}, t = planOf(d).slice(0, 30).map(p => [p.time, p.what, p.who || '', p.mode || '']); if (t.length) o.t = t; for (const k in HALL) if (Number(c[k]) !== D['state/calc'][k]) h[k] = Number(c[k]); if (Object.keys(h).length) o.h = h; if (V && V.heads.length !== 4) o.n = V.heads.length; return o; }
  async function incoming() {
    if (!came || !V || !Store.ready('songs')) return; const s = came; came = ''; let o = null; try { o = await Share.read(s); } catch (e) { /* cut in half, or not a note */ } const n = o && Team.unbundle(o);
    if (!n) return toast('This link is not complete. Ask your friend to send it again.', true); if (!Store.canWrite) return refuse(); openDay(n.day); n.more = o;
    if (JSON.stringify(Object.assign(Team.bundle(n.day), extra(n.day))) === JSON.stringify(o)) return toast('This note is already here.'); offered = n; if (Store.mode === 'device' && !Team.touched(n.day)) DO.takeNote(); else { soon(); scrollTo(0, 0); }
  }
  function gotUI() { const n = offered; $('#gotNote').hidden = !n; if (n) $('#gotSay').textContent = T('{}: {} songs. You already have a note for this day.', longDay(n.day), n.songs.length); }

  /* the DNA lies over the steps, so each stretch has the colour of the song under it */
  function place() { const bar = $('#dnaSlot').getBoundingClientRect(), st = $('#steps').getBoundingClientRect(); if (bar.width) Dna.span(st.width ? (st.left - bar.left) / bar.width : 0, st.width ? (st.right - bar.left) / bar.width : 1); }
  function slide() { const a = $('#nav a[aria-current]'), s = $('.slide'); s.style.opacity = a ? 1 : 0; if (a) s.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`; }
  let idle, awake;
  function screen(on) {
    $('#screen').hidden = !on; $('#top').hidden = on; $('#dnaBar').hidden = on; $('#views').hidden = on; Lcd.setFull(on);
    if (on) { const nap = () => { $('#screen').classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => $('#screen').classList.add('idle'), 2600); }; $('#screen').onpointermove = $('#screen').onpointerdown = nap; nap(); if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { awake = w; }, () => {}); }
    else { if (awake) { awake.release(); awake = null; } if (document.fullscreenElement) document.exitFullscreen(); }
  }
  function openScreen() { log('LCD screen opened'); const d = document.documentElement; if (d.requestFullscreen) d.requestFullscreen().catch(() => {}); location.hash = 'screen'; }

  function linkUI() {
    const s = Store.status, el = $('#link'), t = !Store.canWrite ? 'Look only' : { connecting: 'Connecting', slow: 'Slow connection', live: Store.mode === 'pc' ? 'PC connected' : 'Saved, live', alone: 'This device only', trouble: 'Not saved yet' }[s];
    el.className = 'link ' + (s === 'live' ? 'live' : s === 'trouble' ? 'bad' : ''); $('span', el).textContent = t; el.title = t;
  }

  /* ---------- connect page ---------- */
  let gear = null;
  async function qr(url) { if (!window.qrcode) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/qrcode.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  async function connectUI() {
    const I = Store.info, pc = Store.mode === 'pc';
    if (!shape.link2) { shape.link2 = 1; FX.add($('#link2'), FX.link(pc ? [['Phone', 'phone'], ['PC program', 'pc'], ['Equipment', 'gear'], ['LCD', 'lcd']] : [['Phone', 'phone'], ['This page', 'pc'], ['LCD', 'lcd']])); }
    if (!pc) {
      const web = Store.mode === 'claude';
      $('#how').innerHTML = `<p><b>Your phone</b><span>${web ? 'Open this same page in Claude on your phone. What you change shows on every device at once.' : Share.on() ? 'This website keeps the note on each phone. To give it to your team, press Send on WhatsApp on the Today page: the link opens the whole note on their phone. Send it again after a change.' : 'This copy keeps its data in this browser only. Run the PC program to join your phone.'}</span></p><p><b>The LCD</b><span>On the PC joined to the LCD, open this page, go to LCD and press Open LCD screen here.</span></p><p><b>Your friend</b><span>${web ? 'Press Share. Your friend can look, and can change things only if you allow it.' : 'Send the report from the Report page.'}</span></p>`;
      $('#gear').innerHTML = '<div class="p wide"><h2>What this page is</h2><p class="note">This page is a note for the team. It does not switch real lights or the mixer. Each person does that by hand, with the numbers on these pages.</p></div>'; return;
    }
    $('#how').innerHTML = (I.phone ? `<div><b>Your phone</b><div class="qr">${await qr(I.phone)}<span>Join the same Wi-Fi, then scan. Or open <code>${esc(I.addresses[0])}</code> and type PIN <b>${esc(I.pin)}</b></span></div></div>` : `<p><b>This device is joined</b><span>${I.local ? 'The PC has no Wi-Fi or network yet, so phones cannot join.' : 'You can control everything from here.'}</span></p>`)
      + (I.friend ? `<div><b>Your friend, look only</b><div class="qr">${await qr(I.friend)}<span>A friend on the same Wi-Fi can watch the plan, settings and files, but not change them.</span></div>${I.local ? '<button class="txt" type="button" data-do="codes" style="margin-top:8px">Make new codes</button>' : ''}</div>` : '') + '<p><b>The LCD</b><span>On the PC joined to the LCD, go to LCD and press Open LCD screen here. PowerPoint files are turned into pages by themselves.</span></p>';
    if (!I.local) { $('#gear').innerHTML = '<div class="p wide"><p class="note">Equipment is set up on the PC itself.</p></div>'; return; }
    gear = await Store.call('GET', 'api/config'); drawGear();
  }
  const G = (p, label, type, more) => { const v = p.split('.').reduce((o, k) => o[k], gear), id = 'g-' + p.replace(/\W/g, '-'); return type === 'check' ? `<label class="chk" for="${id}"><input type="checkbox" id="${id}" data-g="${p}"${v ? ' checked' : ''}>${label}</label>` : Array.isArray(type) ? `<label for="${id}">${label}<select id="${id}" data-g="${p}">${type.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>` : `<label for="${id}">${label}<input type="${type}" id="${id}" data-g="${p}" value="${esc(v)}" ${more || ''}></label>`; };
  function drawGear() {
    const d = gear.dmx, m = gear.mixer, CH = [['pan', 'Pan'], ['panfine', 'Pan fine'], ['tilt', 'Tilt'], ['tiltfine', 'Tilt fine'], ['dim', 'Dimmer'], ['shutter', 'Shutter'], ['color', 'Colour wheel'], ['gobo', 'Gobo'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue'], ['white', 'White']];
    $('#gear').innerHTML = `<div class="p" style="--i:1"><h2>Moving heads, DMX <output data-g-out="dmx"></output></h2><canvas class="dmx" id="dmxCv" aria-label="DMX values now, channels 1 to 48"></canvas><div class="fields">${G('dmx.out', 'Send through', [['off', 'Nothing yet'], ['artnet', 'Art-Net box'], ['usbpro', 'USB DMX Pro'], ['usbopen', 'USB-DMX cable']])}${d.out === 'artnet' ? G('dmx.ip', 'Box IP address', 'text') + G('dmx.universe', 'Universe', 'number', 'min="0"') : d.out === 'off' ? '' : G('dmx.port', 'Port', 'text')}</div>
      ${V.heads.map(h => d.heads[h.id] ? `<h2 style="margin-top:16px">${esc(h.name)} <button class="btn" type="button" data-test="head:${h.id}">Test</button></h2><div class="fields">${G(`dmx.heads.${h.id}.start`, 'Start address', 'number', 'min="1" max="512"')}${CH.map(([k, n]) => G(`dmx.heads.${h.id}.map.${k}`, n, 'number', 'min="0" max="64"')).join('')}${G(`dmx.heads.${h.id}.flipPan`, 'Turn the other way', 'check')}${G(`dmx.heads.${h.id}.flipTilt`, 'Tilt the other way', 'check')}</div>` : '').join('')}
      <p class="note" style="margin-top:10px">Copy the channel numbers from your light's manual. 0 means the light does not have it. More values, such as colour wheel positions, are in data/config.json.</p></div>
      <div class="gear" style="grid-template-columns:minmax(0,1fr)"><div class="p" style="--i:2"><h2>Room lights</h2>${V.zones.map(z => { const r = gear.room[z.id]; return r ? `<h2 style="margin-top:12px">${esc(z.name)} <output data-g-out="room.${z.id}"></output><button class="btn" type="button" data-test="zone:${z.id}">Test</button></h2><div class="fields" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${G(`room.${z.id}.kind`, 'Switched by', [['off', 'Nothing yet'], ['url', 'Web switch'], ['dmx', 'DMX relay']])}${r.kind === 'url' ? G(`room.${z.id}.on`, 'Address for on', 'url', 'placeholder="http://192.168.1.50/relay/0?turn=on"') + G(`room.${z.id}.off`, 'Address for off', 'url', 'placeholder="http://192.168.1.50/relay/0?turn=off"') : r.kind === 'dmx' ? G(`room.${z.id}.ch`, 'DMX channel', 'number', 'min="1" max="512"') : ''}</div>` : ''; }).join('')}<p class="note" style="margin-top:10px">Use ready-made smart switches. Mains wiring must be done by a registered electrician.</p></div>
      <div class="p" style="--i:3"><h2>Mixer <output data-g-out="mixer"></output><button class="btn" type="button" data-test="mixer:">Test</button></h2><div class="fields">${G('mixer.kind', 'Type', [['off', 'Nothing yet'], ['x32', 'Behringer X32, Midas M32'], ['xair', 'Behringer X Air, Midas MR']])}${m.kind === 'off' ? '' : G('mixer.ip', 'Mixer IP address', 'text') + V.chans.map(k => { if (m.map[k.id] === undefined) m.map[k.id] = 0; return G(`mixer.map.${k.id}`, `${esc(k.name)} is channel`, 'number', 'min="0" max="32"'); }).join('')}</div><p class="note" style="margin-top:10px">An analog mixer cannot be moved from here. Set its knobs to the numbers on the Sound page.</p></div>
      <div class="p" style="--i:4"><h2>AI helper</h2><div class="fields">${G('ai.use', 'Use', [['auto', 'Whatever is ready'], ['ollama', 'Ollama on this PC'], ['claude', 'Claude, my own key'], ['off', 'Built-in help only']])}${G('ai.model', 'Model name, if you want', 'text')}</div><p class="note" style="margin-top:10px">Free and without internet: install Ollama on this PC and download a small model. Or set ANTHROPIC_API_KEY on this PC to use Claude.</p></div></div>`;
    FX.add($('#dmxCv'), FX.dmx); gearStatus();
  }
  function gearStatus() { const s = Store.out && Store.out.status; if (!s) return; $$('[data-g-out]').forEach(o => { const k = o.dataset.gOut, v = k.startsWith('room.') ? s.room[k.slice(5)] : s[k]; o.textContent = v === 'ok' ? 'Sending' : v && v !== 'off' ? v : ''; }); }

  /* ---------- AI ---------- */
  const chat = [];
  function act(a) {                                       /* checks one suggestion; null when it is not allowed or makes no sense */
    if (!a || typeof a !== 'object') return null; const n = (v, lo, hi) => { v = Number(v); return isFinite(v) ? clamp(v, lo, hi) : null; }, ch = V.chans.find(k => k.id === a.ch), z = V.zones.find(k => k.id === a.id), h = V.heads.find(k => k.id === a.id), db = n(a.db, -60, 10);
    switch (a.do) {
      case 'team': case 'songs': return Team.act(a);
      case 'mode': return modeName(a.id) ? { label: `Set the room to ${modeName(a.id)}`, run: () => applyMode(a.id) } : null;
      case 'master': return db === null ? null : { label: `Master to ${db} dB`, run: () => { set('state/audio', { master: { db, mute: false } }); touched(); } };
      case 'fader': return !ch || db === null ? null : { label: `${ch.name} to ${db} dB`, run: () => { set('state/audio', { ch: { [ch.id]: { db } } }); touched(); } };
      case 'mute': return a.ch === 'master' ? { label: a.on ? 'Mute the master' : 'Open the master', run: () => set('state/audio', { master: { mute: !!a.on } }) } : ch ? { label: `${a.on ? 'Mute' : 'Open'} ${ch.name}`, run: () => { set('state/audio', { ch: { [ch.id]: { mute: !!a.on } } }); touched(); } } : null;
      case 'eq': { const v = n(a.db, -12, 6), hz = n(a.hz, 20, 20000); if (v === null || hz === null) return null; const f = Spectrum.nearestEq(hz); return { label: `EQ ${Spectrum.nice(f)} to ${v > 0 ? '+' : ''}${Math.round(v)} dB`, run: () => set('state/audio', { eq: { [f]: Math.round(v) } }) }; }
      case 'zone': return z ? { label: `${z.name} ${a.on ? 'on' : 'off'}`, run: () => { set('state/room', { zones: { [z.id]: { on: !!a.on } } }); touched(); } } : null;
      case 'head': { if (!h) return null; const d = { on: a.on !== false }; if (n(a.dim, 0, 100) !== null) d.dim = Math.round(n(a.dim, 0, 100)); if (Calc.COLORS[a.color]) d.color = a.color; if (Calc.MOVES[a.move]) d.move = a.move; return { label: `${h.name}: ${d.on ? [d.dim !== undefined ? d.dim + '%' : '', d.color, d.move && Calc.MOVES[d.move]].filter(Boolean).join(', ') || 'on' : 'off'}`, run: () => { set('state/heads', { [h.id]: d }); touched(); } }; }
      case 'lcd': return a.show === 'text' && a.text ? { label: `LCD: "${String(a.text).slice(0, 40)}"`, run: () => lcd({ src: 'text', text: String(a.text).slice(0, 160), black: false }) } : a.show === 'black' ? { label: 'LCD black', run: () => lcd({ black: true }) } : a.show === 'clock' ? { label: 'LCD clock', run: () => lcd({ src: 'clock', black: false }) } : a.show === 'ready' ? { label: 'Clear the LCD', run: () => lcd({ src: 'ready', black: false }) } : null;
      case 'plan': { const it = (Array.isArray(a.items) ? a.items : []).filter(p => p && /^([01]?\d|2[0-3]):[0-5]\d$/.test(p.time) && p.what).slice(0, 20); return it.length ? { label: `Add ${it.length} line${it.length > 1 ? 's' : ''} to today's plan`, run: () => it.forEach((p, i) => set('plan/' + Store.uid() + i, { day: today(), time: p.time.padStart(5, '0'), what: String(p.what).slice(0, 120), who: String(p.who || '').slice(0, 60), mode: modeName(p.mode) ? p.mode : '', file: '', done: false, t: Date.now() + i })) } : null; }
    }
    return null;
  }
  function facts() {
    const c = get('state/calc'), L = loud(), a = get('state/audio'), k = Spectrum.view.on ? Spectrum.view.problems : (Store.get('state/check') || {}).problems || [];
    return JSON.stringify({ time: hm(Date.now()), date: today(), mode: get('state/info').mode || 'by hand', hall: { metres: [c.len, c.wid], first_row_m: c.first, last_row_m: c.last, noise_db: Number(c.noise) }, light: { lux_now: Math.round(V.lux), lux_target: V.want.lux, rows: V.zones.map(z => ({ id: z.id, name: z.name, on: z.on, lux: Math.round(z.lux) })) }, heads: V.heads.map(h => ({ id: h.id, name: h.name, on: h.on, dim: h.dim, color: h.color, move: h.move })), sound: { master_db: a.master.db, master_muted: a.master.mute, advised_master_db: L.fader, last_row_db: Math.round(V.back), first_row_db: Math.round(V.front), channels: V.chans.map(q => ({ id: q.id, name: q.name, db: q.db, muted: !!q.mute })), eq: a.eq, speakers: { count: c.count, watts: c.watts, sensitivity: c.sens } }, spectrum: k.map(p => ({ problem: p.title, advice: p.fix })), lcd: { showing: lcdName(), page: Lcd.pages ? `${V.lcd.page} of ${Lcd.pages}` : '' }, team: Team.facts(), plan_today: planOf(today()).map(p => ({ time: p.time, what: p.what, done: !!p.done })) });
  }
  function bubble(m) { const d = document.createElement('div'); d.className = 'msg ' + (m.me ? 'me' : 'it-ai'); d.textContent = m.text; $('#chat').append(d); return d; }
  function buttons(el, dos) { const ok = dos.map(act).filter(Boolean).slice(0, 4); if (!ok.length) return; const box = document.createElement('div'); box.className = 'dos'; ok.forEach(o => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn main'; b.textContent = o.label; b.onclick = () => { if (!Store.canWrite) return refuse(); o.run(); b.disabled = true; b.textContent = 'Done: ' + o.label; log('AI helper: ' + o.label); }; box.append(b); }); el.append(box); }
  function greet() { if (chat.length || $('#chat').children.length) return; bubble({ text: `Hello. I can see your note: ${Team.songs().length} songs so far.\nTell me what you need, or press a question below. When a change can fix it, I give you a button to press.` }); }
  const down = () => { const c = $('#chat'); c.scrollTop = c.scrollHeight; };
  async function askAi(q) {
    q = q.trim(); if (!q || Ai.stop) return; location.hash = 'ai'; chat.push({ me: true, text: q }); bubble({ me: true, text: q }); const el = bubble({ text: '' }); el.classList.add('wait'); down();
    FX.thinking = 1; $('#aiState').textContent = 'Thinking'; $('#aiSend').hidden = true; $('#aiStop').hidden = false; let streamed = false;
    const r = await Ai.ask(q, facts(), t => { streamed = true; el.textContent = t; $('#aiState').textContent = 'Answering'; down(); });
    if (!streamed && FX.motion) { const t0 = performance.now(), full = T(r.say); for (let i = 0; i < full.length; i = Math.floor((performance.now() - t0) * 0.32)) { el.textContent = full.slice(0, i); down(); await new Promise(requestAnimationFrame); } }
    el.textContent = r.say; el.classList.remove('wait'); if (r.note) { const p = document.createElement('p'); p.className = 'note'; p.textContent = r.note; el.prepend(p); }
    chat.push({ text: r.say }); buttons(el, r.dos); FX.thinking = 0; $('#aiState').textContent = 'Ask me about the songs, LCD, lights or sound'; $('#aiSend').hidden = false; $('#aiStop').hidden = true; aiWho(); down();
  }
  function aiWho() { $('#aiWho').textContent = { claude: Store.mode === 'claude' ? 'Claude answers here. It uses your own Claude plan.' : `Claude (${Ai.model}), with your API key.`, ollama: `${Ai.model} on this PC. No internet needed.`, none: Store.mode === 'pc' ? 'Built-in help. Add a free AI on the Connect page.' : 'Built-in help. No AI is connected in this view.' }[Ai.kind]; }

  /* ---------- presses ---------- */
  let refusedAt = 0;
  function refuse() { if (Date.now() - refusedAt > 4000) { refusedAt = Date.now(); toast('You can look, but not change things here. Ask the owner to let you edit.', true); } }
  const heads = d => { set('state/heads', Object.fromEntries(V.heads.filter(h => pick === 'all' || h.id === pick).map(h => [h.id, d]))); touched(); };
  function howMany(n) { const now = V.heads.length, like = V.heads[0] || {}, d = {}; for (let i = 1; i <= 6; i++) { if (i > n) { if (V.heads.some(h => h.id === 'h' + i)) d['h' + i] = null; } else if (!V.heads.some(h => h.id === 'h' + i)) d['h' + i] = Object.assign(newHead(i), { on: !!like.on, dim: like.dim || 40, color: like.color || 'White', move: like.move || 'still' }); } if (n === now) return; if (pick !== 'all' && Number(pick.slice(1)) > n) pick = 'all'; set('state/heads', d); log(`${n} moving heads`); }
  const DO = {
    takeNote() {
      const n = offered, x = n.more, h = {}; offered = null; Team.take(n); planOf(n.day).forEach(p => Store.drop('plan/' + p.id));
      (Array.isArray(x.t) ? x.t : []).slice(0, 30).filter(p => Array.isArray(p) && /^([01]\d|2[0-3]):[0-5]\d$/.test(p[0]) && typeof p[1] === 'string').forEach((p, i) => set('plan/' + Store.uid() + i, { day: n.day, time: p[0], what: p[1].slice(0, 120), who: String(p[2] || '').slice(0, 60), mode: modeName(p[3]) ? p[3] : '', file: '', done: false, auto: false, t: Date.now() + i }));
      for (const k in HALL) { const v = x.h && x.h[k]; if (typeof v === 'number' && isFinite(v)) h[k] = clamp(v, HALL[k][0], HALL[k][1]); } if (Object.keys(h).length) set('state/calc', h); if (Number.isInteger(x.n)) howMany(clamp(x.n, 1, 6));
      toast(T('Note opened: {} songs.', n.songs.length)); log('Note opened from a link'); soon();
    },
    leaveNote() { offered = null; toast('Your own note stays.'); soon(); },
    split() { Team.split(); }, speed() { Team.speed(); },
    roomOn() { set('state/room', { zones: Object.fromEntries(V.zones.map(z => [z.id, { on: true }])) }); touched(); log('All room lights on'); }, roomOff() { set('state/room', { zones: Object.fromEntries(V.zones.map(z => [z.id, { on: false }])) }); touched(); log('All room lights off'); },
    setLux() { const c = get('state/calc'), p = Calc.pickZones(V.zones, c.len * c.wid, c.uf, c.mf, V.want.lux, Calc.mode(c.act).front); set('state/room', { zones: Object.fromEntries(V.zones.map((z, i) => [z.id, { on: p.on[i] }])) }); touched(); log(`Room lights set for ${V.want.lux} lux`); },
    setBeam() { heads({ on: true, dim: clamp(Math.round(Math.max(500, V.lux * 3) / V.beam.lux * 100), 1, 100) }); log('Moving head brightness set by formula'); },
    setSpl() { const L = loud(), o = V.chans.filter(k => k.open); if (L.target <= 0) set('state/audio', { master: { mute: true } }); else { const d = { master: { db: L.fader, mute: false }, ch: {} }; o.forEach(k => { d.ch[k.id] = { db: 0 }; }); if (!o.length && V.mics[0]) d.ch[V.mics[0].id] = { mute: false, db: 0 }; set('state/audio', d); } touched(); log(L.target > 0 ? `Master set to ${L.fader} dB by formula` : 'Master muted'); },
    muteAll() { set('state/audio', { ch: Object.fromEntries(V.chans.map(k => [k.id, { mute: true }])) }); touched(); log('All channels muted'); }, eqFlat() { set('state/audio', { eq: Object.fromEntries(Spectrum.EQ.map(f => [f, 0])) }); log('EQ flat'); },
    useLook() { const h = V.heads.find(k => k.id === pick) || V.heads[0], s = Team.song($('#lookSong').value); if (!h || !s) return; set('songs/' + s.id, { light: { color: h.color, move: h.move, dim: h.dim, speed: h.speed, gobo: h.gobo, ok: false } }); toast(T('Look saved in {}.', s.title)); },
    tones() { $('#mixer').classList.toggle('tones'); }, stopSongs() { Team.stop(); }, motion() { motion(!FX.motion, true); toast(FX.motion ? 'Motion is on' : 'Motion is off'); }, toneOff() { Spectrum.quiet(); }, async codes() { Store.info = await Store.call('POST', 'api/codes', {}); toast('New codes made. Phones must join again.'); connectUI(); }
  };
  const RINGS = { lcd() { const b = !get('state/lcd').black; lcd({ black: b }); log(b ? 'LCD black' : 'LCD on'); }, room() { V.zones.some(z => z.on) ? DO.roomOff() : DO.roomOn(); }, heads() { const on = !V.heads.some(h => h.on); set('state/heads', Object.fromEntries(V.heads.map(h => [h.id, { on }]))); touched(); log(`Moving heads ${on ? 'on' : 'off'}`); }, sound() { const m = get('state/audio').master, d = { master: { mute: !V.silent } }; if (V.silent) { if (m.db <= -59.5) d.master.db = loud().fader; if (!V.chans.some(k => k.open) && V.mics[0]) d.ch = { [V.mics[0].id]: { mute: false, db: 0 } }; } set('state/audio', d); touched(); log(V.silent ? 'Sound on' : 'Sound muted'); } };
  const LCDK = { prev: () => turn(-1), next: () => turn(1), back: () => cmd('back'), fwd: () => cmd('fwd'), play: () => lcd({ play: !get('state/lcd').play }), black: RINGS.lcd, ready: () => { lcd({ src: 'ready', black: false }); log('LCD cleared'); }, office: async () => { try { await Store.call('POST', 'api/open', { id: get('state/lcd').file }); } catch (e) { toast(e.message, true); } } };

  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn,.mood'); if (b && FX.motion && !b.disabled) { const r = b.getBoundingClientRect(), i = document.createElement('i'); i.className = 'rip'; i.style.left = e.clientX - r.left + 'px'; i.style.top = e.clientY - r.top + 'px'; b.append(i); setTimeout(() => i.remove(), 650); }
    if (e.target.type === 'range') held = e.target;
  });
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { if (held) { held = null; soon(); } });
  document.addEventListener('click', async e => {
    const t = e.target.closest('button,[data-ask]'); if (!t) return; const d = t.dataset;
    if (['go', 'mv', 'rdy', 'sdel', 'lc', 'how', 'tempo'].some(k => d[k]) && !Store.canWrite) return refuse();
    if (Team.press(d)) return;
    if (d.sw) { let v = !!peek(d.sw); poke(d.sw, !v); const on = d.inv ? v : !v; log(`${t.getAttribute('aria-label')} ${on ? 'on' : 'off'}`); touched(); }
    else if (d.mode) applyMode(d.mode); else if (d.ring) RINGS[d.ring](); else if (d.lcd) LCDK[d.lcd](); else if (d.do) DO[d.do](); else if (d.show) showFile(d.show);
    else if (d.take) { const f = fileOf(d.take); try { await Store.takeOut(f); } catch (x) { if (!x || x.code !== 'declined') toast((x && x.message) || 'This file could not be saved here.', true); } }
    else if (d.del) { if (armed !== d.del) return arm(d.del); armed = ''; const f = fileOf(d.del); if (!f) return; if (get('state/lcd').file === f.id) lcd({ src: 'ready', file: '' }); await Store.dropFile(f); log(`File deleted: ${f.name}`); }
    else if (d.key) { try { await Store.call('POST', 'api/key', { key: d.key }); } catch (x) { toast(x.message, true); } }
    else if (d.pick) { pick = d.pick; soon(); } else if (d.hsw) { const h = V.heads.find(k => k.id === pick) || V.heads[0]; heads({ on: !h.on }); log(`Moving head ${h.on ? 'off' : 'on'}`); } else if (d.hc) { heads({ color: d.hc }); log(`Moving head ${d.hc.toLowerCase()}`); }
    else if (d.zdel) { if (V.zones.length > 1) set('state/room', { zones: { [d.zdel]: null } }); } else if (d.run) runItem(d.run); else if (d.undo) set('plan/' + d.undo, { done: false }); else if (d.pdel) Store.drop('plan/' + d.pdel);
    else if (d.edit) { const p = Store.get('plan/' + d.edit); editing = d.edit; $('#pTime').value = p.time; $('#pWhat').value = p.what; $('#pWho').value = p.who || ''; $('#pMode').value = p.mode || ''; $('#pFile').value = p.file || ''; $('#planFormTitle').textContent = 'Change this line'; $('#pSave').textContent = 'Save'; $('#pCancel').hidden = false; $('#pWhat').focus(); }
    else if (d.open) { opened = opened === d.open ? '' : d.open; soon(); } else if (d.rsave) { const r = Store.get('records/' + d.rsave); save(`PA-report-${r.day}.html`, asHtml(r.sections, r.day)); } else if (d.rdel) { if (armed !== d.rdel) return arm(d.rdel); armed = ''; Store.drop('records/' + d.rdel); }
    else if (d.kind) Spectrum.setKind(d.kind); else if (d.demo) Spectrum.demo(d.demo); else if (d.tone) { toneNow = d.tone; const [k, s] = d.tone.split(':'); Spectrum.play(k, Number(s), Number($('#toneVol').value)); log('Speaker test'); }
    else if (d.eq) { set('state/audio', { eq: Object.fromEntries(JSON.parse(d.eq).map(q => [q.hz, q.db])) }); toast('Set on the EQ. Now copy it to your mixer.'); log('EQ set from the spectrum'); } else if (d.fix) { const x = JSON.parse(d.fix); set('state/calc', { circ: Object.assign({ type: x.type }, x.hz ? { hz: x.hz } : {}, x.db ? { db: x.db } : {}) }); location.hash = 'circuit'; }
    else if (d.circ) set('state/calc', { circ: { type: d.circ } }); else if (d.ask) askAi(d.ask);
    else if (d.test) { const [what, id] = d.test.split(':'); try { toast((await Store.call('POST', 'api/test', { what, id })).text); } catch (x) { toast(x.message, true); } }
  });
  document.addEventListener('input', e => {
    const el = e.target, d = el.dataset; if (el.type === 'range') fill(el);
    if (d.b) { let v = el.value; if (el.type === 'number') { if (v === '' || !el.validity.valid) return; v = Number(v); } else if (el.type === 'range') v = Number(v); else if (el.tagName !== 'SELECT') { later(el); return; } poke(d.b, v); if (el.type === 'range' && !d.b.includes('eq.') && !d.b.includes('lcd')) touched(); }
    else if (d.h && el.type === 'range') heads({ [d.h]: Number(el.value) }); else if (el.id === 'toneVol') Spectrum.toneLevel(Number(el.value));
  });
  document.addEventListener('change', async e => {
    const el = e.target, d = el.dataset;
    if (d.b && el.type === 'number' && el.value !== '') { const v = clamp(Number(el.value), Number(el.min), Number(el.max)); el.value = v; poke(d.b, v); }
    if (d.b && el.type === 'range') log(`${el.getAttribute('aria-label') || 'Volume'} ${SHOW[d.b.includes('eq.') || /\.(lo|mid|hi)$/.test(d.b) ? 'sign' : d.b.includes('vol') ? 'pct' : 'db'](Number(el.value))}`, d.b);
    if (d.h && el.tagName === 'SELECT') { heads({ [d.h]: el.value }); log(`Moving head ${el.options[el.selectedIndex].text.toLowerCase()}`); }
    if (d.g) { const ks = d.g.split('.'), last = ks.pop(), o = ks.reduce((q, k) => q[k], gear); o[last] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value.trim(); try { gear = await Store.call('POST', 'api/config', gear); } catch (x) { toast(x.message, true); } if (el.tagName === 'SELECT') drawGear(); }
    if (el.id === 'headMany') { if (!Store.canWrite) { refuse(); return soon(); } howMany(Number(el.value)); }
    if (el.id === 'pick') { const l = [...el.files]; el.value = ''; send(l); } if (el.id === 'specFile' && el.files[0]) { const f = el.files[0]; el.value = ''; Spectrum.open(f); } if (el.id === 'specHear') Spectrum.hear(el.checked); if (/^(planDay|homeDay)$/.test(el.id) && el.value) openDay(el.value); if (el.id === 'aKind') { if (!Store.canWrite) { refuse(); return soon(); } Team.setKind(el.value); soon(); }
    if (d.mood) { const s = Team.song(d.mood); if (s) Team.remood(s, el.value); }
  });
  document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key;
    if (PAGES[route] === 'home' && /^[0-9]$/.test(k)) return Team.level3(Number(k)); if (PAGES[route] === 'home') { if (k === 'ArrowRight' ? Team.nudge(1) : k === 'ArrowLeft' ? Team.nudge(-1) : false) e.preventDefault(); }
    else if (route === 'screen' || route === 'lcd') { if (k === 'ArrowRight' || k === 'PageDown') { if (turn(1)) e.preventDefault(); } else if (k === 'ArrowLeft' || k === 'PageUp') { if (turn(-1)) e.preventDefault(); } else if (k === 'b' || k === 'B' || k === '.') RINGS.lcd(); }
  });
  function wire() {
    const on = (id, ev, fn) => $('#' + id).addEventListener(ev, fn), form = (id, fn) => on(id, 'submit', e => { e.preventDefault(); if (!Store.canWrite && id !== 'aiForm') return refuse(); fn(); });
    form('msgForm', () => { const t = $('#msg').value.trim(); if (t) { lcd({ src: 'text', text: t, black: false }); log('LCD: words'); } });
    form('cntForm', () => { const [h, m] = $('#cntTo').value.split(':').map(Number), d = new Date(); d.setHours(h, m, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); lcd({ src: 'count', untilAt: d.getTime(), say: $('#cntSay').value.trim(), black: false }); log(`LCD: countdown to ${$('#cntTo').value}`); });
    form('planForm', () => { const id = editing || Store.uid(), old = editing ? Store.get('plan/' + editing) : {}; set('plan/' + id, { day: old.day || planDay, time: $('#pTime').value, what: $('#pWhat').value.trim(), who: $('#pWho').value.trim(), mode: $('#pMode').value, file: $('#pFile').value, done: !!old.done, auto: false, t: old.t || Date.now() }); reset(); });
    form('autoForm', () => fillPlan($('#aStart').value, $('#aEnd').value)); form('aiForm', () => { const q = $('#aiText').value; $('#aiText').value = ''; askAi(q); });
    const reset = () => { editing = ''; ['pWhat', 'pWho'].forEach(i => { $('#' + i).value = ''; }); $('#planFormTitle').textContent = 'Add a time'; $('#pSave').textContent = 'Add'; $('#pCancel').hidden = true; };
    on('pCancel', 'click', reset); on('showClock', 'click', () => { lcd({ src: 'clock', black: false }); log('LCD: clock'); }); on('openScreen', 'click', openScreen); on('screenExit', 'click', () => { location.hash = 'lcd'; }); on('aiStop', 'click', () => Ai.stop && Ai.stop.abort());
    on('aiText', 'keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#aiForm').requestSubmit(); } }); on('listen', 'click', () => { if (Spectrum.view.on) Spectrum.stop(); else Spectrum.listen(); });
    on('addZone', 'click', () => { const id = 'abcdefgh'.split('').find(k => !V.zones.some(z => z.id === k)); if (!id) return toast('Eight light rows is the most.', true); set('state/room', { zones: { [id]: { n: Date.now(), name: 'Light row ' + (V.zones.length + 1), lamps: 4, lm: 2100, on: false } } }); });
    on('addMic', 'click', () => { let i = 1; while (get('state/audio').ch['m' + i]) i++; set('state/audio', { ch: { ['m' + i]: { n: Math.max(...V.chans.filter(k => k.n < 9).map(k => k.n), 0) + 0.1, name: 'Mic ' + i, kind: 'mic', db: 0, mute: true, lo: 0, mid: 0, hi: 0 } } }); });
    on('copyRep', 'click', () => copy(asText(sections(), today())));
    const copy = async t => { try { await navigator.clipboard.writeText(t); toast('Copied. Paste it in any chat.'); } catch (e) { const a = document.createElement('textarea'); a.value = t; a.rows = 8; a.readOnly = true; $(PAGES[route] === 'home' ? '.give' : '#friendQr').append(a); a.select(); toast('Copy the marked text.'); } };
    Team.init({ $, $$, esc, ico, i3, get, set, peek, poke, log, toast, build, fresh, files, fileOf, canShow, lcd, showFile, today, longDay, mem, refuse, soon, copy, askAi, extra, mode: applyMode, V: () => V }); Team.ready = true;
    on('saveHtml', 'click', () => save(`PA-report-${today()}.html`, asHtml(sections(), today()))); on('saveCsv', 'click', () => save(`PA-report-${today()}.csv`, asCsv(sections())));
    on('keep', 'click', () => { set('records/' + Store.uid(), { day: today(), t: Date.now(), title: get('state/info').event || modeName(get('state/info').mode) || 'Record', sections: sections() }); log('Record kept'); toast('Kept with today\'s date.'); });
    on('motion', 'click', () => motion(!FX.motion, true)); on('lang', 'click', () => { Lang.set(Lang.now === 'zh' ? 'en' : 'zh'); for (const k in shape) delete shape[k]; $$('[data-h]').forEach(el => { if (el.classList.contains('answer')) delete el.dataset.h; }); soon(); slide(); });
    const dz = $('#drop'); for (const t of ['dragover', 'dragenter']) dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }); for (const t of ['dragleave', 'drop']) dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }); dz.addEventListener('drop', e => send([...e.dataTransfer.files]));
    $$('.radar').forEach(cv => { let id = null; const aim = e => { const p = FX.radarAt(cv, e), d = { pan: p.pan, tilt: p.tilt }; if (id) set('state/heads', { [id]: d }); else heads(d); touched(); };
      cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); const p = FX.radarAt(cv, e), xy = (a, t) => [t / 90 * Math.sin(a * Math.PI / 180), t / 90 * Math.cos(a * Math.PI / 180)], q = xy(p.pan, p.tilt); id = null; if (cv.id === 'radar1') { const near = V.heads.map(h => { const o = xy(h.pan, h.tilt); return [Math.hypot(o[0] - q[0], o[1] - q[1]), h.id]; }).sort((a, b) => a[0] - b[0])[0]; if (near && near[0] < 0.25) id = near[1]; } aim(e); });
      cv.addEventListener('pointermove', e => { if (cv.hasPointerCapture(e.pointerId)) aim(e); }); cv.addEventListener('pointerup', () => log('Moving head aimed', 'aim')); });
    $$('.plancv').forEach(cv => cv.addEventListener('click', e => { const z = FX.planHit(cv, e); if (z) { set('state/room', { zones: { [z.id]: { on: !z.on } } }); touched(); log(`${z.name} lights ${z.on ? 'off' : 'on'}`); } }));
    const sp = $('#spec'); sp.addEventListener('pointermove', e => { const b = sp.getBoundingClientRect(); FX.hover({ x: e.clientX - b.left }); }); sp.addEventListener('pointerleave', () => FX.hover(null));
    addEventListener('hashchange', go); addEventListener('resize', () => { slide(); place(); });
  }
  const lcdOnly = () => location.hash === '#screen';
  function eyeAt(page) {                          /* one 3D picture; it moves to the page that needs it */
    if (!window.Hall || !Hall.ok) return; $('#seeBox').hidden = false;
    if (page === 'home') Hall.mount($('#eye'), Team.ready ? Team.view : 'desk', false); else if (page === 'lights') { Hall.split = 0; Hall.mount($('#eye2'), 'seat', true); } else Hall.mount(null);
  }
  function motion(on, chosen) { FX.motion = on; document.body.classList.toggle('calm', !on); document.body.classList.toggle('move', !!on && !!chosen); $('#motion').setAttribute('aria-pressed', on); $('#motion').textContent = on ? 'Motion on' : 'Motion off'; if (window.Dna) Dna.touch(); if (window.Hall) Hall.touch(); if (chosen) mem.set('motion', on ? 'on' : 'off'); FX.touch(); }

  /* ---------- begin ---------- */
  window.App = { loud, act };
  async function start(back) {
    back = back || {}; const m = mem.get('motion'); motion(m ? m === 'on' : !matchMedia('(prefers-reduced-motion:reduce)').matches, !!m); Boot.step('page', 0.5);
    $('#nav').insertAdjacentHTML('beforeend', [['home', 'Today', 'home'], ['times', 'Times', 'time'], ['lcd', 'LCD', 'lcd'], ['lights', 'Lights', 'lights'], ['sound', 'Sound', 'sound'], ['report', 'Report', 'report'], ['ai', 'AI', 'ai']].map(([id, n, i]) => `<a href="#${id}">${i3(i)}${ico(i)}<span>${n}</span></a>`).join(''));
    $('#pMode').innerHTML = '<option value="">Leave as it is</option>' + Calc.MODES.map(k => `<option value="${k.id}">${k.name}</option>`).join(''); $('#specDemos').innerHTML = Object.entries(Spectrum.EXAMPLES).map(([id, n]) => `<button class="btn" type="button" data-demo="${id}">${n}</button>`).join('');
    $('#asks').innerHTML = ['My mic is howling', 'How loud should I set it?', 'What is wrong with the sound?', 'Good lights for a slow song', 'How do I show slides?'].map(q => `<button class="btn" type="button" data-ask="${q}">${q}</button>`).join(''); $('#planDay').value = $('#homeDay').value = planDay; $$('input[type=range]').forEach(fill);
    model(); wire();
    FX.add($('#logo'), FX.logo); FX.add($('#stage'), FX.stage); FX.add($('#ribbon'), FX.ribbon); $$('.lcdcv').forEach(cv => FX.add(cv, (x, w, h, t) => Lcd.paint(x, w, h, t, true))); $$('.radar').forEach(cv => FX.add(cv, FX.radar)); $$('.fan').forEach(cv => FX.add(cv, FX.fan)); $$('.plancv').forEach(cv => FX.add(cv, FX.plan)); FX.add($('#gauge'), FX.gauge); FX.add($('#beam'), FX.beam); FX.add($('#spec'), FX.spec); FX.add($('#orb'), FX.orb); FX.add($('#link1'), FX.link([['Phone', 'phone'], ['System', 'pc'], ['LCD', 'lcd']])); FX.add($('#screenCv'), (x, w, h, t) => Lcd.paint(x, w, h, t, false));
    Lcd.onChange = soon; Spectrum.onChange(soon); Store.on(ch => { if (ch.includes('refused')) refuse(); soon(); if (Store.ready('songs')) { incoming(); if (!looked) { looked = true; const d = Store.list('songs').map(s => s.day).filter(x => x > today()).sort()[0]; if (d && planDay === today() && !Team.touched(today())) openDay(d); } } }); let looked = false;      /* nothing written for today: open the next note */
    if (back.hash) location.hash = back.hash; for (const k in back.typed || {}) if ($('#' + k)) $('#' + k).value = back.typed[k]; (back.chat || []).forEach(c => { chat.push(c); bubble(c); });
    load3(); go(); let day = today(); Boot.step('page');
    Promise.all([Boot.engine, Boot.dna]).then(([ok, bytes]) => { const big = !Boot.open; if (big) { [Dna.see, Dna.tilt] = Boot.view(); Dna.build = 0; } return Dna.start($(big ? '#bootDna' : '#dnaSlot'), ok ? bytes : null); }).then(() => { Boot.step('dna'); place(); if (Boot.open && !$('#dnaSlot canvas')) { Dna.build = 1; Dna.mount($('#dnaSlot')); } }); Boot.engine.then(ok => ok && !lcdOnly() ? Boot.hall : null).then(b => b && window.Hall ? Hall.start(b) : false).then(ok => { Boot.step('hall'); if (!ok) return; document.body.classList.add('has3d'); Hall.onLost = () => { $('#seeBox').hidden = true; soon(); }; eyeAt(PAGES[route]); soon(); });
    Boot.onOpen(() => { slide(); place(); if (FX.motion) FX.decode([$('#sysName'), ...$$('.view.on h2')]); });
    setInterval(() => { const d = new Date(); $('#clock').innerHTML = `${pad(d.getHours())}:${pad(d.getMinutes())}<span>:${pad(d.getSeconds())}</span>`; if (V && !document.hidden) { if (today() !== day) { if (planDay === day) openDay(today()); day = today(); Store.watch('log/' + day); soon(); } if (d.getSeconds() === 0) soon(); else tickPlan(); } }, 1000);
    await Store.start({ docs: ['state/info', 'state/lcd', 'state/room', 'state/heads', 'state/audio', 'state/calc', 'state/check', 'log/' + today(), 'team/' + today()], lists: ['plan', 'files', 'records', 'songs'], defaults: D }); Boot.step('notes'); $('.byhand').hidden = Store.mode === 'pc';
    $('#pick').disabled = !Store.canUpload; $('#dropHint').textContent = !Store.canUpload ? 'Only people who can edit this page may send files' : Store.mode === 'pc' ? 'PowerPoint, PDF, pictures, video' : 'PDF, pictures, MP4. Save PowerPoint as PDF first'; if (Store.mode === 'device') $('#lcdHow').textContent = 'Press this on the PC that is joined to the LCD. Then use the arrow keys of that PC, and B for black.';
    if (Share.on()) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'site.webmanifest'; document.head.append(l); }
    if (route === 'connect') connectUI(); soon(); await Ai.init(); aiWho();
  }
  const hot = window.claude && window.claude.hot; aiWhoSafe();
  function aiWhoSafe() { $('#aiWho').textContent = 'Connecting'; }
  if (hot && hot.snapshot) hot.snapshot(() => ({ hash: location.hash, chat: chat.slice(-12), typed: Object.fromEntries(['msg', 'cntSay', 'pWhat', 'pWho', 'aiText', 'sTitle', 'sBy'].map(i => [i, $('#' + i).value])) }));
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
