/* spectrum.js: listens, splits the sound into 31 bands, finds what is wrong and says what to change.
   Judge = the maths (can be tested alone). Spectrum = microphone, recording, example and test sounds. */
(function (root) {
  'use strict';
  const BANDS = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
  const EQ = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const log2 = Math.log2, log10 = Math.log10;
  const nearestEq = hz => EQ.reduce((a, b) => Math.abs(log2(b / hz)) < Math.abs(log2(a / hz)) ? b : a);
  const nice = hz => hz >= 1000 ? Number((hz / 1000).toPrecision(2)) + ' kHz' : Math.round(hz) + ' Hz';

  /* Normal speech, 1/3-octave levels, 100 Hz to 16 kHz: Moore and others 2008, table 2. Below 100 Hz it is run down by hand. */
  const TALK = [8, 12, 17, 22, 27, 32, 36, 39.8, 43.9, 49.3, 53.5, 54.6, 55.5, 56.2, 57, 56.1, 52.5, 48.8, 48.6, 48.9, 47.2, 46.3, 45.1, 41.9, 41.5, 40.8, 40, 37.4, 33, 29.2, 25];
  /* Typical recorded music: strong bass, then a gentle slope down. A working curve, not a standard. */
  const MUSIC = BANDS.map(f => f < 50 ? 4 - 9 * log2(50 / f) : f <= 200 ? 4 : f <= 4000 ? 4 - 2.2 * log2(f / 200) : 4 - 2.2 * log2(20) - 5 * log2(f / 4000));
  const FLAT = BANDS.map(() => 0);
  const target = kind => kind === 'music' ? MUSIC : kind === 'pink' ? FLAT : TALK;

  const REGIONS = { bass: [80, 200], mud: [250, 500], mid: [315, 3150], bite: [2000, 5000], air: [8000, 12500] };
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const inRegion = r => BANDS.map((f, i) => f >= r[0] && f <= r[1] ? i : -1).filter(i => i >= 0);

  /* FFT bins in dB -> 31 bands in dB */
  function toBands(power, hz) {
    return BANDS.map(f => {
      const lo = f * Math.pow(2, -1 / 6) / hz, hi = Math.min(power.length - 1, f * Math.pow(2, 1 / 6) / hz);
      let sum = 0;
      for (let k = Math.floor(lo + 0.5); k <= Math.floor(hi + 0.5); k++) {
        const share = Math.min(hi, k + 0.5) - Math.max(lo, k - 0.5);
        if (share > 0 && k < power.length) sum += power[k] * share;
      }
      return 10 * log10(sum + 1e-14);
    });
  }

  function Judge(kind) {
    this.kind = kind || 'speech';
    this.time = 0; this.avg = null; this.howl = { hz: 0, held: 0 }; this.clip = 0; this.quiet = 0; this.level = -60;
  }
  /* f = { bins: dB per FFT bin, hz: width of one bin, rms, peak, clipped } ; dt = seconds since the last one */
  Judge.prototype.feed = function (f, dt) {
    const n = f.bins.length, p = new Float64Array(n);
    for (let i = 0; i < n; i++) p[i] = Math.pow(10, Math.max(-140, f.bins[i]) / 10);
    this.time += dt;
    const a = this.avg ? Math.max(1 - Math.exp(-dt / 3), dt / this.time) : 1;
    if (!this.avg || this.avg.length !== n) this.avg = Float64Array.from(p);
    else for (let i = 0; i < n; i++) this.avg[i] += (p[i] - this.avg[i]) * a;
    this.level += (f.rms - this.level) * Math.min(1, this.time < 1 ? 0.6 : dt * 2);
    this.clip = Math.max(0, this.clip + (f.clipped ? dt * 3 : -dt * 0.7)); if (this.clip > 3) this.clip = 3;
    this.quiet = f.rms < -58 ? this.quiet + dt : 0;

    const at = (arr, hz) => 10 * log10(arr[Math.max(0, Math.min(n - 1, Math.round(hz / f.hz)))] + 1e-14);
    const around = (arr, hz, from, to) => {          /* average dB on both sides of a line, from..to Hz away */
      const v = [];
      for (const s of [-1, 1]) for (let d = from; d <= to; d += f.hz) { const h = hz + s * d; if (h > 10 && h / f.hz < n) v.push(at(arr, h)); }
      return mean(v);
    };

    /* a howl is one thin line that stays on one note */
    let best = null;
    for (let i = Math.ceil(120 / f.hz); i < Math.min(n - 2, 10000 / f.hz); i++) {
      if (p[i] < p[i - 1] || p[i] < p[i + 1]) continue;
      if (!best || p[i] > best.p) best = { i, p: p[i] };
    }
    let line = null;
    if (best) {
      const hz = best.i * f.hz, top = 10 * log10(best.p), gap = top - around(p, hz, Math.max(6 * f.hz, hz * 0.04), hz * 0.26);
      const second = hz * 2 < 16000 ? Math.max(at(p, hz * 2), at(p, hz * 2 + f.hz), at(p, hz * 2 - f.hz)) - top : -60;
      const mains = hz < 320 && [50, 60].some(b => Math.abs(hz / b - Math.round(hz / b)) * b < 3.2);
      if (gap > 22 && second < -16 && !mains && f.rms > -56) line = { hz, gap };
    }
    if (line && Math.abs(line.hz / (this.howl.hz || 1) - 1) < 0.02) { this.howl.held += dt; this.howl.hz = line.hz; this.howl.gap = line.gap; }
    else if (line && this.howl.held <= dt) this.howl = { hz: line.hz, held: dt, gap: line.gap };
    else this.howl.held = Math.max(0, this.howl.held - dt * 1.5);

    /* mains hum is a set of thin, steady lines at 50 (or 60), 100, 150 Hz. A voice moves; hum does not. */
    let hum = null;
    this.lines = this.lines || {};
    for (const hz of [50, 100, 150, 60, 120, 180]) {
      const lv = at(p, hz), l = this.lines[hz] || (this.lines[hz] = { m: lv, dev: 6 }), k = Math.min(1, dt / 1.2);
      l.dev += (Math.abs(lv - l.m) - l.dev) * k; l.m += (lv - l.m) * k;
    }
    if (this.time > 2) for (const b of [50, 60]) {
      const rise = [1, 2, 3].map(k => this.lines[b * k].dev > 3 ? 0 : at(this.avg, b * k) - around(this.avg, b * k, 10, 21));
      const lines = rise.filter(x => x > 9).length, big = Math.max(rise[0], rise[1]);
      if ((big > 14 && lines >= 2) || big > 24) if (!hum || big > hum.big) hum = { base: b, big, hz: rise[0] >= rise[1] - 6 ? b : b * 2 };
    }

    const bands = toBands(p, f.hz), slow = toBands(this.avg, f.hz), want = target(this.kind);
    const mid = inRegion(REGIONS.mid), shift = mean(mid.map(i => slow[i] - want[i]));
    const off = BANDS.map((_, i) => slow[i] - want[i] - shift);
    const over = {}; for (const k in REGIONS) over[k] = mean(inRegion(REGIONS[k]).map(i => off[i]));
    this.result = { bands, slow, off, over, shift, want: want.map(v => v + shift), level: this.level, seconds: this.time, problems: this.time > 1.2 ? this.problems(over, hum) : [] };
    return this.result;
  };

  Judge.prototype.problems = function (over, hum) {
    const out = [], cut = d => -Math.max(2, Math.min(6, Math.round(d / 2)));
    const add = (id, weight, lo, hi, title, why, fix, eq, circuit) => out.push({ id, weight, lo, hi, title, why, fix, eq: eq || [], circuit: circuit || null });

    if (this.howl.held > 0.8) {
      const hz = this.howl.hz, e = nearestEq(hz);
      add('howl', 100, hz * 0.94, hz * 1.06, `Howling at ${nice(hz)}`, 'The mic hears its own speaker, so the sound goes round and round.',
        ['Turn that mic down 3 dB now.', 'Hold the mic close to the mouth, and keep it behind the speakers.', `Cut ${nice(hz)} on the EQ by 6 dB. Use a narrow cut if your mixer has one.`, 'Mute every mic nobody is using.'],
        [{ hz: e, db: -6 }], { type: 'notch', hz: Math.round(hz) });
    }
    if (this.clip > 0.6) add('clip', 90, 20, 20000, 'Too strong: the sound is breaking up', 'The signal is bigger than the mixer or PC can take, so the tops are cut off.',
      ['Turn the input gain down 6 to 10 dB, until the red light stays off.', 'Then bring the loudness back with the fader.', 'From a laptop, lower the laptop volume to about 70%.'], [], { type: 'pad', db: 10 });
    if (this.quiet > 1.5) { add('quiet', 80, 20, 20000, 'Almost no sound', 'Nothing useful is reaching the microphone or input.',
      ['Check the mic switch, its battery and the channel mute.', 'Try another cable.', 'Condenser mics need 48 V phantom power from the mixer.', 'Still low? Raise the input gain.'], [], { type: 'gain', db: 20 }); return out; }
    if (hum) add('hum', 70, hum.hz * 0.9, hum.hz * 1.1, `Hum at ${hum.hz} Hz`, `Mains power (${hum.base} Hz) is leaking into the sound, often a ground loop or a bad cable.`,
      ['Unplug the inputs one at a time. When the hum stops, you found it.', 'Use balanced XLR cables, and keep them away from power cables.', 'Plug the mixer, PC and amplifier into the same power point.', 'For a laptop, use a DI box or an isolation transformer.', 'Never cut or tape over an earth pin.'],
      [{ hz: 63, db: -6 }], { type: 'notch', hz: hum.hz });
    if (this.time > 3) {
      if (over.bass > 7) add('boomy', 50, 80, 220, 'Boomy: too much bass', 'Low notes cover the words.',
        ['Press low-cut (80 to 100 Hz) on every speech mic.', `Cut 125 Hz by ${-cut(over.bass)} dB on the EQ.`, 'Move the speakers out of the corner and off the floor.'], [{ hz: 125, db: cut(over.bass) }], { type: 'high', hz: 120 });
      if (over.mud > 5.5) add('muddy', 45, 230, 540, 'Muddy: like talking in a box', 'There is too much between 250 and 500 Hz.',
        [`Cut 250 Hz by ${-cut(over.mud)} dB on the EQ.`, 'Ask the speaker to hold the mic about 5 cm away, not touching the lips.'], [{ hz: 250, db: cut(over.mud) }], { type: 'high', hz: 250 });
      if (over.bite > 6) add('harsh', 48, 1900, 5300, 'Harsh: it hurts the ear', 'There is too much between 2 and 5 kHz.',
        [`Cut 4 kHz by ${-cut(over.bite)} dB on the EQ.`, 'Turn the speakers a little so they do not point straight at the front row.'], [{ hz: 4000, db: cut(over.bite) }], { type: 'low', hz: 5000 });
      if (over.bite < -9) add('dull', 40, 1900, 5300, 'Dull: words are not clear', 'The clear part of speech, 2 to 5 kHz, is too weak.',
        ['Raise 4 kHz by 3 dB on the EQ.', 'Point the speaker horns at the ears of the audience, above the heads.', 'Speak into the front of the mic, not from the side.'], [{ hz: 4000, db: 3 }], null);
      if (over.air > 10) add('hiss', 35, 7500, 14000, 'Hiss', 'The mic gain is low and something after it is turned up too far.',
        ['Raise the input gain on the mixer, then lower the master.', 'Mute the channels you are not using.', 'Cut 8 kHz by 3 dB on the EQ.'], [{ hz: 8000, db: -3 }], { type: 'low', hz: 10000 });
    }
    return out.sort((x, y) => y.weight - x.weight);
  };

  /* ---------- a small FFT, used to build the example sounds ---------- */
  function fft(re, im, inverse) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (inverse ? 2 : -2) * Math.PI / len, half = len >> 1, cs = new Float64Array(half), sn = new Float64Array(half);
      for (let k = 0; k < half; k++) { cs[k] = Math.cos(ang * k); sn[k] = Math.sin(ang * k); }
      for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half, xr = re[b] * cs[k] - im[b] * sn[k], xi = re[b] * sn[k] + im[b] * cs[k];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
  const EXAMPLES = { clear: 'Clear voice', howl: 'Howling mic', hum: 'Hum', boomy: 'Boomy hall', harsh: 'Harsh', clip: 'Too strong' };

  /* Noise shaped like speech, with one fault added. It loops without a click. */
  function example(id, rate) {
    const n = 1 << 18, re = new Float64Array(n), im = new Float64Array(n);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lift = f => id === 'boomy' && f > 70 && f < 230 ? 17 : id === 'harsh' && f > 1900 && f < 5400 ? 15 : 0;
    for (let k = 1; k < n / 2; k++) {
      const f = k * rate / n; if (f < 30 || f > 18000) continue;
      const x = Math.max(0, Math.min(29.99, 3 * log2(f / 20))), i = Math.floor(x), lv = TALK[i] + (TALK[i + 1] - TALK[i]) * (x - i) + lift(f);
      const amp = Math.pow(10, (lv - 10 * log10(f * 0.2316)) / 20), ph = rnd() * 2 * Math.PI;
      re[k] = re[n - k] = amp * Math.cos(ph); im[k] = amp * Math.sin(ph); im[n - k] = -im[k];
    }
    fft(re, im, true);
    let e = 0; for (let i = 0; i < n; i++) e += re[i] * re[i];
    const g = 0.06 / Math.sqrt(e / n), out = new Float32Array(n), bin = f => Math.round(f * n / rate) * 2 * Math.PI / n, beats = Math.round(3.6 * n / rate);
    for (let i = 0; i < n; i++) {
      const syllable = 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * beats * i / n), 2) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 5 * i / n));
      let v = re[i] * g * syllable * 1.5;
      if (id === 'howl') v += 0.22 * Math.sin(bin(2500) * i);
      if (id === 'hum') v += 0.05 * Math.sin(bin(50) * i) + 0.035 * Math.sin(bin(100) * i) + 0.018 * Math.sin(bin(150) * i);
      if (id === 'clip') v *= 14;
      out[i] = Math.max(-1, Math.min(1, v));
    }
    return out;
  }

  /* ---------- sound in and out ---------- */
  let ctx, fast, slow, input, stream, gate, judge, timer, last = 0, tone = null, fbuf, sbuf, tbuf;
  const view = { on: false, source: '', kind: 'speech', bands: BANDS.map(() => -90), caps: BANDS.map(() => -90), wave: new Float32Array(256), result: null, problems: [], error: '' };
  let tell = () => {};

  function wake() {
    if (!ctx) {
      ctx = new (root.AudioContext || root.webkitAudioContext)();
      fast = ctx.createAnalyser(); fast.fftSize = 8192; fast.smoothingTimeConstant = 0.72;
      slow = ctx.createAnalyser(); slow.fftSize = 32768; slow.smoothingTimeConstant = 0;
      gate = ctx.createGain(); gate.gain.value = 0; gate.connect(ctx.destination);
      fbuf = new Float32Array(fast.frequencyBinCount); sbuf = new Float32Array(slow.frequencyBinCount); tbuf = new Float32Array(2048);
    }
    if (ctx.state !== 'running') ctx.resume();
  }
  function attach(node, source) {
    input = node; node.connect(fast); node.connect(slow);
    judge = new Judge(view.kind); last = performance.now();
    Object.assign(view, { on: true, source, error: '', problems: [], result: null, started: Date.now() });
    clearInterval(timer); timer = setInterval(tick, 100); tell();
  }
  function tick() {
    const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now;
    slow.getFloatFrequencyData(sbuf); slow.getFloatTimeDomainData(tbuf);
    let e = 0, peak = 0, run = 0, clipped = false;
    for (const v of tbuf) { const m = Math.abs(v); e += v * v; if (m > peak) peak = m; run = m > 0.985 ? run + 1 : 0; if (run > 2) clipped = true; }
    if (ctx.state !== 'running' || sbuf[10] === -Infinity) return;
    const r = judge.feed({ bins: sbuf, hz: ctx.sampleRate / slow.fftSize, rms: 10 * log10(e / tbuf.length + 1e-12), peak, clipped }, dt);
    const key = list => list.map(p => p.id + Math.round(12 * log2((p.lo + p.hi) / 40))).join();
    const changed = key(r.problems) !== key(view.problems);
    view.result = r; view.problems = r.problems; view.peak = peak;
    if (changed || Math.floor(r.seconds) !== Math.floor(r.seconds - dt)) tell();
  }
  /* called from the drawing loop, many times a second */
  function paint(dt) {
    if (view.on && ctx.state === 'running') {
      fast.getFloatFrequencyData(fbuf); fast.getFloatTimeDomainData(view.wave);
      if (fbuf[8] !== -Infinity) {
        const p = new Float64Array(fbuf.length); for (let i = 0; i < p.length; i++) p[i] = Math.pow(10, Math.max(-140, fbuf[i]) / 10);
        toBands(p, ctx.sampleRate / fast.fftSize).forEach((v, i) => { view.bands[i] += (v - view.bands[i]) * Math.min(1, dt * 16); });
      }
    } else view.bands.forEach((v, i) => { view.bands[i] += (-90 - v) * Math.min(1, dt * 3); });
    view.bands.forEach((v, i) => { view.caps[i] = Math.max(v, view.caps[i] - dt * 14); });
  }
  function stop() {
    clearInterval(timer);
    if (input) { try { input.stop && input.stop(); } catch (e) { /* already stopped */ } input.disconnect(); input = null; }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (gate) gate.gain.value = 0;
    view.on = false; tell();
  }
  async function listen() {
    stop(); wake();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      attach(ctx.createMediaStreamSource(stream), 'mic');
    } catch (e) {
      view.error = !navigator.mediaDevices || e.name === 'NotAllowedError' ? 'mic-off' : e.name === 'NotFoundError' ? 'mic-none' : 'mic-off'; tell();
    }
  }
  function loop(buffer, source) {
    const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(gate); s.start(); attach(s, source);
  }
  async function open(file) {
    stop(); wake(); view.error = ''; view.busy = true; tell();
    try { loop(await ctx.decodeAudioData(await file.arrayBuffer()), 'file'); }
    catch (e) { view.error = 'bad-file'; }
    view.busy = false; tell();
  }
  function demo(id) {
    stop(); wake();
    const b = ctx.createBuffer(1, 1 << 18, ctx.sampleRate); b.copyToChannel(example(id, ctx.sampleRate), 0); loop(b, 'example:' + id);
  }
  const hear = on => { if (gate) gate.gain.value = on ? 0.5 : 0; view.hear = on; };
  const setKind = k => { view.kind = k; if (view.on) judge = new Judge(k); tell(); };

  /* test sounds for the speakers. Starts soft on purpose. */
  function play(kind, side, loud) {
    quiet(); wake();
    const g = ctx.createGain(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, vol = Math.pow(10, (loud === undefined ? -30 : loud) / 20);
    let src;
    if (kind === 'pink') {
      const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
      for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * .5362) * .2; }
      src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
    } else {
      src = ctx.createOscillator();
      if (kind === 'sweep') { const t = ctx.currentTime; src.frequency.setValueAtTime(60, t); src.frequency.exponentialRampToValueAtTime(12000, t + 12); src.stop(t + 12); src.onended = () => { if (tone && tone.src === src) quiet(); }; }
      else src.frequency.value = 1000;
    }
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.4);
    src.connect(g); if (pan) { pan.pan.value = side || 0; g.connect(pan); pan.connect(ctx.destination); } else g.connect(ctx.destination);
    src.start(); tone = { src, g, kind }; view.tone = kind; tell();
  }
  const toneLevel = d => { if (tone) tone.g.gain.setTargetAtTime(Math.pow(10, d / 20), ctx.currentTime, 0.05); };
  function quiet() { if (tone) { const t = tone; tone = null; t.src.onended = null; try { t.src.stop(); } catch (e) { /* finished */ } t.g.disconnect(); } if (view.tone) { view.tone = ''; tell(); } }

  root.Spectrum = { BANDS, EQ, TALK, EXAMPLES, REGIONS, Judge, toBands, target, example, fft, nice, nearestEq, view, listen, open, demo, stop, hear, setKind, paint, play, toneLevel, quiet, onChange: fn => { tell = fn; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Spectrum;
})(typeof globalThis !== 'undefined' ? globalThis : this);
