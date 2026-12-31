/* share.js: the whole note inside one web address. On a plain website every phone keeps its own copy,
   so the link itself carries the note: songs, jobs, names, times and the hall's numbers. Files stay on your device. */
(function (root) {
  'use strict';
  const MOST = 120000, enc = new TextEncoder(), dec = new TextDecoder(), S = { link: '', on: () => Store.mode === 'device' && /^https?:$/.test(location.protocol) };
  const to64 = b => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function through(bytes, stream) {
    const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MOST) { r.cancel(); throw new Error('too big'); } parts.push(value); }
    const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
  }
  S.pack = async o => { const raw = enc.encode(JSON.stringify(o)); try { return 'z' + to64(await through(raw, new CompressionStream('deflate-raw'))); } catch (e) { return 'j' + to64(raw); } };
  S.read = async s => { if (!/^[zj][\w-]{4,60000}$/.test(s)) throw new Error('not a note'); const b = from64(s.slice(1)); return JSON.parse(dec.decode(s[0] === 'z' ? await through(b, new DecompressionStream('deflate-raw')) : b)); };
  /* makes a new link when the note has changed, then calls done */
  let last = ''; S.make = (o, done) => { const now = JSON.stringify(o); if (now === last) return; last = now; S.pack(o).then(z => { if (last !== now) return; S.link = location.origin + location.pathname + '#note=' + z; done(); }); };
  root.Share = S;
})(window);
