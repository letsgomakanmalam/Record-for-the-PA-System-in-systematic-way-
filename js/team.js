/* team.js: the note for tonight. Four people (songs, LCD, lights, sound), a set up step, 4 to 6 songs and a pack up step.
   Pick a step: the picture shows how the hall should look, and each person sees their own job. */
(function (root) {
  'use strict';
  const MIN = 4, MAX = 6, T = (s, ...v) => Lang.t(s, ...v);
  const POSTS = [
    { id: 'song', name: 'Songs', icon: 'song', tip: 'Put in 4 to 6 songs before the sound check. Tell the others at once if a song changes.',
      setup: 'Put every song in one playlist, in the right order. Play the start of each file. Turn off phone and PC notifications.', pack: 'Fade the music out slowly. Save the song list for next time.' },
    { id: 'lcd', name: 'LCD', icon: 'lcd', tip: 'Song name for 5 seconds, then the picture or video. Black between songs.',
      setup: 'Join the PC to the LCD. Open every picture and video once. Turn off the screen saver.', pack: 'Show a thank you picture until people leave. Then shut down the PC and roll up the cables.' },
    { id: 'light', name: 'Lights', icon: 'lights', tip: 'Room lights off from the first song. One main colour for each song. Never point a head at eyes.',
      setup: 'Test each row of room lights and each moving head. Try the colour of every song once.', pack: 'Room lights on first, so people walk safely. Let the moving heads cool down before you move them.' },
    { id: 'sound', name: 'Sound', icon: 'sound', tip: 'Voice louder than the music. Mute the mics between songs. First row stays under 100 dB.',
      setup: 'Switch on the mixer first and the amplifiers last. Check every mic. Walk to the last row and listen.', pack: 'Mute everything. Switch off the amplifiers first and the mixer last. Count the mics.' }
  ];
  const START = { goal: '', now: '', nowAt: 0 }, HOW = [['good', 'Good'], ['small', 'Small problem'], ['big', 'Big problem']];
  POSTS.forEach(p => { START[p.id] = { who: '', note: p.tip, setup: p.setup, pack: p.pack, setupOk: false, packOk: false }; });
  let A, day = '', me = '', sel = '', was = null, mood = 'calm', tempo = 'slow';          /* A = helpers from app.js */

  const path = () => 'team/' + day;
  function open(d) { day = d; sel = ''; was = null; if (!Store.defaults[path()]) Store.defaults[path()] = START; Store.watch(path()); }
  const team = () => A.get(path());
  const songs = d => Store.list('songs').filter(s => s.day === (d || day)).sort((a, b) => a.n - b.n || a.t - b.t);
  const secs = t => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(t || ''); return m ? m[1] * 60 + Number(m[2]) : 240; };
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const level = s => Calc.loudness(Object.assign({}, A.get('state/calc'), { target: s.sound.db, kind: 'song', noise: 0 }));
  const zh = () => Lang.now === 'zh', dot = () => zh() ? '。' : '.', gap = () => zh() ? '' : ' ', list2 = a => a.filter(Boolean).join(zh() ? '，' : ', '), colon = (k, v) => `${k}${zh() ? '：' : ': '}${v}`;
  const rgbOf = s => Calc.COLORS[s.light.color] || [255, 255, 255];

  const tempoOf = s => Calc.tempo(s.tempo || Calc.tempoOf(s.mood));
  function fresh(id, speed) {
    const m = Calc.mood(id), t = Calc.tempo(speed);
    return { song: { note: m.song, ok: false }, lcd: { file: '', note: m.lcd, ok: false }, light: { color: m.color, move: Calc.moveFor(m.move, t.id), dim: m.dim, speed: t.speed, gobo: m.gobo, note: m.light, ok: false }, sound: { mics: Math.min(m.mics, Math.max(1, A.V().mics.length)), db: m.db, note: m.sound, ok: false } };
  }
  function add(o) {
    const list = songs(); if (list.length >= MAX) { A.toast('Six songs is the most.', true); return ''; }
    const m = Calc.mood(o.mood).id, id = Store.uid(), sp = Calc.TEMPOS.some(t => t.id === o.tempo) ? o.tempo : Calc.tempoOf(m);
    A.set('songs/' + id, Object.assign({ day, n: list.length ? Math.max(...list.map(s => s.n)) + 1 : 1, t: Date.now(), title: String(o.title).slice(0, 80), by: String(o.by || '').slice(0, 60), len: /^\d{1,2}:[0-5]\d$/.test(o.len) ? o.len : '4:00', mood: m, tempo: sp, done: false }, fresh(m, sp)));
    A.log(`Song added: ${o.title}`); return id;
  }
  /* a new mood changes the settings, and only the notes nobody has rewritten */
  function remood(s, id) {
    const old = Calc.mood(s.mood), now = fresh(id, tempoOf(s).id), d = { mood: id, song: {}, lcd: {}, light: Object.assign({}, now.light), sound: { mics: now.sound.mics, db: now.sound.db } };
    POSTS.forEach(p => { const mine = s[p.id] || {}; d[p.id].ok = false; delete d[p.id].note; if (!mine.note || mine.note === old[p.id]) d[p.id].note = now[p.id].note; });
    A.set('songs/' + s.id, d);
  }
  function setTempo(id, sp) { const s = songs().find(k => k.id === id), t = Calc.tempo(sp); if (s) A.set('songs/' + id, { tempo: t.id, light: { speed: t.speed, move: Calc.moveFor(s.light.move, t.id), ok: false }, lcd: { ok: false } }); }
  function move(id, by) { const l = songs(), i = l.findIndex(s => s.id === id), o = l[i + by]; if (!o) return; const a = l[i].n, b = o.n === a ? a + by : o.n; A.set('songs/' + id, { n: b }); A.set('songs/' + o.id, { n: a }); }

  /* what one person does in one song, in words */
  function job(s, id) {
    const p = s[id] || {}, note = p.note ? gap() + T(p.note) : '';
    if (id === 'song') return `${T('Play {}, {}, {}.', s.title + (s.by ? ` (${s.by})` : ''), s.len, T(tempoOf(s).song))}${note}`;
    if (id === 'lcd') { const f = p.file && A.fileOf(p.file); return `${f ? T('Show {}.', f.name) : T('Show the song name.')}${note}${gap()}${T(tempoOf(s).lcd)}`; }
    if (id === 'light') return `${list2([T(p.color), T(Calc.MOVES[p.move].toLowerCase()), p.move === 'still' ? '' : T(tempoOf(s).say), p.dim + '%'])}${dot()}${note}`;
    const L = level(s); return `${list2([T(p.mics > 1 ? '{} mics' : '{} mic', p.mics), T('master {} dB, about {} dB at the last row.', L.fader, Math.round(L.back))])}${note}`;
  }

  /* the same in two or three words, for the names in the picture */
  function brief(st, id) {
    const t = team(), s = st.song || (st.empty ? Object.assign({ len: '', mood, tempo }, fresh(mood, tempo)) : null); if (!s) return t[id].who || T(t[id][st.id + 'Ok'] ? 'Ready' : 'Not ready yet');
    if (id === 'song') return list2([T(tempoOf(s).name), s.len]); if (id === 'lcd') { const f = s.lcd.file && A.fileOf(s.lcd.file); return f ? f.name : T('Song name'); }
    if (id === 'light') return list2([T(s.light.color), s.light.dim + '%']); return list2([T(s.sound.mics > 1 ? '{} mics' : '{} mic', s.sound.mics), s.sound.db + ' dB']);
  }
  let view = '';                                  /* '' = with the team, or behind the chosen person */
  const VIEW = [['', ''], ['seat', 'Seat'], ['stage', 'Stage'], ['side', 'Side'], ['singer', 'Singer']];
  function eye(st, z) {                           /* the 3D picture: where we stand, who is who, how fine it is */
    const on = !!(root.Hall && Hall.ok), { esc, ico, build } = A; A.$('#views3d').hidden = A.$('#lev').hidden = !on; if (!on) { A.$('#tags').innerHTML = ''; FX.tags = null; return; }
    if (Hall.place === 'eye') Hall.go(view || me || 'desk'); const t = team(), near = !view;
    build('views3d', view + me + z, () => VIEW.map(([k, n]) => `<button type="button" data-view="${k}" aria-pressed="${k === view}">${T(k ? n : me ? 'My place' : 'Our desk')}</button>`).join(''));
    if (build('tags', JSON.stringify([POSTS.map((p, i) => [t[p.id].who, st.ok[i], brief(st, p.id)]), near, me, z]), () => POSTS.map((p, i) => `<button type="button" class="tag ${p.id}${me === p.id ? ' mine' : ''}${st.ok[i] ? ' ok' : ''}" data-iam="${me === p.id ? '' : p.id}"><b>${T(p.name)}${st.ok[i] ? ico('check') : ''}</b><span translate="no">${esc(near && t[p.id].who ? t[p.id].who : brief(st, p.id))}</span></button>`).join(''))) { FX.tags = A.$$('.tag'); A.$('#tags').classList.toggle('far', !near); FX.tagNew(); }
    build('levs', Hall.level + z, () => Hall.LEVELS.map((n, i) => `<button type="button" data-level="${i}" aria-pressed="${i === Hall.level}" class="${i <= Hall.level ? 'in' : ''}" title="${T(n)}">${i}</button>`).join(''));
    if (!speeds.length || A.$('#levNow').textContent !== String(Hall.level)) A.$('#levNow').textContent = Hall.level; const say = colon(Hall.level, T(Hall.LEVELS[Hall.level])) + dot() + (speeds.length || !matchMedia('(hover:hover)').matches ? '' : gap() + T('Keys 0 to 9 change it too.')); if (A.$('#levSay').textContent !== say) A.$('#levSay').textContent = say; A.$('#splitBtn').setAttribute('aria-pressed', !!Hall.split);
  }
  let speeds = [];
  async function speed() {                        /* pictures a second at every level, on this phone or PC */
    const b = A.$('#speedBtn'), show = l => { speeds = l; A.$$('#levs [data-level]').forEach((el, i) => { const r = l.find(k => k.level === i); el.innerHTML = r ? `${i}<small>${r.fps}</small>` : String(i); el.classList.toggle('slow', !!r && r.fps < 28); }); };
    if (b.disabled) return; b.disabled = true; b.textContent = T('Measuring'); const got = await Hall.measure(show); b.disabled = false; b.textContent = T('Measure the speed'); if (got && got.length === 10) { show(got); A.$('#levSay').textContent = T('The small numbers are pictures a second on this device. 30 or more looks smooth.'); } else A.toast('Keep the picture on the screen while it measures.');
  }

  /* ---------- the steps of the night ---------- */
  function steps() {
    const list = songs(), t = team(), side = (id, name) => ({ id, name, icon: id, rgb: id === 'setup' ? [53, 220, 211] : [120, 170, 190], ok: POSTS.map(p => !!t[p.id][id + 'Ok']) });
    const out = [side('setup', 'Set up')].concat(list.map((s, i) => ({ id: s.id, n: i + 1, name: s.title, rgb: rgbOf(s), ok: POSTS.map(p => !!(s[p.id] && s[p.id].ok)), done: s.done, now: s.id === t.now, song: s })));
    for (let i = list.length; i < Math.max(MIN, Math.min(MAX, list.length + 1)); i++) out.push({ id: i === list.length ? 'new' : 'new' + i, n: i + 1, empty: true, need: i < MIN, rgb: i < MIN ? [150, 108, 40] : [45, 90, 104], ok: [] });
    return out.concat(side('pack', 'Pack up'));
  }
  function picked(all) {
    all = all || steps(); const t = team(); let s = all.find(k => k.id === sel || (k.id === 'new' && /^new/.test(sel)));
    if (!s) s = all.find(k => k.now) || (all.some(k => k.done) ? all.find(k => k.song && !k.done) || all[all.length - 1] : all.find(k => k.song)) || all[0]; sel = s.id; return s;
  }
  function pick(id) { sel = id; A.soon(); }
  function nudge(by) { const all = steps().filter(s => !s.empty || s.id === 'new'), i = all.findIndex(s => s.id === picked().id), o = all[i + by]; if (o) pick(o.id); return !!o; }

  /* how the hall should look in this step; the pictures use it */
  function look(V) {
    const st = picked(), info = A.get('state/info'), base = { set: st.id, zones: V.zones, heads: V.heads, mics: V.mics, lux: 0, level: 0, people: 1, mood: '', bpm: 90 };
    if (!st.song && !st.empty) return Object.assign(base, { zones: V.zones.map(z => Object.assign({}, z, { on: true })), lux: 340, heads: V.heads.map(h => Object.assign({}, h, { on: false })), mics: V.mics.map(m => Object.assign({}, m, { open: false })), people: 0, lcd: { title: st.id === 'pack' ? T('Thank you') : info.event || T('Test picture'), sub: '', rgb: st.rgb, test: st.id === 'setup' } });
    const s = st.song || Object.assign({ title: T('Song {}', st.n), by: T(Calc.mood(mood).name), mood, tempo }, fresh(mood, tempo)), m = Calc.mood(s.mood), rgb = rgbOf(s), f = s.lcd.file && A.fileOf(s.lcd.file);
    return Object.assign(base, { zones: V.zones.map(z => Object.assign({}, z, { on: false })), mood: s.mood, bpm: tempoOf(s).bpm, level: Calc.clamp((s.sound.db - 45) / 50, 0.05, 1), lcd: { title: s.title, sub: s.by || '', rgb, file: f ? f.name : '' }, mics: V.mics.map((c, i) => Object.assign({}, c, { open: i < s.sound.mics })),
      heads: V.heads.map((h, k) => Object.assign({}, h, { on: true, color: s.light.color, rgb, move: s.light.move, dim: s.light.dim, speed: s.light.speed, size: 50, strobe: 0, gobo: s.light.gobo || 'Open', pan: (k % 2 ? -1 : 1) * m.pan, tilt: m.tilt })) });
  }

  /* one person presses Start: every phone and PC goes to this song */
  function go(id) {
    const list = songs(), i = list.findIndex(s => s.id === id), s = list[i]; if (!s) return; const t = team(), V = A.V(), m = Calc.mood(s.mood), L = level(s);
    if (t.now && t.now !== id && list.some(x => x.id === t.now)) A.set('songs/' + t.now, { done: true });
    A.set(path(), { now: id, nowAt: Date.now() }); A.set('songs/' + id, { done: false, at: Date.now() }); sel = id;
    if (day !== A.today()) return;
    A.set('state/room', { zones: Object.fromEntries(V.zones.map(z => [z.id, { on: false }])) });
    A.set('state/heads', Object.fromEntries(V.heads.map((h, k) => [h.id, { on: true, color: s.light.color, move: s.light.move, dim: s.light.dim, speed: s.light.speed, size: 50, strobe: 0, gobo: s.light.gobo || 'Open', pan: (k % 2 ? -1 : 1) * m.pan, tilt: m.tilt }])));
    let n = 0; A.set('state/audio', { master: { db: L.fader, mute: false }, ch: Object.fromEntries(V.chans.map(c => { const on = c.kind === 'mic' ? n++ < s.sound.mics : true; return [c.id, on ? { mute: false, db: 0 } : { mute: true }]; })) });
    A.set('state/calc', { act: 'show', dbT: s.sound.db, luxT: 0 }); A.set('state/info', { mode: '' });
    const f = s.lcd.file && A.fileOf(s.lcd.file); if (f) A.showFile(f.id); else A.lcd({ src: 'text', text: s.title + (s.by ? '\n' + s.by : ''), black: false });
    A.log(`Song ${i + 1}: ${s.title}`); A.toast(`Song ${i + 1}: ${s.title}`);
  }
  function stop() { const t = team(); if (t.now) A.set('songs/' + t.now, { done: true }); A.set(path(), { now: '', nowAt: 0 }); if (day === A.today()) { A.lcd({ black: true }); A.set('state/audio', { ch: Object.fromEntries(A.V().mics.map(m => [m.id, { mute: true }])) }); } A.log('Songs stopped'); }
  function playing() {
    const list = songs(A.today()), t = A.get('team/' + A.today()), i = list.findIndex(s => s.id === t.now); if (i < 0) return null;
    const s = list[i], len = secs(s.len), at = (Date.now() - t.nowAt) / 1000; return { s, i, n: list.length, at, len, left: Math.max(0, len - at), next: list[i + 1] };
  }
  const readiness = () => { const all = steps().filter(s => !s.empty), ok = all.reduce((a, s) => a + s.ok.filter(Boolean).length, 0); return { ok, of: all.length * 4 }; };

  /* ---------- the page ---------- */
  const opt = (list, v) => list.map(([k, n]) => `<option value="${A.esc(k)}"${k === v ? ' selected' : ''}>${A.esc(n)}</option>`).join('');
  const orbit = icon => `<span class="o"><svg class="a" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" stroke-dasharray="58 14 8 14 100 14 8 73"/></svg><svg class="b" viewBox="0 0 100 100"><circle cx="50" cy="50" r="37" stroke-dasharray="90 26 60 57"/></svg>${A.i3(icon)}<svg class="ic"><use href="#i-${icon}"/></svg></span>`;
  function card(p, i, st, files) {
    const { ico, esc } = A, s = st.song, b = s ? `songs/${s.id}:` : '', note = s ? `${b}${p.id}.note` : `${path()}:${p.id}.${st.id}`, ok = s ? `${b}${p.id}.ok` : `${path()}:${p.id}.${st.id}Ok`, list = s ? songs() : [], at = s ? st.n - 1 : 0; let set = '';
    if (s && p.id === 'song') set = `<div class="mini sset"><input class="ttl" data-b="${b}title" maxlength="80" aria-label="Song name"><input data-b="${b}by" maxlength="60" placeholder="Singer" aria-label="Singer"><input class="ln" data-b="${b}len" maxlength="5" aria-label="Length"><select data-mood="${s.id}" aria-label="Mood">${opt(Calc.MOODS.map(m => [m.id, m.name]), s.mood)}</select><span class="seg tempo" role="group" aria-label="Slow or fast">${Calc.TEMPOS.map(q => `<button type="button" data-tempo="${s.id}:${q.id}" aria-pressed="false">${q.name}</button>`).join('')}</span><span class="mv">${at ? `<button class="btn sq" type="button" data-mv="${s.id}:-1" aria-label="Play earlier" title="Play earlier">${ico('prev')}</button>` : ''}${at < list.length - 1 ? `<button class="btn sq" type="button" data-mv="${s.id}:1" aria-label="Play later" title="Play later">${ico('next')}</button>` : ''}<button class="btn sq" type="button" data-sdel="${s.id}" aria-label="Remove this song" title="Remove this song">${ico('trash')}</button></span></div>`;
    if (s && p.id === 'lcd') set = `<div class="mini"><select data-b="${b}lcd.file" aria-label="Show on LCD">${opt([['', 'Song name'], ...files.map(f => [f.id, f.name])], s.lcd.file)}</select><p class="adv" data-pace="lcd"></p></div>`;
    if (s && p.id === 'light') set = `<div class="mini lset"><span class="sws" role="group" aria-label="Colour">${Object.entries(Calc.COLORS).map(([n, c]) => `<button class="dot" type="button" data-lc="${b}light.color|${n}" aria-label="${n}" title="${n}" style="--c:rgb(${c})"><i></i></button>`).join('')}</span><select data-b="${b}light.move" aria-label="Movement">${opt(Object.entries(Calc.MOVES))}</select><label><input type="number" data-b="${b}light.dim" min="0" max="100" aria-label="Brightness">%</label><p class="adv" data-pace="say"></p></div>`;
    if (s && p.id === 'sound') set = `<div class="mini two2"><label><input type="number" data-b="${b}sound.mics" min="0" max="12" aria-label="Open mics"><span>mics</span></label><label><input type="number" data-b="${b}sound.db" min="60" max="100" aria-label="Loudness at the last row">dB</label><p class="adv" data-adv="${s.id}"></p></div>`;
    return `<div class="p card ${p.id}${me === p.id ? ' mine' : ''}" style="--i:${i + 2}"><div class="ph">${orbit(p.icon)}<div><b>${p.name}</b><input data-b="${path()}:${p.id}.who" maxlength="40" placeholder="Who?" aria-label="Who does ${p.name}"></div><button class="rdy" type="button" data-rdy="${ok}" aria-pressed="false">${ico('check')}<span>Ready</span></button></div>${set}<textarea class="job" data-b="${note}" rows="${s ? 2 : 4}" maxlength="300" aria-label="${p.name} job"></textarea><p class="brief" data-brief="${p.id}"></p><div class="rule"><span>All night</span><textarea data-b="${path()}:${p.id}.note" maxlength="300" rows="2" aria-label="${p.name}, all night"></textarea></div></div>`;
  }
  function draw() {
    const { esc, ico, build } = A, all = steps(), t = team(), list = songs(), files = A.files().filter(A.canShow), can = Store.canWrite;
    if (t.now !== was) { if (t.now && list.some(s => s.id === t.now)) sel = t.now; was = t.now; }            /* somebody started a song: go there */
    const st = picked(all), i = all.indexOf(st), z = Lang.now, order = me ? [...POSTS].sort((a, b) => (b.id === me) - (a.id === me)) : POSTS;
    build('steps', JSON.stringify([all.map(s => [s.id, s.name, s.rgb, s.ok, s.done, s.now]), st.id, z]), () => all.map((s, k) => `<button class="step${s.empty ? ' vac' : ''}${s.need ? ' need' : ''}${s.now ? ' now' : ''}${s.done ? ' done' : ''}" type="button" role="tab" aria-selected="${s === st}" data-step="${s.id}" style="--m:rgb(${s.rgb});--k:${k}"><span class="hx"><i></i>${s.icon ? A.i3(s.icon) + ico(s.icon) : `<b>${s.empty ? '+' : s.n}</b>`}</span><span class="sn"${s.song ? ' translate="no"' : ''}>${s.empty ? (s.need ? T('Add song {}', s.n) : T('One more')) : esc(s.song ? s.name : T(s.name))}</span><span class="oks" aria-hidden="true">${s.empty ? '' : POSTS.map((p, j) => `<i class="${p.id}${s.ok[j] ? ' on' : ''}"></i>`).join('')}</span></button>`).join(''));
    A.$('#steps').style.setProperty('--n', all.length); Dna.set(all.map(s => ({ rgb: s.rgb, on: s === st })));
    build('iam', me + z, () => [['', 'Everyone'], ...POSTS.map(p => [p.id, p.name])].map(([k, n]) => `<button type="button" class="${k}" data-iam="${k}" aria-pressed="${k === me}">${n}</button>`).join(''));
    const form = A.$('#songForm'), adding = !!st.empty; form.hidden = !adding; A.$('#cards').hidden = adding; A.$('#v-home').className = 'view home' + (me ? ' as-' + me : '') + (A.$('#v-home').classList.contains('on') ? ' on' : '');
    if (!adding) build('cards', JSON.stringify([st.id, me, st.n, list.length, files.map(f => [f.id, f.name]), z]), () => order.map((p, k) => card(p, k, st, files)).join(''));
    const fit = Calc.tempo(tempo).moods; if (!fit.includes(mood)) mood = fit[0];
    build('tempos', tempo + z, () => '<legend>Is it slow or fast?</legend>' + Calc.TEMPOS.map(q => `<button class="mood tp ${q.id}" type="button" data-newtempo="${q.id}" aria-pressed="${q.id === tempo}"><span class="beat" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><b>${q.name}</b></button>`).join(''));
    build('moods', mood + tempo + z, () => '<legend>How does it feel? The picture shows the look.</legend>' + Calc.MOODS.filter(m => fit.includes(m.id)).map(m => `<button class="mood" type="button" data-newmood="${m.id}" aria-pressed="${m.id === mood}" style="--m:rgb(${Calc.COLORS[m.color]})"><i></i><b>${m.name}</b><span>${T(m.color)}, ${T(Calc.MOVES[Calc.moveFor(m.move, tempo)].toLowerCase())}</span></button>`).join(''));
    const left = MIN - list.length, total = list.reduce((a, s) => a + secs(s.len), 0), so = A.$('#songState');
    so.textContent = list2([T('{} of 4 to 6 songs', list.length), left > 0 ? T('add {} more', left) : '', total ? T('{} min', Math.round(total / 60)) : '']); so.classList.toggle('need', left > 0);
    const s = st.song; A.$('#hubMain').textContent = s ? s.title : st.empty ? T(Calc.mood(mood).name) : T(st.name); A.$('#hubMain').translate = !s;
    A.$('#hubTop').textContent = s ? T('Song {} of {}', st.n, list.length) : st.empty ? T('Song {}, how it could look', st.n) : T(st.id === 'setup' ? 'Before the show' : 'After the show');
    A.$('#hubLine').textContent = s ? list2([s.by, s.len, T(tempoOf(s).song), T(Calc.mood(s.mood).name)]) : st.empty ? T(Calc.mood(mood).light) : T('{} of 4 ready', st.ok.filter(Boolean).length);
    eye(st, z);
    const cur = list.findIndex(k => k.id === t.now), nx = cur >= 0 ? list[cur + 1] : null, others = all.filter(k => !k.empty || k.id === 'new'), at = others.indexOf(st), back = others[at - 1], fwd = others[at + 1];
    build('hubKeys', JSON.stringify([st.id, back && back.id, fwd && fwd.id, t.now, nx && nx.id, list.length, z]), () => `<button class="btn sq" type="button" data-step="${back ? back.id : ''}"${back ? '' : ' disabled'} aria-label="Step before">${ico('prev')}</button>`
      + (s && s.id === t.now ? (nx ? `<button class="btn main" type="button" data-go="${nx.id}">${T('Next: song {}', cur + 2)}</button>` : '') + '<button class="btn" type="button" data-do="stopSongs">Stop</button>' : s ? `<button class="btn main" type="button" data-go="${s.id}">${ico('play')}Start this song</button>` : st.id === 'setup' && !list.length ? '<button class="btn main" type="button" data-step="new">Add the first song</button>' : '')
      + `<button class="btn sq" type="button" data-step="${fwd ? fwd.id : ''}"${fwd ? '' : ' disabled'} aria-label="Step after">${ico('next')}</button>`);
    A.$$('[data-rdy]').forEach(b => b.setAttribute('aria-pressed', !!A.peek(b.dataset.rdy)));
    A.$$('[data-lc]').forEach(b => { const [k, n] = b.dataset.lc.split('|'); b.setAttribute('aria-pressed', A.peek(k) === n); });
    A.$$('[data-tempo]').forEach(b => { const [id, k] = b.dataset.tempo.split(':'), x = list.find(q => q.id === id); b.setAttribute('aria-pressed', !!x && tempoOf(x).id === k); });
    A.$$('#cards [data-mood]').forEach(m => { const x = list.find(k => k.id === m.dataset.mood); if (x && m !== document.activeElement) m.value = x.mood; });
    A.$$('[data-adv]').forEach(el => { const x = list.find(k => k.id === el.dataset.adv); if (!x) return; const L = level(x), tx = [T('Set the master to {} dB', L.fader), L.capped ? T('Safe limit: {} dB at the last row', Math.round(L.back)) : L.short > 0.5 ? T('Speakers at their limit') : ''].filter(Boolean).join(dot() + gap()); if (el.textContent !== tx) el.textContent = tx; });
    A.$$('[data-pace]').forEach(el => { const q = s && tempoOf(s), tx = !q ? '' : el.dataset.pace === 'lcd' ? T(q.lcd) : T('Move: {}', T(q.say)); if (el.textContent !== tx) el.textContent = tx; });
    A.$$('[data-brief]').forEach(el => { const k = el.dataset.brief, tx = s ? job(s, k) : T(t[k][st.id] || ''); if (el.textContent !== tx) el.textContent = tx; });
    whole(list, t, st, z); after(list, z);
    A.$('#goal').dataset.b = path() + ':goal'; A.$('#teamWa').href = 'https://wa.me/?text=' + encodeURIComponent(text().slice(0, 3500)); A.$('#teamAi').disabled = !can;
    const d = new Date(day + 'T12:00'); A.$('#dayName').textContent = (day === A.today() ? T('Tonight') + (z === 'zh' ? '，' : ', ') : '') + d.toLocaleDateString(z === 'zh' ? 'zh-CN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  /* the whole note in one table: steps down, people across */
  function whole(list, t, st, z) {
    const { esc, ico } = A, row = (id, head, cells, cls) => `<tr class="${cls || ''}${id === st.id ? ' sel' : ''}"><th scope="row">${id ? `<button type="button" data-step="${id}">${head}</button>` : head}</th>${cells.map((c, i) => `<td class="${POSTS[i].id}" data-l="${esc(T(POSTS[i].name))}">${esc(c)}</td>`).join('')}</tr>`;
    const rows = [row('', T('All night'), POSTS.map(p => T(t[p.id].note)), 'all'), row('setup', T('Set up'), POSTS.map(p => T(t[p.id].setup)))].concat(list.map((s, i) => row(s.id, `<i style="--m:rgb(${rgbOf(s)})">${i + 1}</i><span translate="no">${esc(s.title)}</span>`, POSTS.map(p => job(s, p.id)), s.done ? 'done' : s.id === t.now ? 'now' : '')), row('pack', T('Pack up'), POSTS.map(p => T(t[p.id].pack))));
    const html = `<table class="run"><thead><tr><th>${T('Step')}</th>${POSTS.map(p => `<th class="${p.id}">${A.i3(p.icon)}${ico(p.icon)}<span>${T(p.name)}${t[p.id].who ? `<small translate="no">${esc(t[p.id].who)}</small>` : ''}</span></th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`; A.build('run', html, () => html);
  }
  /* on the report page: what really happened, filled in later */
  function after(list, z) {
    const { esc } = A; A.build('after', JSON.stringify([list.map(s => [s.id, s.title, (s.after || {}).how]), z]), () => list.map((s, i) => `<div class="af"><b translate="no">${i + 1}. ${esc(s.title)}</b><span class="seg" role="group" aria-label="How did it go?">${HOW.map(([k, n]) => `<button type="button" class="${k}" data-how="${s.id}:${k}" aria-pressed="${(s.after || {}).how === k}">${n}</button>`).join('')}</span><input data-b="songs/${s.id}:after.note" maxlength="200" placeholder="What happened?" aria-label="What happened in ${esc(s.title)}"></div>`).join(''));
  }

  /* ---------- words for WhatsApp, the report and the AI ---------- */
  function text() {
    const t = team(), who = p => t[p.id].who ? ` (${t[p.id].who})` : '', part = (k, n) => `\n*${T(n)}*\n` + POSTS.map(p => colon(T(p.name), T(t[p.id][k]))).join('\n') + '\n';
    return `*${T('TONIGHT: WHO DOES WHAT')}*\n${A.longDay(day)}\n${t.goal ? `${colon(T('Main idea'), t.goal)}\n` : ''}\n` + POSTS.map(p => colon(`*${T(p.name)}${who(p)}*`, T(t[p.id].note))).join('\n') + '\n' + part('setup', 'Set up') + songs().map((s, i) => `\n*${i + 1}. ${s.title}*${s.by ? ` - ${s.by}` : ''} (${s.len}, ${T(tempoOf(s).song)}, ${T(Calc.mood(s.mood).name)})\n` + POSTS.map(p => colon(T(p.name), job(s, p.id))).join('\n')).join('\n') + '\n' + part('pack', 'Pack up');
  }
  const clockOf = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function rows(d) {
    const keep = day; day = d; const t = team(), list = songs(), out = list.length || t.goal || POSTS.some(p => t[p.id].who) ? [[T('Main idea'), t.goal], ...POSTS.map(p => [T(p.name) + (t[p.id].who ? `, ${t[p.id].who}` : ''), T(t[p.id].note)]), ...list.map((s, i) => { const a = s.after || {}, how = HOW.find(h => h[0] === a.how); return [T('Song {}', i + 1), [`${s.done ? '✓ ' : ''}${s.title}${s.by ? ', ' + s.by : ''} (${s.len})${dot()}`, s.at ? T('Started at {}.', clockOf(s.at)) : '', how ? T(how[1]) + dot() : '', a.note || '', ...POSTS.slice(1).map(p => colon(T(p.name), job(s, p.id)))].filter(Boolean).join(gap())]; })] : []; day = keep; return out;
  }
  const facts = () => { const t = team(); return { main_idea: t.goal, people: Object.fromEntries(POSTS.map(p => [p.id, { who: t[p.id].who, all_night: t[p.id].note, set_up: t[p.id].setup, pack_up: t[p.id].pack }])), songs: songs().map((s, i) => Object.assign({ song: i + 1, title: s.title, singer: s.by, length: s.len, speed: tempoOf(s).id, mood: s.mood, ready: POSTS.filter(p => s[p.id] && s[p.id].ok).map(p => p.id) }, Object.fromEntries(POSTS.map(p => [p.id, job(s, p.id)])))), rule: 'at least 4 songs, at most 6' }; };

  /* suggestions from the AI, checked before they become a button */
  function act(a) {
    const list = songs();
    if (a.do === 'songs') { const l = (Array.isArray(a.list) ? a.list : []).filter(s => s && s.title).slice(0, MAX - list.length); return l.length ? { label: T(l.length > 1 ? 'Add {} songs' : 'Add {} song', l.length), run: () => l.forEach((s, i) => setTimeout(() => add(s), i * 30)) } : null; }
    const notes = (Array.isArray(a.notes) ? a.notes : []).filter(n => n && list[Number(n.song) - 1]); if (!notes.length) return null;
    return { label: T(notes.length > 1 ? 'Write the jobs for {} songs' : 'Write the jobs for {} song', notes.length), run: () => notes.forEach(n => { const d = { song: {}, lcd: {}, light: {}, sound: {} }; POSTS.forEach(p => { const v = n[p.id === 'song' ? 'play' : p.id]; if (typeof v === 'string' && v.trim()) d[p.id] = { note: v.trim().slice(0, 300), ok: false }; }); if (Calc.COLORS[n.color]) d.light.color = n.color; if (Calc.MOVES[n.move]) d.light.move = n.move; const dim = Number(n.dim); if (n.dim !== undefined && isFinite(dim)) d.light.dim = Math.round(Calc.clamp(dim, 0, 100)); A.set('songs/' + list[Number(n.song) - 1].id, d); }) };
  }

  function init(app) {
    A = app; me = A.mem.get('post') || ''; if (!POSTS.some(p => p.id === me)) me = ''; open(A.today());
    A.$('#songForm').addEventListener('submit', e => { e.preventDefault(); if (!Store.canWrite) return A.refuse(); const id = add({ title: A.$('#sTitle').value.trim(), by: A.$('#sBy').value.trim(), len: A.$('#sLen').value, mood, tempo }); if (!id) return; A.$('#sTitle').value = ''; A.$('#sBy').value = ''; sel = songs().length < MIN ? 'new' : id; A.soon(); if (sel === 'new') A.$('#sTitle').focus({ preventScroll: true }); A.toast(songs().length < MIN ? T('Song added. {} more to go.', MIN - songs().length) : T('Song added.')); });
    A.$('#teamCopy').addEventListener('click', () => A.copy(text()));
    A.$('#teamAi').addEventListener('click', () => { if (!songs().length) { pick('new'); A.toast('Add the songs first.'); A.$('#steps').scrollIntoView({ block: 'start' }); return; } A.askAi(T('Write tonight\'s jobs for my songs. For each song, give one short job for the song person, LCD, lights and sound, and choose the light colour, movement and brightness that fit the song.')); });
    A.$('#teamAi2').addEventListener('click', () => A.askAi(T('Help me choose 4 to 6 songs for tonight. Ask me what kind of event it is, then give a list with singer, length and mood.')));
    let x0 = null, y0 = 0; const hub = A.$('.hub'); hub.addEventListener('touchstart', e => { if (e.target.closest('.eye') && Hall.ok) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true }); hub.addEventListener('touchend', e => { if (x0 === null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) nudge(dx < 0 ? 1 : -1); }, { passive: true });
  }
  function press(d) {                            /* true when the press was for this page */
    if (d.iam !== undefined) { me = d.iam; A.mem.set('post', me); if (view) { view = ''; } A.soon(); }
    else if (d.view !== undefined) { view = d.view; A.soon(); }
    else if (d.level !== undefined) { level3(Number(d.level)); }
    else if (d.step !== undefined) { if (d.step) { pick(d.step); const run = A.$('#run'); if (run.contains(document.activeElement) || run.matches(':hover')) A.$('#steps').scrollIntoView({ behavior: FX.motion ? 'smooth' : 'auto', block: 'start' }); if (/^new/.test(d.step)) setTimeout(() => A.$('#sTitle').focus({ preventScroll: true }), 60); } }
    else if (d.newmood) { mood = d.newmood; A.soon(); } else if (d.newtempo) { tempo = d.newtempo; mood = Calc.tempo(tempo).moods[0]; A.soon(); }
    else if (d.tempo) { const [id, k] = d.tempo.split(':'); setTempo(id, k); }
    else if (d.lc) { const [k, n] = d.lc.split('|'); A.poke(k, n); }
    else if (d.how) { const [id, k] = d.how.split(':'), s = Store.get('songs/' + id) || {}; A.set('songs/' + id, { after: { how: (s.after || {}).how === k ? '' : k } }); }
    else if (d.go) go(d.go); else if (d.mv) { const [id, by] = d.mv.split(':'); move(id, Number(by)); }
    else if (d.rdy) { const on = !A.peek(d.rdy), s = Store.get(d.rdy.split(':')[0]) || {}, p = POSTS.find(q => d.rdy.includes(':' + q.id)); A.poke(d.rdy, on); if (on) A.log(`${p.name} ready: ${s.title || (d.rdy.includes('.setup') ? 'Set up' : 'Pack up')}`); }
    else if (d.sdel) { const s = Store.get('songs/' + d.sdel), l = songs(), i = l.findIndex(k => k.id === d.sdel); if (team().now === d.sdel) A.set(path(), { now: '', nowAt: 0 }); Store.drop('songs/' + d.sdel); sel = l[i + 1] ? l[i + 1].id : l[i - 1] ? l[i - 1].id : 'new'; if (s) A.log(`Song removed: ${s.title}`); }
    else return false; return true;
  }
  function level3(n) { if (!root.Hall || !Hall.ok) return; Hall.setLevel(n); speeds = []; Hall.touch(); A.soon(); }
  function split() { Hall.split = Hall.split ? 0 : 0.5; if (Hall.split && Hall.level < 9) Hall.setLevel(9); Hall.touch(); A.soon(); }
  root.Team = { MIN, MAX, POSTS, level3, split, speed, get view() { return view || me || 'desk'; }, addSong: add, dayNow: () => day, init, open, draw, press, remood, stop, go, playing, readiness, text, rows, facts, act, look, songs, steps, nudge, mmss, get me() { return me; }, get step() { return sel; }, song: id => songs().find(s => s.id === id) };
})(window);
