/* store.js: keeps the data and shares it between devices. It picks one of three places by itself:
     claude  the page is open inside Claude: saved with the page, live on every device
     pc      the page comes from server.py: saved on the PC, live over Wi-Fi, can drive real equipment
     device  the page was opened as a plain file: saved in this browser only */
(function (root) {
  'use strict';
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  function merge(a, b) {
    const o = isObj(a) ? Object.assign({}, a) : {};
    for (const k in b) o[k] = isObj(b[k]) ? merge(o[k], b[k]) : b[k];
    return o;
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const S = {
    mode: 'start', canWrite: true, canUpload: false, status: 'connecting', role: 'control', info: {}, defaults: {},
    docs: new Map(),       /* path -> last saved data */
    seen: new Set(),       /* paths and lists that have answered */
    mine: new Map(),       /* path -> my change, not saved yet */
    listeners: new Set(),
    watch() {}             /* start following one more document (a new day's log) */
  };
  let back = null, soon = false;
  const changed = new Set();
  function ping(path) {
    changed.add(path);
    if (!soon) { soon = true; Promise.resolve().then(() => { soon = false; const c = [...changed]; changed.clear(); S.listeners.forEach(f => f(c)); }); }
  }
  const setStatus = s => { if (S.status !== s) { S.status = s; ping('status'); } };

  /* ---------- reading ---------- */
  function get(path) {
    const d = S.defaults[path], v = S.docs.get(path), m = S.mine.get(path);
    if (m && m.gone) return undefined;
    if (!d && !v && !m) return undefined;
    return merge(merge(d || {}, v || {}), m ? m.data : {});
  }
  function list(col) {
    const out = [], pre = col + '/', keys = new Set([...S.docs.keys(), ...S.mine.keys()]);
    for (const k of keys) if (k.startsWith(pre) && k.indexOf('/', pre.length) < 0) { const v = get(k); if (v) out.push(Object.assign({}, v, { id: k.slice(pre.length) })); }
    return out;
  }
  const ready = path => S.seen.has(path) || S.seen.has(path.split('/')[0]);

  /* ---------- writing: changes show at once, then go out one at a time ---------- */
  function patch(path, data) {
    if (!S.canWrite) { ping('refused'); return; }
    const m = S.mine.get(path);
    S.mine.set(path, { data: merge(m && !m.gone ? m.data : {}, data), busy: m && m.busy, n: ((m && m.n) || 0) + 1 });
    ping(path); push(path);
  }
  function drop(path) {
    if (!S.canWrite) { ping('refused'); return; }
    const m = S.mine.get(path);
    S.mine.set(path, { data: {}, gone: true, busy: m && m.busy, n: ((m && m.n) || 0) + 1 }); ping(path); push(path);
  }
  async function push(path) {
    const m = S.mine.get(path);
    if (!m || m.busy || !back || !ready(path)) return;      /* waits for the first answer, so old data is never wiped */
    m.busy = true;
    await wait(back.pause || 90);                           /* a moving slider becomes one save */
    const now = S.mine.get(path), n = now.n, saved = S.docs.get(path);
    let ok = true;
    try {
      if (now.gone) await back.remove(path);
      else if (saved) {
        try { await back.update(path, now.data); }
        catch (e) { if (!e || e.code !== 'invalid_argument') throw e; await back.set(path, merge(saved, now.data)); }
      }
      else await back.set(path, merge(S.defaults[path] || {}, now.data));
    } catch (e) {
      ok = false;
      if (e && (e.code === 'invalid_argument' || e.code === 'readonly')) { S.canWrite = false; S.mine.delete(path); ping('refused'); ping(path); return; }
      S.lastError = (e && e.message) || String(e); setStatus('trouble');
    }
    const after = S.mine.get(path); if (!after) return;
    after.busy = false;
    if (!ok) { after.tries = (after.tries || 0) + 1; if (after.tries < 4) setTimeout(() => push(path), 1500 * after.tries); return; }
    if (S.status === 'trouble') setStatus('live');
    if (after.n === n) {
      if (after.gone) S.docs.delete(path); else S.docs.set(path, merge(saved || S.defaults[path] || {}, after.data));
      S.mine.delete(path); ping(path);
    } else push(path);
  }
  function arrive(path, data) { if (data) S.docs.set(path, data); else S.docs.delete(path); ping(path); }
  function answered(key) {
    if (!S.seen.has(key)) { S.seen.add(key); ping(key); for (const p of S.mine.keys()) if (ready(p)) push(p); }
  }

  /* ---------- 1. inside Claude ---------- */
  async function claude(plan) {
    const use = root.claude.use, late = setTimeout(() => { if (S.status === 'connecting') setStatus('slow'); }, 10000);
    const [db, assets, saver, user] = await Promise.all([use('db'), use('assets'), use('downloads'), use('user')]);
    if (!db) { clearTimeout(late); return false; }
    S.mode = 'claude'; S.canUpload = !!assets; S.saver = saver;
    if (user) { const w = await user.can('data.write'); if (w === false) { S.canWrite = false; S.role = 'view'; } }
    const fail = () => { clearTimeout(late); setStatus('trouble'); }, watched = new Set();
    S.watch = path => {
      if (watched.has(path)) return; watched.add(path);
      db.doc(path).onSnapshot(s => {
        arrive(path, s.exists ? s.data() : null);
        if (!s.metadata.fromCache) { clearTimeout(late); answered(path); setStatus('live'); }
      }, fail);
    };
    plan.docs.forEach(S.watch);
    for (const col of plan.lists) db.collection(col).onSnapshot(q => {
      const pre = col + '/', now = new Set();
      q.docs.forEach(d => { now.add(pre + d.id); S.docs.set(pre + d.id, d.data()); });
      for (const k of [...S.docs.keys()]) if (k.startsWith(pre) && !now.has(k)) S.docs.delete(k);
      ping(col); if (!q.metadata.fromCache) answered(col);
    }, fail);
    back = {
      pause: 160,
      set: (p, d) => db.doc(p).set(d), update: (p, d) => db.doc(p).update(d), remove: p => db.doc(p).delete(),
      async upload(file) {
        const type = kindType(file), r = await assets.upload(file, type ? { type } : undefined);
        return { asset: r.id, size: r.sizeBytes, type: r.contentType };
      },
      url: f => '/_blob/' + encodeURIComponent(f.asset), view: f => '/_blob/' + encodeURIComponent(f.asset),
      dropFile: f => assets.delete(f.asset)
    };
    return true;
  }
  const TYPES = { csv: 'text/csv', md: 'text/markdown', json: 'application/json', txt: 'text/plain', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm' };
  const ext = name => (String(name).split('.').pop() || '').toLowerCase();
  const kindType = f => TYPES[ext(f.name)] || f.type || '';

  /* ---------- 2. from server.py on the PC ---------- */
  async function pc() {
    if (!/^http/.test(location.protocol) || /\.github\.io$/.test(location.hostname)) return false;      /* a plain website has no PC program behind it */
    let hello;
    try { const r = await fetch('api/hello', { headers: { 'X-PA': '1' } }); if (!r.ok) return false; hello = await r.json(); } catch (e) { return false; }
    if (hello.app !== 'pa-system') return false;
    S.mode = 'pc'; S.info = hello; S.role = hello.role; S.canWrite = hello.role === 'control'; S.canUpload = S.canWrite;
    const call = async (method, url, body) => {
      const r = await fetch(url, { method, headers: { 'X-PA': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      if (!r.ok) { const e = new Error((await r.text()) || r.statusText); if (r.status === 403) e.code = 'readonly'; throw e; }
      return r.json();
    };
    S.call = call;
    back = {
      pause: 50,
      set: (p, d) => call('POST', 'api/doc', { op: 'set', path: p, data: d }), update: (p, d) => call('POST', 'api/doc', { op: 'merge', path: p, data: d }), remove: p => call('POST', 'api/doc', { op: 'delete', path: p }),
      upload: (file, progress) => new Promise((ok, no) => {
        const x = new XMLHttpRequest(); x.open('POST', 'api/files?name=' + encodeURIComponent(file.name)); x.setRequestHeader('X-PA', '1');
        x.upload.onprogress = e => progress(e.loaded / (e.total || file.size || 1));
        x.onload = () => x.status === 200 ? ok(JSON.parse(x.responseText)) : no(new Error(x.responseText || 'The PC refused the file.'));
        x.onerror = () => no(new Error('The PC did not answer.')); x.send(file);
      }),
      url: f => 'files/' + f.asset, view: f => 'files/' + f.asset + (f.pdf ? '?as=pdf' : ''),
      dropFile: f => call('DELETE', 'api/files?id=' + encodeURIComponent(f.asset))
    };
    const open = () => {
      const es = new EventSource('api/events');
      es.addEventListener('all', e => { S.docs = new Map(Object.entries(JSON.parse(e.data))); S.seen.add('all'); ['state', 'plan', 'files', 'log', 'records', 'songs', 'team'].forEach(answered); setStatus('live'); ping('all'); });
      es.addEventListener('doc', e => { const d = JSON.parse(e.data); arrive(d.path, d.data); });
      es.addEventListener('out', e => { S.out = JSON.parse(e.data); ping('out'); });
      es.onerror = () => { setStatus('trouble'); if (es.readyState === 2) setTimeout(open, 2000); };
    };
    open(); return true;
  }

  /* ---------- 3. this browser only ---------- */
  function device() {
    S.mode = 'device'; S.canUpload = true; S.canWrite = true; S.role = 'control';
    const KEY = 'pa-system'; let all = {};
    const read = () => { try { all = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { all = {}; } };
    const write = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private window: works until it is closed */ } };
    const load = () => { S.docs = new Map(Object.entries(all)); ping('all'); };
    read(); load();
    addEventListener('storage', e => { if (e.key === KEY) { read(); load(); } });
    const box = () => new Promise((ok, no) => { const r = indexedDB.open('pa-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const tx = async (how, fn) => { const db = await box(); return new Promise((ok, no) => { const q = fn(db.transaction('f', how).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); };
    const urls = {};
    back = {
      pause: 40,
      async set(p, d) { read(); all[p] = d; write(); }, async update(p, d) { read(); all[p] = merge(all[p], d); write(); }, async remove(p) { read(); delete all[p]; write(); },
      async upload(file) { const id = uid(); await tx('readwrite', s => s.put(file, id)); return { asset: id, size: file.size, type: kindType(file) }; },
      url: f => urls[f.asset] || '', view: f => urls[f.asset] || '',
      async fetch(f) { if (!urls[f.asset]) { const b = await tx('readonly', s => s.get(f.asset)); if (b) urls[f.asset] = URL.createObjectURL(b); } return urls[f.asset]; },
      dropFile: f => tx('readwrite', s => s.delete(f.asset))
    };
    ['state', 'plan', 'files', 'log', 'records', 'songs', 'team'].forEach(answered); setStatus('alone');
  }

  async function start(plan) {
    S.defaults = plan.defaults;
    if (root.claude && root.claude.use) { try { if (await claude(plan)) return; } catch (e) { S.lastError = String(e && e.message || e); } }
    else if (await pc()) return;
    device();
  }

  /* ---------- files ---------- */
  function kindOf(name, type) {
    const e = ext(name);
    if (['ppt', 'pptx', 'pps', 'ppsx', 'odp'].includes(e)) return 'slides';
    if (e === 'pdf' || type === 'application/pdf') return 'pdf';
    if (/^image\//.test(type) || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(e)) return 'image';
    if (/^video\//.test(type) || ['mp4', 'webm', 'mov', 'm4v'].includes(e)) return 'video';
    if (/^audio\//.test(type) || ['mp3', 'wav', 'm4a', 'ogg'].includes(e)) return 'audio';
    return 'other';
  }
  async function upload(file, progress) {
    const kind = kindOf(file.name, file.type), r = await back.upload(file, progress || (() => {})), id = r.id || uid();
    if (!r.saved) patch('files/' + id, { name: file.name, size: r.size || file.size, type: r.type || file.type, kind, asset: r.asset, t: Date.now() });
    return id;
  }
  const fileUrl = async f => back.fetch ? back.fetch(f) : back.view(f);
  async function dropFile(f) { try { await back.dropFile(f); } catch (e) { S.lastError = (e && e.message) || ''; } drop('files/' + f.id); }

  /* save something on this device; true when it was handed over */
  async function saveAs(name, data) {
    if (S.mode === 'claude') {
      if (!S.saver) throw new Error('Saving files is not available in this view.');
      await S.saver.save({ filename: name, data }); return true;
    }
    const url = typeof data === 'string' && /^(blob:|files\/)/.test(data) ? data : URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); return true;
  }
  async function takeOut(f) {
    if (S.mode === 'claude') { const r = await fetch(back.url(f)); if (!r.ok) throw new Error('This file could not be read.'); return saveAs(f.name, await r.blob()); }
    if (S.mode === 'pc') return saveAs(f.name, back.url(f) + '?save=1');
    return saveAs(f.name, await back.fetch(f));
  }

  root.Store = Object.assign(S, { start, get, list, patch, drop, ready, upload, fileUrl, dropFile, saveAs, takeOut, kindOf, ext, uid, merge, on: f => S.listeners.add(f) });
})(window);
