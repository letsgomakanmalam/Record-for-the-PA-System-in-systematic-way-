/* calc.js: every formula in one place. No screen code, so it can be checked by itself.
   Light: lumens, lux, beams.  Sound: dB, watts, delay.  Electronics: ohms, volts, filters. */
(function (root) {
  'use strict';
  const PI = Math.PI, log10 = Math.log10;
  const dB = x => 10 * log10(x);
  const unDb = d => Math.pow(10, d / 10);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const step = (v, s) => Math.round(v / s) * s;

  /* ---------- what is happening in the room ---------- */
  /* lux 300-500 for classes and halls follows MS 1525. The other light targets are working values. */
  const MODES = [
    { id: 'doors', name: 'Doors open', lux: 200, db: 65, kind: 'music', mics: 0, pc: true, heads: null },
    { id: 'talk', name: 'Talk or sermon', lux: 100, db: 72, kind: 'speech', mics: 1, pc: true, front: true,
      heads: { on: true, pan: 150, tilt: 32, color: 'White', move: 'still', strobe: 0, gobo: 'Open' } },
    { id: 'meet', name: 'Meeting', lux: 300, db: 70, kind: 'speech', mics: 2, pc: false, heads: null },
    { id: 'show', name: 'Songs and music', lux: 20, db: 92, kind: 'music', mics: 9, pc: true, front: true,
      heads: { on: true, pan: 40, tilt: 40, color: 'Blue', move: 'circle', strobe: 0, gobo: 'Open', dim: 90 } },
    { id: 'pack', name: 'Set up', lux: 300, db: 0, kind: 'music', mics: 0, pc: false, heads: null },
    { id: 'off', name: 'All off', lux: 0, db: 0, kind: 'music', mics: 0, pc: false, heads: null }
  ];
  const mode = id => MODES.find(m => m.id === id) || MODES[1];

  /* Songs: what each mood asks of the four people. These are starting ideas; every person can change their own part. */
  const MOODS = [
    { id: 'calm', name: 'Calm', db: 80, mics: 1, color: 'Blue', move: 'still', dim: 45, speed: 20, gobo: 'Open', pan: 150, tilt: 32,
      song: 'Start the track softly, when the singer nods.', lcd: 'One dark, still picture.', light: 'Fade in slowly. Keep the singer in the light.', sound: 'Voice on top, music soft under it.' },
    { id: 'warm', name: 'Warm', db: 82, mics: 2, color: 'Amber', move: 'sweep', dim: 60, speed: 20, gobo: 'Open', pan: 140, tilt: 36,
      song: 'Let the intro play. Show the singer when to come in.', lcd: 'Soft photos or a soft video.', light: 'Slow sweep over the stage. No fast changes.', sound: 'Bring the second voice up in the chorus.' },
    { id: 'happy', name: 'Happy', db: 86, mics: 2, color: 'Pink', move: 'circle', dim: 80, speed: 50, gobo: 'Dots', pan: 60, tilt: 42,
      song: 'Play it straight after the last song, with no gap.', lcd: 'Bright video from the first beat.', light: 'Start moving on the first beat. Over the crowd, above the eyes.', sound: 'Music up a little. Watch for howling when the singer walks.' },
    { id: 'power', name: 'Power', db: 90, mics: 2, color: 'Red', move: 'eight', dim: 100, speed: 80, gobo: 'Star', pan: 40, tilt: 46,
      song: 'Test this file first. Loud songs can jump out.', lcd: 'Strong video. Go black for the last beat.', light: 'Full power on the chorus, half on the verse.', sound: 'Do not pass 100 dB at the first row. Clean voice first.' },
    { id: 'finale', name: 'Finale', db: 90, mics: 9, color: 'Cyan', move: 'sweep', dim: 100, speed: 60, gobo: 'Open', pan: 30, tilt: 48,
      song: 'Have soft music ready, so the end is never silent.', lcd: 'Event name and thank you on the last note.', light: 'Everything on. Room lights up when the song ends.', sound: 'All mics open. Fade the music out, then mute the mics.' }
  ];
  const mood = id => MOODS.find(m => m.id === id) || MOODS[0];
  /* slow or fast: beats a minute, how fast the lights move, and which moods fit */
  const TEMPOS = [
    { id: 'slow', name: 'Slow', say: 'slow', song: 'slow song', bpm: 70, speed: 18, moods: ['calm', 'warm'], lcd: 'Change pictures slowly.' },
    { id: 'mid', name: 'Medium', say: 'medium speed', song: 'medium speed', bpm: 100, speed: 45, moods: ['warm', 'happy', 'finale'], lcd: 'Change pictures every 4 seconds.' },
    { id: 'fast', name: 'Fast', say: 'fast', song: 'fast song', bpm: 130, speed: 80, moods: ['happy', 'power', 'finale'], lcd: 'Change pictures on the beat.' }
  ];
  const tempo = id => TEMPOS.find(t => t.id === id) || TEMPOS[1];
  const tempoOf = m => ({ calm: 'slow', warm: 'slow', power: 'fast' }[m] || 'mid');
  const moveFor = (m, t) => t === 'slow' && /circle|eight/.test(m) ? 'sweep' : t === 'fast' && /still|sweep/.test(m) ? 'circle' : m;

  /* ---------- light ---------- */
  const lux = (lumens, area, uf, mf) => area > 0 ? lumens * uf * mf / area : 0;
  const lumensFor = (target, area, uf, mf) => target * area / (uf * mf);

  function beam(lumens, degrees, metres) {
    const half = degrees / 2 * PI / 180;
    const candela = lumens / (2 * PI * (1 - Math.cos(half)));
    return { candela, lux: candela / (metres * metres), spot: 2 * metres * Math.tan(half) };
  }

  /* Try every on/off mix of the room lights and keep the one nearest the target. */
  function pickZones(zones, area, uf, mf, target, frontDark) {
    let best = null;
    for (let mask = 0; mask < (1 << zones.length); mask++) {
      let lm = 0;
      zones.forEach((z, i) => { if (mask >> i & 1) lm += z.lamps * z.lm; });
      const lx = lux(lm, area, uf, mf);
      let cost = Math.abs(lx - target);
      if (lx < target * 0.8) cost += target * 0.2;
      if (frontDark && mask & 1) cost += target * 0.35;
      zones.forEach((z, i) => { if (mask >> i & 1) cost += (zones.length - i) * 0.001 * (target + 1); });   /* on a tie, light the back first */
      if (!best || cost < best.cost - 1e-9) best = { cost, mask, lux: lx };
    }
    return { on: zones.map((z, i) => !!(best.mask >> i & 1)), lux: best.lux };
  }

  /* ---------- sound ---------- */
  const PEAKS = 10;                       /* dB kept free so loud peaks stay clean */
  const LIMIT = 100;                      /* WHO: average sound at an event stays at or under 100 dB */
  const spl = (sens, watts, count, metres) =>
    sens + dB(watts) + dB(count) - 20 * log10(Math.max(metres, 1));

  /* What to set the master to, so the last row hears what it needs. */
  function loudness(o) {
    const want = o.target <= 0 ? 0 : Math.max(o.target, o.noise + (o.kind === 'speech' ? 15 : 10));
    const top = spl(o.sens, o.watts, o.count, o.last);
    const clean = top - PEAKS;
    const near = 20 * log10(Math.max(o.last, 1) / Math.max(o.first, 1));   /* how much louder the first row is */
    const safe = LIMIT - near;                                             /* most the last row can get before the first row passes the limit */
    const capped = want > safe;
    const fader = o.target <= 0 ? -60 : clamp(Math.floor(2 * (Math.min(want, safe) - clean) + 0.001) / 2, -60, 0);
    const back = clean + fader;
    const front = back + near;
    const average = unDb(back - spl(o.sens, 1, o.count, o.last));
    return { want, top, clean, fader, back, front, near, safe, capped, average, peak: average * unDb(PEAKS), short: Math.max(0, want - clean) };
  }
  /* Sound level at any distance for the master position in use now. */
  const levelAt = (o, master, metres) =>
    spl(o.sens, o.watts, o.count, metres) - PEAKS + master;

  const safeMinutes = level => level < 80 ? Infinity : 480 / Math.pow(2, (level - 85) / 3);
  const micTrim = open => open < 2 ? 0 : -step(dB(open), 0.5);
  const soundSpeed = celsius => 331.3 + 0.606 * celsius;
  const delayMs = (metres, celsius) => metres / soundSpeed(celsius === undefined ? 25 : celsius) * 1000;

  /* Behringer / Midas fader position, 0 to 1, from dB. */
  function faderToFloat(d) {
    const f = d <= -90 ? 0 : d < -60 ? (d + 90) / 480 : d < -30 ? (d + 70) / 160 : d < -10 ? (d + 50) / 80 : (d + 30) / 40;
    return clamp(f, 0, 1);
  }

  /* ---------- analog electronics ---------- */
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  const E24 = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
  function nearest(value, series) {
    if (!(value > 0)) return 0;
    const e = Math.floor(log10(value));
    let best = 0, gap = Infinity;
    for (let k = e - 1; k <= e + 1; k++) for (const s of series) {
      const v = s * Math.pow(10, k), g = Math.abs(Math.log(v / value));
      if (g < gap) { gap = g; best = v; }
    }
    return Number(best.toPrecision(3));
  }
  const cornerHz = (r, c) => 1 / (2 * PI * r * c);

  /* One resistor and one capacitor. The same sum serves the bass cut and the treble cut. */
  function rc(hz, r) {
    const ideal = 1 / (2 * PI * hz * r), c = nearest(ideal, E12);
    return { r, c, ideal, hz: cornerHz(r, c) };
  }
  const highPassLoss = (f, corner) => -dB(1 + Math.pow(corner / f, 2));
  const lowPassLoss = (f, corner) => -dB(1 + Math.pow(f / corner, 2));

  /* Twin-T notch: R, R, 2C on one arm and C, C, R/2 on the other. */
  function notch(hz) {
    let best = null;
    for (const e of [-9, -8, -7]) for (const m of [1, 1.5, 2.2, 3.3, 4.7, 6.8]) {
      const c = Number((m * Math.pow(10, e)).toPrecision(3));
      const ideal = 1 / (2 * PI * hz * c);
      if (ideal < 2200 || ideal > 12000) continue;      /* low enough to drive an amplifier input */
      const r = nearest(ideal, E24), f = cornerHz(r, c), miss = Math.abs(f / hz - 1);
      if (!best || miss < best.miss) best = { r, c, r2: r / 2, c2: c * 2, hz: f, miss };
    }
    return best;
  }

  /* Two resistors that make a line signal smaller. */
  function pad(drop) {
    const k = Math.pow(10, drop / 20), r1 = 10000, r2 = nearest(r1 / (k - 1), E24);
    return { r1, r2, drop: 20 * log10((r1 + r2) / r2) };
  }
  /* The same idea for a loudspeaker, keeping the amplifier's load the same. */
  function lpad(ohms, drop, watts) {
    const k = Math.pow(10, drop / 20);
    return { rs: ohms * (k - 1) / k, rp: ohms / (k - 1), ws: watts * (k - 1) / k, wp: watts * (k - 1) / (k * k), spk: watts / (k * k) };
  }
  /* Non-inverting op-amp: gain = 1 + Rf / Rg. */
  function preamp(gainDb) {
    const g = Math.pow(10, gainDb / 20), rg = 1000, rf = nearest(rg * (g - 1), E24), real = 1 + rf / rg;
    return { rg, rf, gain: real, db: 20 * log10(real) };
  }
  /* A capacitor that keeps bass out of a tweeter, and the coil for the woofer. */
  const crossover = (hz, ohms) => ({ c: 1 / (2 * PI * hz * ohms), l: ohms / (2 * PI * hz) });

  function wiring(count, ohms, how) {
    if (how === 'series') return ohms * count;
    if (how === 'pairs') return ohms * 2 / Math.max(1, count / 2);   /* pairs in series, pairs side by side */
    return ohms / count;
  }
  const amp = (watts, ohms) => {
    const v = Math.sqrt(watts * ohms), i = Math.sqrt(watts / ohms);
    return { v, i, peak: v * Math.SQRT2 };
  };
  const dbu = volts => 20 * log10(volts / 0.774597);
  const fromDbu = d => 0.774597 * Math.pow(10, d / 20);
  function cable(metres, mm2, ohms) {
    const r = 2 * 0.0175 * metres / mm2;
    return { r, db: 20 * log10(ohms / (ohms + r)), lost: 1 - Math.pow(ohms / (ohms + r), 2) };
  }

  /* 0.0000000159 F -> "15.9 nF" */
  function si(value, unit) {
    if (!isFinite(value)) return '-';
    if (value === 0) return '0 ' + unit;
    const a = Math.abs(value);
    const [m, p] = a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'k'] : a >= 1 ? [1, ''] : a >= 1e-3 ? [1e-3, 'm'] : a >= 1e-6 ? [1e-6, 'µ'] : a >= 1e-9 ? [1e-9, 'n'] : [1e-12, 'p'];
    return Number((value / m).toPrecision(3)) + ' ' + p + unit;
  }

  /* ---------- moving heads ---------- */
  const COLORS = { White: [255, 255, 255], Red: [255, 48, 48], Amber: [255, 150, 40], Yellow: [255, 214, 50], Green: [52, 230, 104], Cyan: [50, 226, 255], Blue: [70, 110, 255], Purple: [172, 80, 255], Pink: [255, 90, 190] };
  const MOVES = { still: 'Still', sweep: 'Sweep', circle: 'Circle', eight: 'Figure 8', nod: 'Nod' };
  const GOBOS = ['Open', 'Dots', 'Star', 'Bars', 'Swirl'];

  /* Aim now, with the movement added. pan -180..180, tilt 0 (straight down)..90. server.py uses the same sums. */
  function pose(h, t, shift) {
    const a = (h.pan || 0) * PI / 180, r = (h.tilt || 0) / 90;
    let x = r * Math.sin(a), y = r * Math.cos(a);
    if (h.move && h.move !== 'still') {
      const w = t * (0.25 + (h.speed === undefined ? 40 : h.speed) / 100 * 2.4) + (shift || 0), s = (h.size === undefined ? 50 : h.size) / 100 * 0.6;
      if (h.move === 'sweep') x += s * Math.sin(w);
      else if (h.move === 'nod') y += s * Math.sin(w);
      else if (h.move === 'circle') { x += s * Math.cos(w); y += s * Math.sin(w); }
      else if (h.move === 'eight') { x += s * Math.sin(w); y += s * Math.sin(2 * w) / 2; }
    }
    const rr = Math.min(1, Math.hypot(x, y)), k = rr / (Math.hypot(x, y) || 1);
    return { x: x * k, y: y * k, pan: Math.atan2(x, y) * 180 / PI, tilt: rr * 90 };
  }

  root.Calc = { MODES, mode, MOODS, mood, TEMPOS, tempo, tempoOf, moveFor, lux, lumensFor, beam, pickZones, PEAKS, LIMIT, spl, loudness, levelAt, safeMinutes, micTrim, soundSpeed, delayMs, faderToFloat,
    E12, E24, nearest, cornerHz, rc, highPassLoss, lowPassLoss, notch, pad, lpad, preamp, crossover, wiring, amp, dbu, fromDbu, cable, si,
    COLORS, MOVES, GOBOS, pose, clamp, step, dB, unDb };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Calc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
