/* dna.js: the moving 3D DNA, made of clear glass. The pieces are modelled in Blender (models/dna.json).
   Its colours are the night's plan: one stretch for each step, in that song's light colour. */
(function (root) {
  'use strict';
  const RISE = 0.34, TWIST = Math.PI * 2 / 10.5, GROOVE = 150 * Math.PI / 180, MAXSTEP = 10;
  const D = { ready: null, build: 1, ok: false, steps: [], left: 0, right: 1, see: 2.95, tilt: 0 };
  const POSTS = [[195, 155, 255], [92, 171, 246], [255, 178, 54], [53, 220, 211]];   /* songs, LCD, lights, sound */
  let gl, cv, box, scene, cam, U, parts = [], pairs = 0, W = 0, H = 0, dpr = 1, rt, small, tiny, quad, quadCam, quadScene, passes, model, dust, seen = true, dirty = true, was = 0, turn = 0, cost = 6, skip = 0, flat = null;

  const VERT = `
    attribute vec3 iPair; attribute float aKind;            /* pair number, other side or not, random */
    uniform float uTurn, uMid, uBuild, uPairs, uTime, uLeft, uRight, uCount, uTilt; uniform vec3 uCol[${MAXSTEP}]; uniform float uAmp[${MAXSTEP}];
    varying vec3 vN, vP, vC; varying float vKind, vLit, vK;
    void main() {
      vec2 r = vec2(position.x, -position.z), n = vec2(normal.x, -normal.z); float ax = position.y, na = normal.y;
      if (iPair.y > .5) { vec2 u = vec2(cos(${(GROOVE / 2).toFixed(5)}), sin(${(GROOVE / 2).toFixed(5)})); r = 2. * dot(r, u) * u - r; n = 2. * dot(n, u) * u - n; ax = -ax; na = -na; }
      float order = abs(iPair.x - uMid) / max(1., uPairs * .5), k = clamp((uBuild * 1.35 - order) / .35 + (iPair.z - .5) * .25, 0., 1.); k = uBuild > .999 ? 1. : k * k * (3. - 2. * k);
      float a = iPair.x * ${TWIST.toFixed(6)} + uTurn + (1. - k) * 2.6, c = cos(a), s = sin(a), x = (iPair.x - uMid) * ${RISE};
      float u = clamp((x - uLeft) / max(.001, uRight - uLeft), 0., .9999); int st = int(floor(u * uCount)); vec3 col = vec3(.2, .86, .83); float amp = 0.;
      if (uCount > .5) { for (int i = 0; i < ${MAXSTEP}; i++) if (i == st) { col = uCol[i]; amp = uAmp[i]; } } else { int m = int(mod(iPair.x, 4.)); col = m == 0 ? uCol[0] : m == 1 ? uCol[1] : m == 2 ? uCol[2] : uCol[3]; }
      float mid = abs(fract(u * max(uCount, 1.)) - .5) * 2.; amp *= smoothstep(1., .55, mid); r *= 1. + .13 * amp;
      vec2 far = iPair.y < .5 ? vec2(1., 0.) : vec2(${Math.cos(GROOVE).toFixed(5)}, ${Math.sin(GROOVE).toFixed(5)}); r = far * .8 + (r - far * .8) * mix(.35, 1., k) + far * (1. - k) * (.8 + 3. * iPair.z);   /* loading: the pieces fly in */
      vec3 p = vec3(x + ax * mix(.4, 1., k) + (1. - k) * (iPair.z - .5) * 9., mat2(c, s, -s, c) * r);
      p.y += .13 * sin(x * .32 + uTime * .55); p.z += .16 * cos(x * .27 + uTime * .4); mat2 q = mat2(cos(uTilt), sin(uTilt), -sin(uTilt), cos(uTilt)); p.xy = q * p.xy;
      float run = mod(x * .055 - uTime * .16 + 8., 1.); vLit = exp(-pow((run - .5) * 26., 2.)) * .9 + amp * (.75 + .25 * sin(uTime * 3.4));
      vN = vec3(na, mat2(c, s, -s, c) * n); vN.xy = q * vN.xy; vP = p; vC = col; vKind = aKind; vK = k;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`;
  /* clear glass: you look through the middle, the edges catch the light and shift in colour */
  const FRAG = `
    precision highp float; varying vec3 vN, vP, vC; varying float vKind, vLit, vK; uniform float uThick;
    void main() {
      vec3 n = normalize(vN), v = vec3(0., 0., 1.), l1 = normalize(vec3(-.4, .75, .6)), l2 = normalize(vec3(.6, -.7, .35)); float nv = abs(dot(n, v)), f = pow(1. - nv, 2.1);
      float shine = pow(max(dot(reflect(-l1, n), v), 0.), 60.) + .45 * pow(max(dot(reflect(-l2, n), v), 0.), 34.);
      vec3 cool = vec3(.5, 1., .98), shift = .5 + .5 * cos(6.2832 * (vec3(0., .33, .62) + nv * .85 + vP.x * .035)), edge = mix(mix(cool, vC, .5), shift, .28);
      vec3 c = edge * f * (vKind < 1.5 ? .85 : .6) + (vKind < 1.5 ? mix(cool, vC, .45) * .045 : vC * .11) + vec3(.92, 1., 1.) * shine * .75;
      if (vKind > 2.5) c = vC * (.3 + .95 * vLit) + shift * f * .12;
      c += vC * vLit * (.05 + .55 * f);
      float z = clamp((vP.z + 1.2) / 2.4, 0., 1.); c *= mix(.16, 1., z * z) * vK * uThick;
      gl_FragColor = vec4(c, 0.);
    }`;
  /* tiny sparks that ride on the two strands */
  const SPARKV = `attribute vec4 iS; uniform float uTurn, uMid, uBuild, uTime, uPx, uTilt; varying float vA; void main() { float side = iS.y < .5 ? 0. : ${GROOVE.toFixed(5)}, dir = iS.y < .5 ? 1. : -1., i = iS.x + dir * fract(uTime * (.05 + .1 * iS.z) + iS.w) * 3., a = i * ${TWIST.toFixed(6)} + uTurn + side, r = 1. + .16 * sin(uTime * (1. + iS.z) + iS.w * 50.) * iS.z + .03; vec3 p = vec3((i - uMid) * ${RISE}, cos(a) * r, sin(a) * r); p.y += .13 * sin(p.x * .32 + uTime * .55); p.z += .16 * cos(p.x * .27 + uTime * .4); p.xy = mat2(cos(uTilt), sin(uTilt), -sin(uTilt), cos(uTilt)) * p.xy; float z = clamp((p.z + 1.2) / 2.4, 0., 1.); vA = (.12 + .88 * z * z) * (.35 + .65 * pow(.5 + .5 * sin(uTime * (1.5 + 3. * iS.z) + iS.w * 90.), 3.)) * smoothstep(.1, .9, uBuild) * 1.5; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = uPx * (.35 + .9 * iS.z); }`;
  const DUSTV = `attribute float aR; uniform float uTime, uPx, uWide, uTall; varying float vA; void main() { vec3 p = position; p.x = mod(p.x * uWide + uTime * (.12 + .3 * aR), uWide) - uWide * .5; p.y = p.y * uTall + .3 * sin(uTime * (.3 + aR) + aR * 40.); vA = (.25 + .75 * aR) * (.5 + .5 * sin(uTime * (1. + 2. * aR) + aR * 90.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = uPx * (.6 + 1.7 * aR); }`;
  const DUSTF = `precision mediump float; varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.45, .95, .95) * pow(max(0., 1. - d), 2.) * vA, 0.); }`;
  const FULLV = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const BLUR = 'precision highp float; varying vec2 vU; uniform sampler2D t; uniform vec2 d; uniform float cut; vec3 q(vec2 o) { vec3 c = texture2D(t, vU + o * d).rgb; return max(c - cut, 0.) * (cut > 0. ? 1.25 : 1.); } void main() { gl_FragColor = vec4(q(vec2(0.)) * .227 + (q(vec2(1.38)) + q(vec2(-1.38))) * .316 + (q(vec2(3.23)) + q(vec2(-3.23))) * .0705, 1.); }';
  const JOIN = 'precision highp float; varying vec2 vU; uniform sampler2D a, b, c; uniform float edge; void main() { vec4 s = texture2D(a, vU); vec3 g = texture2D(b, vU).rgb * .34 + texture2D(c, vU).rgb * .5; float e = smoothstep(0., edge, vU.x) * smoothstep(0., edge, 1. - vU.x) * smoothstep(0., .06, vU.y) * smoothstep(0., .06, 1. - vU.y); vec3 o = s.rgb + g; o = pow(o / (1. + max(o.r, max(o.g, o.b)) * .25), vec3(.74)); gl_FragColor = vec4(o * e, 0.); }';

  /* one shape from Blender, with its material as a number for each corner */
  function joined(o, unit) { const kinds = { strand: 0, joint: 1, base: 2, core: 3 }, k = o.mats.map(m => kinds[m] || 0); return { pos: o.p.map(v => v / unit), nor: o.n.map(v => v / 100), kind: o.m ? o.m.map(m => k[m]) : o.p.filter((_, q) => q % 3 === 0).map(() => k[0]), idx: o.i }; }
  const rnd = i => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
  function fill(n) {                                       /* enough pairs for this width */
    pairs = n; parts.forEach(p => { scene.remove(p); p.geometry.dispose(); }); parts = [];
    const add = (g, list) => { const G = new THREE.InstancedBufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); G.setAttribute('position', f(g.pos, 3)); G.setAttribute('normal', f(g.nor, 3)); G.setAttribute('aKind', f(g.kind, 1)); G.setIndex(g.idx); G.setAttribute('iPair', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 3)); G.instanceCount = list.length; const m = new THREE.Mesh(G, D.paint); m.frustumCulled = false; scene.add(m); parts.push(m); };
    const all = Array.from({ length: n }, (_, i) => i), side = i => (i * 7 / 3 | 0) % 2, three = i => i % 3 !== 0;
    add(model.dna_back, all.flatMap(i => [[i, 0, rnd(i)], [i, 1, rnd(i)]])); add(model.dna_big, all.map(i => [i, side(i), rnd(i)])); add(model.dna_small, all.map(i => [i, side(i), rnd(i)]));
    add(model.dna_bond3, all.filter(three).map(i => [i, side(i), rnd(i)])); add(model.dna_bond2, all.filter(i => !three(i)).map(i => [i, side(i), rnd(i)])); U.uPairs.value = n; U.uMid.value = (n - 1) / 2;
    { const S = []; for (let i = 0; i < n * 5; i++) S.push(rnd(i + 40) * n, i % 2, rnd(i + 700), rnd(i + 2100)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 15), 3)); g.setAttribute('iS', new THREE.Float32BufferAttribute(S, 4)); const m = new THREE.Points(g, D.spark); m.frustumCulled = false; scene.add(m); parts.push(m); }
  }
  function size() {
    if (!box || !(flat || rt && D.ok)) return; const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; const k = Math.min(root.devicePixelRatio || 1, skip > 0 ? 1 : 2); if (w === W && h === H && k === dpr) return; W = w; H = h; dpr = k; dirty = true;
    if (flat) { cv.width = w * k; cv.height = h * k; return; }
    gl.setPixelRatio(k); gl.setSize(w, h, false); const a = Math.round(w * k), b = Math.round(h * k); rt.setSize(a, b); small.forEach(t => t.setSize(Math.max(2, a >> 1), Math.max(2, b >> 1))); tiny.forEach(t => t.setSize(Math.max(2, a >> 3), Math.max(2, b >> 3)));
    const see = D.see, dist = see / 2 / Math.tan(2.4 * Math.PI / 180); cam.fov = 4.8; cam.aspect = w / h; cam.position.set(0, 0, dist); cam.near = dist - 6; cam.far = dist + 6; cam.updateProjectionMatrix();
    const wide = see * w / h, long = Math.abs(wide * Math.cos(D.tilt)) + Math.abs(see * Math.sin(D.tilt)), need = Math.min(260, Math.ceil(long * 1.14 / RISE) + 4); if (Math.abs(need - pairs) > 1) fill(need); U.uWide.value = wide * 1.2; U.uTall.value = see / 2.95; U.uTilt.value = D.tilt; U.uThick.value = see < 4 ? 1.75 : 1.4; U.uPx.value = Math.max(2.5, h * k / (see < 4 ? 26 : 34) * 2.95 / see); range();
  }
  function range() { const wide = D.see * W / Math.max(1, H); U.uLeft.value = (D.left - 0.5) * wide; U.uRight.value = (D.right - 0.5) * wide; }

  D.set = list => {                                        /* list = [{rgb, on}], one for each step of the night */
    const key = JSON.stringify(list); if (key === D.key) return; D.key = key; D.steps = list; dirty = true; if (!U) return;
    U.uCount.value = list.length; for (let i = 0; i < MAXSTEP; i++) { const s = list[i], c = s ? s.rgb : POSTS[i % 4]; U.uCol.value[i].setRGB(c[0] / 255, c[1] / 255, c[2] / 255).convertSRGBToLinear(); D.want[i] = s && s.on ? 1 : 0; }
  };
  D.span = (l, r) => { if (Math.abs(l - D.left) + Math.abs(r - D.right) < 0.0005) return; D.left = l; D.right = r; dirty = true; if (U) range(); };
  D.mount = (el, see, tilt) => { box = el; D.see = see || 2.95; D.tilt = tilt || 0; if (cv && cv.parentNode !== el) el.append(cv); W = 0; size(); dirty = true; };
  D.touch = () => { dirty = true; };

  /* a plain picture for a device without 3D */
  function draw2d(t) {
    const x = flat, R = H / D.see, gap = RISE * R, long = Math.abs(W * Math.cos(D.tilt)) + Math.abs(H * Math.sin(D.tilt)), n = Math.ceil(long / gap) + 2, N = D.steps.length; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.save(); x.translate(W / 2, H / 2); x.rotate(-D.tilt); x.globalCompositeOperation = 'lighter';
    const at = (i, side) => { const a = i * TWIST + t * 0.6 + side; return [(i - n / 2) * gap, Math.cos(a) * R, Math.sin(a) * 0.5 + 0.5]; }, col = i => { const u = (((i - n / 2) * gap + W / 2) / W - D.left) / Math.max(0.001, D.right - D.left); return N ? D.steps[Math.max(0, Math.min(N - 1, Math.floor(u * N)))].rgb : POSTS[i % 4]; };
    for (let i = 0; i < n; i++) {
      if (Math.abs(i - n / 2) / (n / 2) > D.build * 1.05) continue; const a = at(i, 0), b = at(i, GROOVE), rgb = col(i), k = (a[2] + b[2]) / 2; x.strokeStyle = `rgba(${rgb},${0.14 + 0.4 * k * k})`; x.lineWidth = Math.max(1.5, R * 0.09); x.beginPath(); x.moveTo(a[0], a[1] * 0.86); x.lineTo(b[0], b[1] * 0.86); x.stroke();
      for (const side of [0, GROOVE]) { const p = at(i, side), q = at(i + 1, side), z = p[2] * p[2]; x.strokeStyle = `rgba(127,238,224,${0.08 + 0.34 * z})`; x.lineWidth = Math.max(1, R * 0.11); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); x.strokeStyle = `rgba(227,248,248,${0.08 + 0.5 * z})`; x.lineWidth = 1; x.beginPath(); x.arc(p[0], p[1], R * 0.098, 0, 7); x.stroke(); }
    }
    x.restore();
  }

  function pass(mat, to) { quad.material = mat; gl.setRenderTarget(to); gl.render(quadScene, quadCam); }
  function frame(now) {
    requestAnimationFrame(frame); if (!box || document.hidden || !seen) return; const moving = !root.FX || FX.motion, dt = Math.min(0.05, (now - was) / 1000);
    if (skip > 1 && now - was < 30) return; if (!moving && !dirty && D.build >= 1) return; was = now; size(); if (!W) return; if (moving) turn += dt; const t0 = performance.now(); dirty = false;
    if (flat) return draw2d(turn);
    U.uTime.value = turn; U.uTurn.value = turn * 0.62; U.uBuild.value = D.build; let busy = false; for (let i = 0; i < MAXSTEP; i++) { const v = U.uAmp.value[i], w = D.want[i]; if (Math.abs(v - w) > 0.004) { U.uAmp.value[i] = v + (w - v) * (moving ? 1 - Math.exp(-dt * 5) : 1); busy = true; } } if (busy) dirty = true;
    gl.setRenderTarget(rt); gl.clear(); gl.render(scene, cam); const { blur, join } = passes, s = (t, cut, x, y, to) => { blur.uniforms.t.value = t.texture; blur.uniforms.cut.value = cut; blur.uniforms.d.value.set(x, y); pass(blur, to); };
    s(rt, 0.42, 2 / rt.width, 0, small[0]); s(small[0], 0, 0, 1 / small[0].height, small[1]); s(small[1], 0, 1.6 / tiny[0].width, 0, tiny[0]); s(tiny[0], 0, 0, 1.6 / tiny[0].height, tiny[1]); s(tiny[1], 0, 2.4 / tiny[0].width, 0, tiny[0]); s(tiny[0], 0, 0, 2.4 / tiny[0].height, tiny[1]);
    join.uniforms.a.value = rt.texture; join.uniforms.b.value = small[1].texture; join.uniforms.c.value = tiny[1].texture; pass(join, null);
    cost += (performance.now() - t0 - cost) * 0.05; if (cost > 9 && skip < 2) { skip++; cost = 5; W = 0; }          /* a slow device: fewer pixels first, then fewer pictures */
  }

  /* bytes = the parts from Blender; without them the plain picture is used */
  D.start = async (el, bytes) => {
    box = el; cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); el.append(cv); D.want = new Array(MAXSTEP).fill(0);
    try {
      if (!root.THREE || !bytes) throw new Error('no 3D'); gl = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' }); gl.setClearColor(0, 0); gl.autoClear = true; gl.outputColorSpace = THREE.LinearSRGBColorSpace;
      const file = JSON.parse(new TextDecoder().decode(bytes)); model = {}; for (const n in file.parts) model[n] = joined(file.parts[n], file.unit);
      const f = v => ({ value: v }); U = { uTurn: f(0), uMid: f(0), uBuild: f(0), uPairs: f(1), uTime: f(0), uLeft: f(0), uRight: f(1), uCount: f(0), uCol: f(Array.from({ length: MAXSTEP }, () => new THREE.Color())), uAmp: f(new Array(MAXSTEP).fill(0)), uPx: f(4), uWide: f(10), uTall: f(1), uTilt: f(0), uThick: f(1.25) };
      const clear = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }; D.paint = new THREE.ShaderMaterial(Object.assign({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG }, clear)); D.spark = new THREE.ShaderMaterial(Object.assign({ uniforms: U, vertexShader: SPARKV, fragmentShader: DUSTF }, clear)); scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(4.8, 1, 1, 100);
      const o = { type: THREE.HalfFloatType, depthBuffer: false }; rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); small = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, o)); tiny = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, o));
      quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quadScene = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
      const flatMat = (fr, un) => new THREE.ShaderMaterial({ uniforms: un, vertexShader: FULLV, fragmentShader: fr, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); passes = { blur: flatMat(BLUR, { t: f(null), d: f(new THREE.Vector2()), cut: f(0) }), join: flatMat(JOIN, { a: f(null), b: f(null), c: f(null), edge: f(0.05) }) };
      const n = 150, P = [], R = []; for (let i = 0; i < n; i++) { P.push(rnd(i), (rnd(i + 300) - 0.5) * 2.8, (rnd(i + 600) - 0.5) * 3); R.push(rnd(i + 900)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 1));
      dust = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: DUSTV, fragmentShader: DUSTF, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); dust.frustumCulled = false; scene.add(dust);
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); const c = document.createElement('canvas'); cv.replaceWith(c); cv = c; flat = c.getContext('2d'); W = 0; });
      D.ok = true; const k = D.steps; D.key = ''; D.set(k);
    } catch (e) { gl = null; D.ok = false; const c = document.createElement('canvas'); cv.replaceWith(c); cv = c; flat = c.getContext('2d'); }
    new ResizeObserver(() => { size(); dirty = true; }).observe(el); new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; }).observe(cv); requestAnimationFrame(frame);
  };
  D.stats = () => ({ ok: D.ok, pairs, cost: Math.round(cost * 10) / 10, skip });
  root.Dna = D;
})(window);
