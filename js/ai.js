/* ai.js: the AI helper. It sends your question together with the settings now, and turns "DO:" lines into buttons.
     inside Claude      asks Claude, on the account of whoever is looking at the page
     from the PC        asks a free model on this PC (Ollama), or Claude with your own API key
     anywhere else      gives the built-in answers below */
(function (root) {
  'use strict';
  const A = { kind: 'none', model: '', turns: [], stop: null };
  const RULES = `You are the helper inside a shared note for a PA team. DATA.team.event says if it is a church service or a show. In a church service the songs are worship songs, the LCD shows the song words and Bible verses, the lights change slowly and never flash, and there is a sermon. Four people work together: one plays or leads the songs (4 to 6), and one each runs the LCD screen, the lights (room lights and moving heads) and the sound (speakers and microphones). The page is a note of who does what. It does not switch real equipment; people do that by hand.
The person may be new to this and may write in simple English, Malay, Chinese or a mix. Answer in the language they used, in short plain sentences, at most 120 words. Put steps in a short numbered list. No markdown symbols.
Use only the numbers in DATA. Say when something must be checked by ear or with a sound meter.
Safety: average sound for the audience stays at or under 100 dB. Never tell them to open mains equipment, cut an earth pin or wire mains lights. Never point a moving head at eyes.
When a change on this page would help, end with one to three lines. Each starts with DO: and holds one JSON object from this list. The page shows them as buttons, and nothing changes until the person presses one.
DO: {"do":"mode","id":"doors|talk|meet|show|pack|off"}
DO: {"do":"master","db":-20}
DO: {"do":"fader","ch":"m1","db":-6}
DO: {"do":"mute","ch":"m1","on":true}
DO: {"do":"eq","hz":2000,"db":-6}   (31, 63, 125, 250, 500, 1000, 2000, 4000, 8000 or 16000 Hz, -12 to 6 dB)
DO: {"do":"zone","id":"a","on":false}
DO: {"do":"head","id":"h1","on":true,"dim":60,"color":"Blue","move":"circle"}
DO: {"do":"lcd","show":"text","text":"Welcome"}   (or "show":"black", "clock", "ready")
DO: {"do":"plan","items":[{"time":"20:00","what":"Opening speech","mode":"talk"}]}
DO: {"do":"songs","list":[{"title":"Song name","by":"Singer","len":"4:00","tempo":"slow|mid|fast","mood":"calm|warm|happy|power|finale"}]}   (today's list holds 4 to 6 songs)
DO: {"do":"team","notes":[{"song":1,"play":"...","lcd":"...","light":"...","sound":"...","color":"Blue","move":"sweep","dim":60}]}   (one entry for every song in one line of JSON, each note under 15 words)
Colours: White, Red, Amber, Yellow, Green, Cyan, Blue, Purple, Pink. Movements: still, sweep, circle, eight, nod.
"play" is the job of the person who plays the songs. When they ask for jobs or a strategy, make the four jobs fit the song, its speed and each other.
Never write about DO lines in your answer.`;

  async function init() {
    if (Store.mode === 'claude') { try { A.sample = await root.claude.use('sample'); } catch (e) { A.sample = null; } A.kind = A.sample ? 'claude' : 'none'; }
    else if (Store.mode === 'pc' && Store.role === 'control') { try { const r = await Store.call('GET', 'api/ai'); A.kind = r.kind; A.model = r.model; } catch (e) { A.kind = 'none'; } }
    return A.kind;
  }

  /* splits "answer + DO lines"; a DO line still being written stays hidden */
  function read(text) {
    const dos = [], say = [];
    for (const l of String(text).split('\n')) {
      const m = l.match(/^\s*(?:[-*]\s*)?DO:?\s*(\{.*)?$/);
      if (!m) { say.push(l); continue; }
      if (m[1]) { try { dos.push(JSON.parse(m[1].slice(0, m[1].lastIndexOf('}') + 1))); } catch (e) { /* not finished yet */ } }
    }
    return { say: say.join('\n').replace(/\*\*/g, '').trim(), dos };
  }

  const WHY = {
    not_granted: 'You did not allow this page to use Claude, so here is the built-in help.', sampling_disabled: 'Claude is not available for this account, so here is the built-in help.',
    rate_limited: 'The AI is busy or your limit is reached. Try again later.', session_expired: 'Please sign in to Claude again.', refused: 'The AI could not answer that. Ask in another way.', upstream_error: 'The AI did not answer. Try again.'
  };

  async function ask(question, data, onText) {
    const turns = [{ role: 'user', content: RULES + '\n\nDATA (settings now):\n' + data }, ...A.turns.slice(-8), { role: 'user', content: question }];
    let text;
    if (A.kind === 'none') { const b = builtin(question); return { say: b.say, dos: b.dos || [], note: '' }; }
    A.stop = new AbortController();
    try {
      if (A.kind === 'claude' && A.sample) text = (await A.sample(turns, { cache: false, signal: A.stop.signal, onText: u => onText(read(u.text).say) })).text;
      else {
        const joined = turns.reduce((o, t) => { const l = o[o.length - 1]; if (l && l.role === t.role) l.content += '\n\n' + t.content; else o.push({ role: t.role, content: t.content }); return o; }, []);
        text = (await Store.call('POST', 'api/ai', { turns: joined })).text;
      }
    } catch (e) {
      const code = e && e.code; if (code === 'cancelled') return { say: e.text ? read(e.text).say : 'Stopped.', dos: [], note: '' };
      if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled') A.kind = 'none';
      const b = A.kind === 'none' ? builtin(question) : { say: e && e.text ? read(e.text).say : '', dos: [] };
      return { say: b.say, dos: b.dos || [], note: WHY[code] || (Store.mode === 'pc' ? 'The AI on the PC did not answer. ' + ((e && e.message) || '') : WHY.upstream_error) };
    } finally { A.stop = null; }
    A.turns.push({ role: 'user', content: question }, { role: 'assistant', content: text });
    return Object.assign(read(text), { note: '' });
  }

  /* ---------- answers that need no AI ---------- */
  function builtin(q) {
    const s = q.toLowerCase(), V = root.FX.V, L = root.App.loud(), has = (...w) => w.some(k => s.includes(k));
    const found = (Spectrum.view.problems[0] ? Spectrum.view.problems : ((Store.get('state/check') || {}).problems || []))[0];
    if (has('wrong', 'spectrum', 'check the sound', 'salah') && found) return { say: `${found.title}.\n${found.fix.map((f, i) => `${i + 1}. ${f}`).join('\n')}`, dos: (found.eq || []).map(e => ({ do: 'eq', hz: e.hz, db: e.db })) };
    if (has('howl', 'feedback', 'squeal', 'scream', 'bising', 'jerit', '啸叫', '尖叫')) return { say: 'The mic hears its own speaker.\n1. Turn that mic down 3 dB now.\n2. Hold the mic close to the mouth, and stand behind the speakers.\n3. Mute every mic nobody is using.\n4. Open Spectrum and press Listen now. It shows the exact frequency to cut.', dos: V.mics.filter(m => m.open).slice(0, 1).map(m => ({ do: 'fader', ch: m.id, db: m.db - 3 })) };
    if (has('hum', 'buzz', 'dengung', '嗡')) return { say: 'A steady 50 Hz hum comes from the power or a bad cable.\n1. Unplug the inputs one at a time to find it.\n2. Use balanced XLR cables, away from power cables.\n3. Plug the mixer, PC and amplifier into the same power point.\n4. Use a DI box for a laptop.\nNever cut the earth pin.', dos: [{ do: 'eq', hz: 63, db: -6 }] };
    if (has('no sound', 'cannot hear', "can't hear", 'silent', 'tak ada bunyi', 'tiada bunyi', '没声音', '沒聲音')) return { say: 'Follow the sound from the mic to the speaker.\n1. Is the mic switched on, with a good battery?\n2. Is its channel open, and the master open?\n3. Does the mixer meter move? If not, try another cable.\n4. Is the amplifier on, and turned up?\n5. Condenser mics need 48 V phantom power.', dos: [{ do: 'mute', ch: 'master', on: false }] };
    if (has('loud', 'volume', 'soft', 'dengar', 'kuat', '音量', '大声')) return { say: `For ${L.mode.name.toLowerCase()} the last row needs about ${Math.round(L.want)} dB. Set the master to ${L.fader} dB. The first row then gets about ${Math.round(L.front)} dB.\nWalk to the last row and check with a sound meter app.`, dos: [{ do: 'master', db: L.fader }] };
    if (has('light', 'lux', 'dark', 'bright', 'lampu', '灯', '燈')) return { say: `The room has about ${Math.round(V.lux)} lux now. A meeting or class wants 300 to 500 lux. For slides, about 100 lux with the front row off is easier to read.`, dos: [{ do: 'mode', id: 'talk' }, { do: 'mode', id: 'meet' }] };
    if (has('slide', 'powerpoint', 'ppt', 'lcd', 'screen', 'projector', 'file')) return { say: '1. On the PC joined to the LCD, open LCD and press Open LCD screen here.\n2. On your phone, open LCD and choose the file.\n3. Press Show. Then use Next and Back on your phone.' + (Store.mode === 'pc' ? '' : '\nPowerPoint: use File, Save As, PDF first.'), dos: [] };
    if (has('strategy', 'song', 'lagu', 'strategi', '歌')) return { say: '1. The song person adds 4 to 6 songs on the Today page: name, slow or fast, and how it feels.\n2. LCD, lights and sound each press I am, and see their job for every song.\n3. Each person changes their note and presses Ready.\n4. When it begins, press Start this song. Every phone goes to that song.', dos: [] };
    if (has('plan', 'schedule', 'jadual', '计划', '計劃')) return { say: 'Open Times. Type when the event starts and ends, then press Fill the plan. It adds the usual steps in a safe order. You can change each one.', dos: [] };
    return { say: 'I can help with howling mics, hum, no sound, how loud to set it, room lights, slides on the LCD and the team note. Which one do you need?', dos: [] };
  }

  root.Ai = Object.assign(A, { init, ask, read, builtin });
})(window);
