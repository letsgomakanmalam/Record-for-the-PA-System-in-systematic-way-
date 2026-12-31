/* hall.js: the hall in 3D, as it should look in the chosen step. The models and the room light come from Blender (models/hall.json).
   The picture is built in ten levels, 0 to 9 (keys 0 to 9 switch them):
     0 plain blocks        1 real shapes        2 surfaces (wood, cloth, metal)   3 light, shadows, bounced light
     4 haze in the beams   5 low fog            6 shiny floor                     7 dust and confetti
     8 moving camera with weight and motion blur                                   9 glow and film colours                 */
(function (root) {
  'use strict';
  const MAXH = 6, TAU = Math.PI * 2, LCDW = 3.72, LCDH = 2.0925, LCDY = 2.42, LCDZ = -3.02, ROWZ = [1.9, 4.9, 7.9, 10.9], TRUSSY = 3.53, TRUSSZ = 0.42, DECK = 0.62, CREWZ = 9.55;
  const WEAR = [[0.30, 0.31, 0.33], [0.05, 0.09, 0.17], [0.20, 0.04, 0.05], [0.04, 0.13, 0.13], [0.24, 0.18, 0.09], [0.10, 0.10, 0.12], [0.14, 0.07, 0.19], [0.33, 0.28, 0.24], [0.03, 0.05, 0.07], [0.07, 0.15, 0.08]];
  const H = { ok: false, level: 9, view: 'desk', split: 0, place: '', scale: 1, lock: false, V: null };
  let gl, cv, box, scene, cam, U, parts = {}, blocks, dustP, confetti, main, vol, volB, mix, blooms = [], shade, quad, quadScene, quadCam, P = {}, lcdCv, lcdCtx, lcdTex, W = 0, Hh = 0, dpr = 1, quiet = 0, was = 0, clock = 0, gap = 16, checked = 0, small = false, seen = true, tick = 0, hot = null;
  const f = v => ({ value: v }), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mixn = (a, b, k) => a + (b - a) * k;
  const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  /* where the camera can stand: position, look at, angle of view */
  const VIEWS = {
    desk: { name: 'Our desk', p: [0.42, 2.30, 12.35], t: [0, 1.66, 0], fov: 47 }, seat: { name: 'Seat', p: [-0.35, 1.66, 6.2], t: [0, 2.05, -2], fov: 52 },
    stage: { name: 'Stage', p: [2.35, 1.95, 4.4], t: [-0.25, 1.80, -1.4], fov: 54 }, side: { name: 'Side', p: [-4.45, 3.0, 7.2], t: [0.8, 1.4, -1.0], fov: 50 }, singer: { name: 'Singer', p: [0.25, 2.14, -0.70], t: [0, 1.20, 6.8], fov: 60 },
    song: { name: 'Songs', p: [-0.96, 1.80, 11.0], t: [-0.60, 1.36, 3.0], fov: 47 }, lcd: { name: 'LCD', p: [-0.02, 1.80, 11.0], t: [-0.12, 1.36, 3.0], fov: 47 }, light: { name: 'Lights', p: [0.96, 1.80, 11.0], t: [0.22, 1.36, 3.0], fov: 47 }, sound: { name: 'Sound', p: [0.92, 1.80, 11.0], t: [0.55, 1.36, 3.0], fov: 47 }
  };
  H.views = VIEWS;

  /* ================= shaders ================= */
  const COMMON = `
    precision highp float; precision highp int;
    uniform sampler2D uNoise, uLcd, uShadow; uniform float uTime, uLcdGain; uniform int uLevel, uHeads, uShadows; uniform vec4 uZ; uniform vec3 uLampCol, uLcdCol, uFill, uWash, uCam;
    uniform vec3 uHP[${MAXH}], uHD[${MAXH}], uHC[${MAXH}], uHit[${MAXH}], uHB[${MAXH}]; uniform vec4 uHK[${MAXH}]; uniform mat4 uHM[${MAXH}];
    const float LCDZ = ${LCDZ.toFixed(3)}, TOP = 4.62;
    float rowz(int i) { return i == 0 ? ${ROWZ[0].toFixed(2)} : i == 1 ? ${ROWZ[1].toFixed(2)} : i == 2 ? ${ROWZ[2].toFixed(2)} : ${ROWZ[3].toFixed(2)}; }
    float rows(int i) { return i == 0 ? uZ.x : i == 1 ? uZ.y : i == 2 ? uZ.z : uZ.w; }
    /* patterns that a moving head can throw: q is -1..1 across the beam */
    float gobo(int k, vec2 q, float a, float soft) {
      float r = length(q); if (k == 0) return 1.; float c = cos(a), s = sin(a); q = mat2(c, s, -s, c) * q; float g = 0.;
      if (k == 1) { g = smoothstep(.23 + soft, .23 - soft, r); for (int i = 0; i < 6; i++) { float b = float(i) * 1.0472; g = max(g, smoothstep(.21 + soft, .21 - soft, length(q - .62 * vec2(cos(b), sin(b))))); } return g; }
      if (k == 2) { float b = abs(fract(atan(q.y, q.x) / 1.25664 + .5) - .5) * 2.; return smoothstep(soft, -soft, r - mix(.95, .36, b)); }
      if (k == 3) return smoothstep(.5 + soft * 2.4, .5 - soft * 2.4, abs(fract(q.x * 2.4 + .5) - .5) * 2.);
      return smoothstep(.45 + soft * 2., .45 - soft * 2., abs(fract(atan(q.y, q.x) / 1.5708 + r * 1.35) - .5) * 2.);
    }
    float shadowAt(int i, vec3 q, float bias) { if (i >= uShadows || abs(q.x) > .995 || abs(q.y) > .995) return 1.; vec2 t = (q.xy * .5 + .5) * .5 + vec2(float(i - (i / 2) * 2), float(i / 2)) * .5; return step(q.z * .5 + .5 - bias, texture2D(uShadow, t).r); }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  `;
  /* surfaces made by code: one height gives the colour, the roughness and the small bumps */
  const SURFACE = `
    void surface(int kind, vec3 w, vec3 n, inout vec3 col, inout float rough, out float h) {
      h = 0.; vec2 q = abs(n.y) > .6 ? w.xz : abs(n.x) > .6 ? w.zy : w.xy;
      if (kind == 1) { float pw = .155, c = floor(w.x / pw), o = fract(sin(c * 91.7) * 437.5), l = floor((w.z + o * 1.7) / 1.7), id = fract(sin(c * 12.9 + l * 78.2) * 4375.5); vec2 e = vec2(fract(w.x / pw), fract((w.z + o * 1.7) / 1.7)); float seam = min(min(e.x, 1. - e.x) * pw, min(e.y, 1. - e.y) * 1.7), g = texture2D(uNoise, vec2(w.x * 1.9 + id * 3.1, w.z * .16 + id)).b, big = texture2D(uNoise, w.xz * .055).r, wear = smoothstep(1.1, .2, abs(w.x)); float cut = smoothstep(.0006, .0032, seam); h = (cut * .9 + g * .22) * .0011; col *= (.62 + .62 * id) * (.72 + .5 * g) * mix(.35, 1., cut); rough = clamp(.17 + .24 * big * big + .10 * wear + (1. - cut) * .4, .08, .9); }
      else if (kind == 2) { float pw = .19, c = floor(w.z / pw), id = fract(sin(c * 51.7) * 7331.5), e = fract(w.z / pw), seam = min(e, 1. - e) * pw; float g = texture2D(uNoise, vec2(w.x * .2 + id, w.z * 2.2)).b, sc = smoothstep(.60, .86, texture2D(uNoise, w.xz * vec2(.9, 1.6) + id).a); float cut = smoothstep(.0008, .0042, seam); h = (cut + g * .2 + sc * .15) * .0013; col = col * (.72 + .5 * id) * (.75 + .5 * g) * mix(.3, 1., cut) + sc * .035; rough = clamp(rough + .2 * sc - .08 * id, .2, .95); }
      else if (kind == 3) { float g = texture2D(uNoise, q * 1.7).g, r = texture2D(uNoise, q * .21).r; h = (g * .7 + r) * .0007; col *= .86 + .28 * r; }
      else if (kind == 4) { float id = fract(sin(floor(w.z / .105) * 33.1) * 917.3), g = texture2D(uNoise, vec2(q.x * 3. + id * 7., w.y * .22 + id)).b; h = g * .0007; col *= (.6 + .7 * id) * (.65 + .65 * g); rough = clamp(rough + .2 * (g - .5), .25, .9); }
      else if (kind == 5 || kind == 9) { float g = texture2D(uNoise, q * 5.5).g, r = texture2D(uNoise, q * .4).r; h = g * .0009; col *= .74 + .5 * g * r * 1.6; }
      else if (kind == 6) { float g = texture2D(uNoise, vec2(w.x * 3., w.y * .25)).b; h = g * .0009; col *= .6 + .8 * g; }
      else if (kind == 7) { float g = texture2D(uNoise, q * 6.).g; h = g * .00025; rough = clamp(rough + .22 * (texture2D(uNoise, q * .9).r - .5), .2, .9); }
      else if (kind == 8) { float g = texture2D(uNoise, vec2(q.x * .4, q.y * 9.)).b; h = g * .00018; rough = clamp(rough + .25 * (g - .5), .08, .8); }
    }
    vec3 bump(vec3 w, vec3 n, float h, float amount) { vec3 dx = dFdx(w), dy = dFdy(w), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - amount * g); }
    /* what a shiny surface sees: the LCD picture and the lamps on the ceiling */
    vec3 mirror(vec3 w, vec3 R, float rough) {
      vec3 o = uFill * (.5 + .5 * R.y);
      if (R.z < -.02) { float t = (LCDZ - w.z) / R.z; vec2 p = (w + R * t).xy - vec2(0., ${LCDY}); float b = .03 + rough * rough * t * 1.1; vec2 e = smoothstep(vec2(${(LCDW / 2).toFixed(3)}, ${(LCDH / 2).toFixed(4)}) + b, vec2(${(LCDW / 2).toFixed(3)}, ${(LCDH / 2).toFixed(4)}) - b, abs(p)); o += textureLod(uLcd, clamp(p / vec2(${LCDW}, ${LCDH}) + .5, .02, .98), clamp(log2(1. + rough * rough * t * 130.), 0., 7.)).rgb * uLcdGain * e.x * e.y; }
      if (R.y > .02) { float t = (TOP - w.y) / R.y; vec3 p = w + R * t; float b = .02 + rough * rough * t * .9; for (int i = 0; i < 4; i++) { float a = smoothstep(.16 + b, .16 - b, abs(p.z - rowz(i))) * .32 / (.32 + b); float x = abs(fract((p.x + 5.) / 2.5) - .5) * 2.5; o += uLampCol * rows(i) * 5. * a * smoothstep(.71 + b, .71 - b, x) * step(abs(p.x), 5.); } }
      return o;
    }`;
  const VERT = `
    attribute vec3 aCol; attribute vec4 aSurf;
    #ifdef BAKED
    attribute vec3 aL1, aL2;
    #endif
    #ifdef USE_INSTANCING
    attribute vec4 iTint;
    #endif
    varying vec3 vW, vN, vCol, vL1, vL2; varying vec4 vS, vT; uniform float uTime, uSway, uBpm;
    void main() {
      vec4 p = vec4(position, 1.); vec3 n = normal; vT = vec4(1.); vL1 = vec3(0.); vL2 = vec3(0., 0., 1.);
      #ifdef BAKED
      vL1 = aL1; vL2 = aL2;
      #endif
      #ifdef PEOPLE
      { float b = uTime * uBpm / 60. * 3.14159, k = max(0., p.y - .5), s = iTint.w * 6.2832; p.x += k * k * uSway * .11 * sin(b + step(.5, iTint.w) * .4 + s * .12); p.y += k * uSway * .028 * abs(sin(b * 2. * .5 + s * .1)); p.z += k * k * .012 * sin(uTime * .6 + s); }
      #endif
      #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n; vT = iTint;
      #endif
      vW = p.xyz; vN = normalize(n); vCol = aCol * aCol; vS = aSurf; gl_Position = projectionMatrix * viewMatrix * p;
    }`;
  const FRAG = COMMON + SURFACE + `
    varying vec3 vW, vN, vCol, vL1, vL2; varying vec4 vS, vT; uniform vec3 uGlow[12];
    #ifdef CREW
    #define vCrew (vT.rgb * 5.)
    #endif
    /* what the team's own screens show: lines and small bars that move a little */
    vec3 ui(vec3 c) { if (uLevel < 2) return c; vec2 p = vec2(vW.x * 34., (vW.y * .7 - vW.z) * 34.), g = floor(p * vec2(1., 2.)), e = fract(p * vec2(1., 2.)); float r = fract(sin(dot(g.yy, vec2(12.98, 78.2))) * 4375.5), on = step(.22, e.y) * step(e.y, .74) * step(fract(p.x * .083 + r), .35 + .5 * r), b = step(.5, fract(p.x * 1.5)) * step(fract(p.y * .25), .3 + .3 * sin(floor(p.x * 1.5) * 1.7 + uTime * 5.)); return c * (.20 + 1.5 * mix(on, b, step(.62, fract(p.y * .13)))); }
    float ggx(float nh, float nv, float nl, float a) { a = max(a, .035); float a2 = a * a, d = nh * nh * (a2 - 1.) + 1., k = (a + 1.) * (a + 1.) / 8.; return a2 / (3.14159 * d * d) * .25 / ((nv * (1. - k) + k) * (nl * (1. - k) + k) + 1e-4); }
    void main() {
      vec3 V = normalize(uCam - vW), n = normalize(vN); if (dot(n, V) < 0. && vS.z > 5.5 && vS.z < 6.5) n = -n; int kind = int(vS.z + .5), glow = int(vS.w + .5); vec3 col = vCol; float rough = vS.x, metal = vS.y, h;
      if (glow > 0) {
        vec3 c = glow == 11 ? texture2D(uLcd, vec2(vW.x / ${LCDW} + .5, (vW.y - ${LCDY}) / ${LCDH} + .5)).rgb * uLcdGain : glow == 10 ? vT.rgb : glow == 9 ? (vW.y < .766 ? col * 1.5 : ui(col)) : uGlow[glow] * (glow <= 4 ? vec3(1.) : col);
        if (uLevel < 3) c = min(c, vec3(1.)); if (glow != 10 || dot(c, vec3(1.)) > .06) { gl_FragColor = vec4(c, 1.); return; } col = vec3(.02);
      }
      #ifdef PEOPLE
      if (kind == 5) col = vT.rgb; else if (kind == 9)
      #ifdef CREW
      col = vT.rgb * 1.5;
      #else
      col = vT.gbr * .8 + .03;
      #endif
      #endif
      if (uLevel < 3) {                                     /* flat light: levels 0 to 2 */
        if (uLevel == 2) { surface(kind, vW, n, col, rough, h); n = bump(vW, n, h, 1.); }
        gl_FragColor = vec4((col * 1.6 + .03) * (.45 + .4 * max(0., dot(n, normalize(vec3(.35, .8, .5)))) + .15 * n.y), 1.); return;
      }
      surface(kind, vW, n, col, rough, h); vec3 g0 = n; n = bump(vW, n, h, 1.); if (dot(n, V) < .02) n = g0;
      float nv = clamp(dot(n, V), .02, 1.), ao = 1.; vec3 amb = vec3(0.);
      #ifdef BAKED
      vec3 a = vL1 * vL1; vec2 b = vL2.xy * vL2.xy; ao = vL2.z; amb = uLampCol * (a.x * uZ.x + a.y * uZ.y + a.z * uZ.z + b.x * uZ.w) * 3. + uLcdCol * b.y * 1.15;
      #else
      for (int i = 0; i < 4; i++) { vec3 d = vec3(clamp(vW.x, -4.4, 4.4), TOP, rowz(i)) - vW; float r2 = dot(d, d); amb += uLampCol * rows(i) * (.28 + .72 * max(0., dot(n, d) / sqrt(r2))) * 5.6 / (r2 + 4.); }
      { vec3 d = vec3(clamp(vW.x, -1.8, 1.8), clamp(vW.y, 1.45, 3.4), LCDZ) - vW; float r2 = dot(d, d), r = sqrt(r2); d /= r; amb += uLcdCol * max(0., -d.z) * (.06 + .94 * max(0., dot(n, d))) * 3.4 / (r2 + 2.6); }
      amb += uGlow[5] * smoothstep(-.5, 1.5, vW.z) * (.030 + .075 * pow(clamp(n.x * sign(vW.x), 0., 1.), 1.5) * smoothstep(1., 5., abs(vW.x)) + .035 * abs(n.x));
      ao = mix(.45, 1., smoothstep(0., .9, vW.y - (vW.z < 0. ? ${DECK} : 0.)));
      #endif
      amb += uFill * ao * (.6 + .4 * n.y); amb += uWash * smoothstep(.9, -.6, vW.z) * (.30 + .70 * clamp(dot(n, vec3(0., .64, .77)), 0., 1.)) * mix(ao, 1., .3) * (.55 + .45 * smoothstep(4.4, 1., vW.y));
      #ifdef BAKED
      { float side = 5.2 - abs(vW.x), k = abs(fract((vW.z - 11.685) / 1.53 + .5) - .5) * 1.53, hgt = smoothstep(1.15, 1.75, vW.y) * smoothstep(4.5, 3.7, vW.y); if (vW.z > .2) amb += uGlow[5] * (hgt * smoothstep(.12, .0, side) * .010 / (k * k + .035) * (.3 + .7 * abs(n.x)) + .050 * exp(-side * .8) * (.35 + .65 * ao)); }
      #endif
      vec3 F0 = mix(vec3(.04), col, metal), dif = col * (1. - metal), F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.), spec = vec3(0.), sum = vec3(0.);
      for (int i = 0; i < ${MAXH}; i++) { if (i >= uHeads) break;
        vec3 L = uHP[i] - vW; float r2 = dot(L, L); L /= sqrt(r2); float c = -dot(L, uHD[i]), s = smoothstep(uHK[i].x, uHK[i].y, c), nl = dot(n, L);
        if (s > 0. && nl > 0.) { vec4 q = uHM[i] * vec4(vW + g0 * .018, 1.); q.xyz /= q.w; float sh = 1.; if (i < uShadows) { sh = 0.; float an = ign(gl_FragCoord.xy) * 6.2832; for (int k = 0; k < 6; k++) { float ra = .0065 * sqrt((float(k) + .5) / 6.); an += 2.39996; sh += shadowAt(i, vec3(q.xy + ra * vec2(cos(an), sin(an)), q.z), .0004); } sh /= 6.; }
          vec3 E = uHC[i] * s * sh * gobo(int(uHK[i].z + .5), q.xy * 1.04, uHK[i].w, .05) / r2; sum += E * nl; vec3 hv = normalize(L + V); spec += E * nl * ggx(clamp(dot(n, hv), 0., 1.), nv, nl, rough * rough) * (F0 + (1. - F0) * pow(1. - max(0., dot(V, hv)), 5.)) * 3.14159; }
        vec3 B = uHit[i] - vW; float b2 = dot(B, B); B /= sqrt(b2); sum += uHB[i] * max(0., dot(n, B) * .8 + .2) * max(.10, -B.y) / (b2 + .6) * mix(ao, 1., .45);       /* light that bounces off the lit spot */
      }
      vec3 o = dif * (amb * mix(ao, 1., .35) + sum);
      if (kind == 6) o *= .75 + 1.6 * pow(1. - nv, 2.);
      if (!(kind == 1 && uLevel >= 6)) o += mirror(vW, reflect(-V, n), rough) * F * mix(ao, 1., .3); o += spec;
      #ifdef PEOPLE
      { vec3 d = vec3(0., 2.4, LCDZ) - vW; float r = length(d), e = pow(1. - nv, 2.4) * (.30 + .70 * clamp(n.y + .35, 0., 1.)); o += (uLcdCol * 1.2 / (r * .35 + .6) + uFill * 2.) * e * max(0., dot(-V, d / r)) * .26;
        #ifdef CREW
        o += vCrew * e * .55;
        #endif
      }
      #endif
      gl_FragColor = vec4(o, 1.);
    }`;
  const DEPTHF = 'void main() { gl_FragColor = vec4(1.); }';
  const FULLV = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';

  /* haze: walk along the view line inside each beam; low fog on the stage */
  const HAZE = COMMON + `
    varying vec2 vU; uniform sampler2D uDepth; uniform vec3 uGlow5; uniform mat4 uInv; uniform float uFog, uHazeAmount; uniform int uSteps; uniform vec2 uRes;
    bool cone(vec3 ro, vec3 rd, vec3 A, vec3 D, float k, out float a, out float b) {
      vec3 co = ro - A; float dv = dot(rd, D), dc = dot(co, D), k2 = k * k, qa = dv * dv - k2, qb = 2. * (dv * dc - k2 * dot(rd, co)), qc = dc * dc - k2 * dot(co, co), d = qb * qb - 4. * qa * qc; if (d < 0.) return false; d = sqrt(d); float x = (-qb - d) / (2. * qa), y = (-qb + d) / (2. * qa); if (x > y) { float t = x; x = y; y = t; } bool px = dc + dv * x > 0., py = dc + dv * y > 0.;
      if (qa < 0.) { if (!px || !py) return false; a = x; b = y; return true; }
      if (dv > 0.) { a = py ? (px ? x : y) : 1e4; b = 1e4; return py; } a = -1e4; b = px ? (py ? y : x) : -1e4; return px;
    }
    float puff(vec3 p) { return texture2D(uNoise, p.xy * vec2(.085, .11) + p.z * .037 + uTime * vec2(.006, .002)).r * .6 + texture2D(uNoise, p.zy * vec2(.16, .23) - uTime * vec2(.009, -.004)).r * .75; }
    float around(vec3 P, vec3 o, vec3 d, float D) { vec3 q = o - P; float b = dot(d, q), s = 1. / sqrt(max(dot(q, q) - b * b, .05)); return s * (atan((D + b) * s) - atan(b * s)); }
    void main() {
      float z = texture2D(uDepth, vU).r; vec4 w = uInv * vec4(vU * 2. - 1., z * 2. - 1., 1.); w.xyz /= w.w; vec3 rd = w.xyz - uCam; float D = length(rd); rd /= D; D = min(D, 26.); float j = ign(floor(vU * uRes)); vec3 sum = vec3(0.); float T = 1.;
      for (int i = 0; i < ${MAXH}; i++) { if (i >= uHeads) break; if (dot(uHC[i], vec3(1.)) < .01) continue; float a, b; if (!cone(uCam, rd, uHP[i], uHD[i], uHK[i].x, a, b)) continue; a = max(a, 0.); b = min(b, D); if (b <= a) continue; b = min(b, a + 15.);
        float dt = (b - a) / float(uSteps), g = .62, ct = dot(rd, uHD[i]), ph = .0796 * (1. - g * g) / pow(1. + g * g + 2. * g * ct, 1.5) + .028; vec3 acc = vec3(0.);
        for (int s = 0; s < 32; s++) { if (s >= uSteps) break; vec3 p = uCam + rd * (a + (float(s) + j) * dt), q = p - uHP[i]; float r = length(q), c = dot(q / r, uHD[i]), e = smoothstep(uHK[i].x, mix(uHK[i].x, uHK[i].y, 1.6), c); if (e <= 0. || p.y < 0.) continue; vec4 m = uHM[i] * vec4(p, 1.); m.xyz /= m.w; float k = e * gobo(int(uHK[i].z + .5), m.xy * 1.04, uHK[i].w, .10) * (uSteps > 10 ? shadowAt(i, m.xyz, .0003) : 1.); acc += k * (.35 + puff(p)) / (r * r + .10) * exp(-r * .05); }
        sum += acc * dt * uHC[i] * ph * uHazeAmount * .34;
      }
      sum += (uLcdCol * (around(vec3(-.9, 2.42, -2.7), uCam, rd, D) + around(vec3(.9, 2.42, -2.7), uCam, rd, D)) * .0070 + (uFill * .85 + uGlow5 * .0009 + uLampCol * dot(uZ, vec4(.06))) * (1. - exp(-D * .055))) * uHazeAmount; for (int i = 0; i < ${MAXH}; i++) { if (i >= uHeads) break; sum += uHB[i] * around(uHit[i] + vec3(0., .5, 0.), uCam, rd, D) * .0105 * uHazeAmount; } T = mix(1., exp(-D * .016), uHazeAmount);
      if (uLevel >= 5 && uFog > .01) {                     /* fog that lies on the stage and spills over the edge */
        float y0 = 0., y1 = 1.45, a = 0., b = D; if (abs(rd.y) > 1e-4) { float p = (y0 - uCam.y) / rd.y, q = (y1 - uCam.y) / rd.y; a = max(a, min(p, q)); b = min(b, max(p, q)); } if (abs(rd.z) > 1e-4) { float p = (-3.5 - uCam.z) / rd.z, q = (2.6 - uCam.z) / rd.z; a = max(a, min(p, q)); b = min(b, max(p, q)); } int n = uSteps > 10 ? 18 : 9;
        if (b > a) { float dt = (b - a) / float(n); for (int s = 0; s < 18; s++) { if (s >= n) break; vec3 p = uCam + rd * (a + (float(s) + j) * dt); float base = p.z < .45 ? ${DECK} : 0., hgt = p.y - base; if (hgt < 0. || abs(p.x) > 5.1) continue; vec3 q = p + vec3(uTime * .09, 0., uTime * .05); float nz = texture2D(uNoise, q.xz * .11 + q.y * .06).r * .62 + texture2D(uNoise, q.xz * .33 - vec2(uTime * .012, 0.) + q.y * .16).r * .38, d = uFog * smoothstep(.42 + hgt * .55, .78 + hgt * .55, nz) * exp(-hgt * 2.4) * smoothstep(2.6, .7, p.z) * 2.4;
            if (d < .002) continue; vec3 L = uLcdCol * .20 + uFill * 2.4 + uLampCol * dot(uZ, vec4(.25)) * .25; for (int i = 0; i < ${MAXH}; i++) { if (i >= uHeads) break; vec3 e = p - uHP[i]; float r2 = dot(e, e), c = dot(e, uHD[i]) / sqrt(r2); L += uHC[i] * (smoothstep(uHK[i].x, uHK[i].y, c) * .030 / r2); vec3 hb = p - uHit[i]; L += uHB[i] * .035 / (dot(hb, hb) + .35); }
            float o = 1. - exp(-d * dt); sum += T * o * L; T *= 1. - o; } }
      }
      gl_FragColor = vec4(sum, T);
    }`;
  /* puts haze over the picture, lets the floor mirror the room, and blurs along the camera's own movement */
  const MIX = COMMON + SURFACE + `
    varying vec2 vU; uniform sampler2D uScene, uDepth, uHaze; uniform mat4 uInv, uVP, uWasVP; uniform vec2 uRes, uHazePx; uniform float uBlur; uniform int uRay;
    vec3 at(vec2 u) { float z = texture2D(uDepth, u).r; vec4 w = uInv * vec4(u * 2. - 1., z * 2. - 1., 1.); return w.xyz / w.w; }
    float far(vec2 u) { return 4. / (40. - texture2D(uDepth, u).r * 39.9); }
    vec4 hz(vec2 u) { float d = far(u), w, a = 0.; vec4 s = vec4(0.); vec2 b = (floor(u / uHazePx - .5) + .5) * uHazePx; for (int i = 0; i < 16; i++) { vec2 q = b + uHazePx * vec2(float(i - (i / 4) * 4) - 1., float(i / 4) - 1.), o = (q - u) / uHazePx; w = exp(-dot(o, o) * .55) / (.012 + abs(far(q) - d) / d); s += texture2D(uHaze, q) * w; a += w; } return s / a; }
    void main() {
      vec3 c = texture2D(uScene, vU).rgb, w = at(vU);
      if (uBlur > 0.) { vec4 q = uWasVP * vec4(w, 1.); vec2 v = (vU - (q.xy / q.w * .5 + .5)) * uBlur; float l = length(v); if (l > .0009) { v *= min(1., .03 / l); c = vec3(0.); float j = ign(gl_FragCoord.xy); for (int i = 0; i < 10; i++) c += texture2D(uScene, vU - v * ((float(i) + j) / 10. - .5)).rgb; c *= .1; } }
      if (uLevel >= 6 && abs(w.y) < .012 && texture2D(uDepth, vU).r < .99999) {
        vec3 col = vec3(1.), V = normalize(uCam - w), n = vec3(0., 1., 0.); float rough = .3, h; surface(1, w, n, col, rough, h); vec2 e = vec2(.012, 0.); float hx, hz2, r0 = rough; vec3 cc = vec3(1.); surface(1, w + e.xyy, n, cc, r0, hx); surface(1, w + e.yyx, n, cc, r0, hz2); n = normalize(vec3((h - hx) / .012 * .5, 1., (h - hz2) / .012 * .5));
        float j = ign(gl_FragCoord.xy), j2 = ign(gl_FragCoord.yx + 17.3); vec3 R = normalize(reflect(-V, n)); float F = .035 + .965 * pow(1. - max(0., dot(n, V)), 5.) * (1. - rough * .55); vec3 m = mirror(w, R, rough); float t = .12, hit = 0.; vec2 hu = vU;
        for (int i = 0; i < 40; i++) { if (i >= uRay) break; vec3 p = w + R * t; vec4 q = uVP * vec4(p, 1.); if (q.w <= 0.) break; vec2 u = q.xy / q.w * .5 + .5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) break; vec3 s = at(u); float dp = distance(p, uCam) - distance(s, uCam); if (dp > .01 && dp < .16 + t * .20) { hit = 1.; hu = u; break; } t *= uRay > 24 ? 1.145 : 1.27; t += .025; }
        if (hit > .5) { vec2 ed = smoothstep(vec2(0.), vec2(.08), hu) * smoothstep(vec2(0.), vec2(.08), 1. - hu); float bl = clamp(t * (.004 + .020 * rough), .0012, .016), an = (j2 - .5) * .7; vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { an += 2.39996; float ra = bl * sqrt((float(i) + .5) / 9.); s += min(texture2D(uScene, clamp(hu + ra * vec2(cos(an) * .55, sin(an) * 1.7), vec2(.002), vec2(.998))).rgb, vec3(4.)); } m = mix(m, s / 9., ed.x * ed.y); }
        c += min(m, vec3(9.)) * F * 1.35;
      }
      if (uLevel >= 4) { vec4 f = hz(vU); c = c * f.a + f.rgb; }
      gl_FragColor = vec4(c, 1.);
    }`;
  const DOWN = 'precision highp float; varying vec2 vU; uniform sampler2D t; uniform vec2 d; uniform float cut; vec3 q(float x, float y) { vec3 c = min(texture2D(t, vU + vec2(x, y) * d).rgb, vec3(14.)); float l = max(c.r, max(c.g, c.b)); return c * (cut > 0. ? max(0., l - cut) / max(l, 1e-4) : 1.); } void main() { gl_FragColor = vec4(q(0., 0.) * .2 + (q(-1., -1.) + q(1., -1.) + q(-1., 1.) + q(1., 1.)) * .125 + (q(-2., 0.) + q(2., 0.) + q(0., -2.) + q(0., 2.)) * .075, 1.); }';
  const UP = 'precision highp float; varying vec2 vU; uniform sampler2D t, b; uniform vec2 d; uniform float k; vec3 q(float x, float y) { return texture2D(t, vU + vec2(x, y) * d).rgb; } void main() { gl_FragColor = vec4(texture2D(b, vU).rgb + k * (q(0., 0.) * 4. + (q(-1., 0.) + q(1., 0.) + q(0., -1.) + q(0., 1.)) * 2. + q(-1., -1.) + q(1., -1.) + q(-1., 1.) + q(1., 1.)) / 16., 1.); }';
  /* the last pass: exposure, film curve, teal in the shadows and amber in the lights, soft corners, fine grain */
  const FILM = 'precision highp float; varying vec2 vU; uniform sampler2D t, g; uniform float uTime, uExpo; uniform int uLevel; vec3 aces(vec3 x) { x = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * x, 0., 1.); } void main() { vec2 q = vU - .5; vec3 c; if (uLevel >= 9) { vec2 f = q * dot(q, q) * .012; c = vec3(texture2D(t, vU + f).r, texture2D(t, vU).g, texture2D(t, vU - f).b) + texture2D(g, vU).rgb * .085; } else c = texture2D(t, vU).rgb; if (uLevel >= 3) c = aces(c * uExpo); if (uLevel >= 9) { float l = dot(c, vec3(.2126, .7152, .0722)); c += (vec3(-.012, .010, .020) * (1. - smoothstep(0., .38, l)) + vec3(.020, .006, -.020) * smoothstep(.45, 1., l)); c = mix(vec3(l), c, .97); c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .22); c *= 1. - .42 * smoothstep(.28, .86, length(q * vec2(1., .92))); } c = pow(max(c, 0.), vec3(1. / 2.2)); if (uLevel >= 9) c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022; gl_FragColor = vec4(c, 1.); }';
  const DUSTV = `attribute vec4 aS; uniform float uTime, uPx; uniform int uHeads; uniform vec3 uHP[${MAXH}], uHD[${MAXH}], uHC[${MAXH}], uLcdCol; uniform vec4 uHK[${MAXH}]; varying vec3 vC; void main() { vec3 p = vec3((aS.x - .5) * 9.6, .1 + fract(aS.y + uTime * .006 * (aS.w - .4)) * 4.2, -3. + fract(aS.z + uTime * .004) * 13.); p += .22 * sin(uTime * .23 * (1. + aS.w) + aS.xyz * 40.); vC = uLcdCol * .012; for (int i = 0; i < ${MAXH}; i++) { if (i >= uHeads) break; vec3 e = p - uHP[i]; float r2 = dot(e, e), c = dot(e, uHD[i]) / sqrt(r2); vC += uHC[i] * smoothstep(uHK[i].x, uHK[i].y, c) * .018 / r2; } vC *= .4 + .6 * sin(uTime * (1. + 3. * aS.w) + aS.x * 90.); vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * (.35 + aS.w) / -m.z, 1., 9.); }`;
  const DUSTF = 'precision mediump float; varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(max(vC, 0.) * pow(max(0., 1. - d), 1.6), 1.); }';
  /* confetti: each piece is written once; its age moves it */
  const CONFV = `attribute vec4 aS, aR; uniform float uTime, uParty; uniform int uHeads; uniform vec3 uHP[${MAXH}], uHD[${MAXH}], uHC[${MAXH}], uLcdCol, uFill, uLampCol; uniform vec4 uHK[${MAXH}], uZ; varying vec3 vC; void main() { float life = 6.5, age = mod(uTime + aS.w * life, life), side = aS.x < .5 ? -1. : 1.; vec3 v = vec3(-side * (1.2 + 3.4 * aR.x), 7.2 + 4. * aR.y, .6 + 3.2 * aR.z - 1.2), p = vec3(side * 3.9, .8, -.4); float drag = (1. - exp(-age * 1.9)) / 1.9; p += v * drag; p.y -= 1.35 * age * age / (1. + age * .55); p += .22 * vec3(sin(age * 3. + aR.x * 30.), 0., cos(age * 2.6 + aR.y * 30.)); float a = age * (4. + 7. * aR.w) + aR.x * 20., b = age * (3. + 5. * aR.y); vec3 n = normalize(vec3(sin(a) * cos(b), cos(a), sin(a) * sin(b))), t = normalize(cross(n, vec3(.3, .2, 1.))), u = cross(n, t); p += (t * position.x * .040 + u * position.y * .022); float k = step(.02, p.y) * uParty; vec3 L = uLcdCol * .7 + uFill * 12. + uLampCol * dot(uZ, vec4(.3)) + .16; for (int i = 0; i < ${MAXH}; i++) { if (i >= uHeads) break; vec3 e = p - uHP[i]; float r2 = dot(e, e), c = dot(e, uHD[i]) / sqrt(r2); L += uHC[i] * smoothstep(uHK[i].x, uHK[i].y, c) * .05 / r2; } vec3 h = .55 + .45 * cos(6.2832 * (vec3(0., .33, .67) + floor(aR.z * 6.) / 6.)); vC = h * L * (.35 + .65 * abs(n.y)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.) * k + vec4(0., 0., 2. * (1. - k), 1. - k); }`;
  const CONFF = 'precision mediump float; varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }';

  /* ================= building ================= */
  const KIND = { floor: 1, planks: 2, wall: 3, ceiling: 3, slat: 4, panel: 5, cloth: 5, seat: 5, scarf: 9, curtain: 6, skirt: 5, black: 7, dark: 7, beam: 7, rubber: 7, white: 7, alu: 8, steel: 8, chrome: 8 };
  const GLOW = { line: 5, lamp1: 1, lamp2: 2, lamp3: 3, lamp4: 4, edge: 5, aisle: 6, exit: 7, exitw: 7, show: 8, stationA: 9, stationB: 9, stationC: 9, stationD: 9, lens: 10, screen: 11 };
  /* the file keeps changes instead of values, so it is small; this puts the values back */
  function open(o) {
    const n = o.p.length / 3, p = o.p, l = o.l, m = [], i = o.i, nor = new Array(n * 3); for (let k = 3; k < p.length; k++) p[k] += p[k - 3]; if (l) for (let k = 6; k < l.length; k++) l[k] += l[k - 6];
    for (let k = 0; k < n; k++) { let x = Math.floor(o.n[k] / 100) / 49.5 - 1, y = o.n[k] % 100 / 49.5 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const q = x; x = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(q)) * (y >= 0 ? 1 : -1); } const s = 100 / Math.hypot(x, y, z); nor[k * 3] = x * s; nor[k * 3 + 1] = y * s; nor[k * 3 + 2] = z * s; }
    let top = 0; for (let k = 0; k < i.length; k++) { i[k] = top - i[k]; if (i[k] === top) top++; } if (o.m) for (let k = 0; k < o.m.length; k += 2) for (let q = 0; q < o.m[k + 1]; q++) m.push(o.m[k]); return { mats: o.mats, p, n: nor, i, l, m: o.m ? m : null };
  }
  function shape(o, file) {
    if (file.small) o = open(o);
    const n = o.p.length / 3, g = new THREE.BufferGeometry(), col = new Uint8Array(n * 3), sf = new Uint8Array(n * 4), u8 = (a, k, norm) => new THREE.BufferAttribute(a, k, norm);
    const pos = new Float32Array(o.p.length), nor = new Int8Array(o.n.length); for (let i = 0; i < pos.length; i++) { pos[i] = o.p[i] / file.unit; nor[i] = clamp(Math.round(o.n[i] * 1.27), -127, 127); }
    for (let i = 0; i < n; i++) { const name = o.mats[o.m ? o.m[i] : 0], m = file.mats[name]; for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.round(Math.sqrt(m[k]) * 255); sf[i * 4] = m[3] * 255; sf[i * 4 + 1] = m[4] * 255; sf[i * 4 + 2] = KIND[name] || 0; sf[i * 4 + 3] = GLOW[name] || 0; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', u8(nor, 3, true)); g.setAttribute('aCol', u8(col, 3, true)); const s2 = new Float32Array(n * 4); for (let i = 0; i < n; i++) { s2[i * 4] = sf[i * 4] / 255; s2[i * 4 + 1] = sf[i * 4 + 1] / 255; s2[i * 4 + 2] = sf[i * 4 + 2]; s2[i * 4 + 3] = sf[i * 4 + 3]; } g.setAttribute('aSurf', new THREE.BufferAttribute(s2, 4));
    if (o.l) { const a = new Uint8Array(n * 3), b = new Uint8Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { a[i * 3 + k] = o.l[i * 6 + k]; b[i * 3 + k] = o.l[i * 6 + 3 + k]; } g.setAttribute('aL1', u8(a, 3, true)); g.setAttribute('aL2', u8(b, 3, true)); }
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(o.i), 1) : new THREE.BufferAttribute(new Uint16Array(o.i), 1)); return g;
  }
  /* the noise all surfaces share. Fixed numbers, so it is the same every time */
  function noise() {
    const n = 256, d = new Uint8Array(n * n * 4), grid = (s, seed) => { const v = []; for (let i = 0; i < s * s; i++) v.push(rnd(i + seed * 977)); return (x, y) => { x = (x % s + s) % s; y = (y % s + s) % s; const a = Math.floor(x), b = Math.floor(y), u = x - a, w = y - b, su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w), g = (i, j) => v[(j % s) * s + i % s]; return mixn(mixn(g(a, b), g(a + 1, b), su), mixn(g(a, b + 1), g(a + 1, b + 1), su), sw); }; };
    const a = [4, 8, 16, 32, 64].map((s, i) => grid(s, i + 1)), b = [64, 128].map((s, i) => grid(s, i + 11)), c = grid(128, 21), e = grid(8, 22), sc = grid(32, 31);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, u = x / n, v = y / n; let s = 0, k = 0.5; a.forEach((g, q) => { const r = [4, 8, 16, 32, 64][q]; s += g(u * r, v * r) * k; k *= 0.5; }); d[i] = clamp((s - 0.2) * 1.55, 0, 1) * 255; d[i + 1] = (b[0](u * 64, v * 64) * 0.5 + b[1](u * 128, v * 128) * 0.5) * 255; d[i + 2] = clamp(c(u * 128 + e(u * 8, v * 8) * 3, v * 5) * 0.65 + e(u * 8, v * 4) * 0.45, 0, 1) * 255; const l = Math.abs(Math.sin((u + sc(u * 32, v * 32) * 0.03) * TAU * 9)) * sc(u * 32, v * 4 + 3); d[i + 3] = clamp(l, 0, 1) * 255; }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  const M4 = (x, y, z, ry, s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(s || 1, s || 1, s || 1));
  function many(name, geo, list, mat, layer) {               /* one drawing order for all copies of a part */
    const m = new THREE.InstancedMesh(geo.clone(), mat, Math.max(1, list.length)); m.count = list.length; const t = new Float32Array(Math.max(1, list.length) * 4); list.forEach((q, i) => { m.setMatrixAt(i, q[0]); t.set(q[1] || [0, 0, 0, 0], i * 4); }); m.geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(t, 4)); m.frustumCulled = false; if (layer) m.layers.enable(layer); scene.add(m); parts[name] = m; return m;
  }

  H.start = async bytes => {
    if (!root.THREE || !bytes) return false;
    try {
      const file = JSON.parse(new TextDecoder().decode(bytes)); small = innerWidth < 760 || /Mobi|Android|iPhone/i.test(navigator.userAgent); cv = document.createElement('canvas'); cv.className = 'cv3d';
      gl = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.autoClear = false; gl.info.autoReset = false; if (!gl.getContext().getExtension('EXT_color_buffer_float') && !gl.getContext().getExtension('EXT_color_buffer_half_float')) throw new Error('old graphics');
      lcdCv = document.createElement('canvas'); lcdCv.width = small ? 512 : 640; lcdCv.height = small ? 288 : 360; lcdCtx = lcdCv.getContext('2d'); lcdTex = new THREE.CanvasTexture(lcdCv); lcdTex.generateMipmaps = true; lcdTex.minFilter = THREE.LinearMipmapLinearFilter; lcdTex.colorSpace = THREE.SRGBColorSpace; lcdTex.anisotropy = 4;
      const v3 = n => Array.from({ length: n }, () => new THREE.Vector3()), v4 = n => Array.from({ length: n }, () => new THREE.Vector4(0.9, 0.95, 0, 0));
      U = { uNoise: f(noise()), uLcd: f(lcdTex), uShadow: f(null), uTime: f(0), uLcdGain: f(1), uLevel: f(9), uHeads: f(0), uShadows: f(0), uZ: f(new THREE.Vector4()), uLampCol: f(new THREE.Vector3(1, 0.83, 0.63)), uLcdCol: f(new THREE.Vector3()), uFill: f(new THREE.Vector3(0.006, 0.013, 0.017)), uWash: f(new THREE.Vector3()), uCam: f(new THREE.Vector3()), uHP: f(v3(MAXH)), uHD: f(v3(MAXH)), uHC: f(v3(MAXH)), uHit: f(v3(MAXH)), uHB: f(v3(MAXH)), uHK: f(v4(MAXH)), uHM: f(Array.from({ length: MAXH }, () => new THREE.Matrix4())), uGlow: f(v3(12)), uSway: f(0), uBpm: f(90), uPx: f(40), uParty: f(0) };
      const mat = (defs, side) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, defines: defs || {}, side: side || THREE.FrontSide });
      const solid = mat(), people = mat({ PEOPLE: 1 }), crew = mat({ PEOPLE: 1, CREW: 1 }), room = mat({ BAKED: 1 }, THREE.DoubleSide); P.depth = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: DEPTHF, side: THREE.DoubleSide }); scene = new THREE.Scene(); const G = {}; for (const n in file.parts) G[n] = shape(file.parts[n], file);
      const hall = new THREE.Mesh(G.hall, room), scr = new THREE.Mesh(G.screen, mat()); hall.frustumCulled = scr.frustumCulled = false; scene.add(hall, scr); parts.hall = hall; parts.screen = scr;
      many('head_base', G.head_base, Array(MAXH).fill([M4(0, -9, 0)]), solid); many('head_yoke', G.head_yoke, Array(MAXH).fill([M4(0, -9, 0)]), solid); many('head_lamp', G.head_lamp, Array(MAXH).fill([M4(0, -9, 0)]), solid);
      many('sub', G.sub, [-1, 1].map(s => [M4(s * 4.55, 0, 0.72, s * -0.244)]), solid, 1); many('top_box', G.top_box, [-1, 1].map(s => [M4(s * 4.55, 1.515, 0.72, s * -0.244)]), solid, 1); many('top_cone', G.top_cone, [-1, 1].map(s => [M4(s * 4.55, 1.515, 0.72, s * -0.244)]), solid); many('wedge', G.wedge, [-1, 1].map(s => [M4(s * 1.5, DECK, -0.35, Math.PI)]), solid, 1); many('mic', G.mic, Array(6).fill([M4(0, -9, 0)]), solid, 1); many('desk', G.desk, [[M4(0, 0, CREWZ - 0.75)]], solid); many('fan', G.fan, [[-2.5, 3.4], [2.5, 3.4], [-2.5, 6.4], [2.5, 6.4], [-2.5, 9.4], [2.5, 9.4]].map(([x, z]) => [M4(x, 4.22, z)]), solid);
      const seats = [], folk = { p_short: [], p_long: [], p_scarf: [], p_bun: [] }, kinds = ['p_short', 'p_long', 'p_scarf', 'p_short', 'p_long', 'p_bun']; let q = 0;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) { q++; const x = (c - 3.5) * 0.6 + (c > 3 ? 0.52 : -0.52), z = 2.6 + r * 0.92; seats.push([M4(x, 0, z, (rnd(q) - 0.5) * 0.1)]); if (rnd(q + 500) < 0.84) folk[kinds[Math.floor(rnd(q + 900) * kinds.length)]].push([M4(x, 0, z, (rnd(q + 1300) - 0.5) * 0.25, 0.94 + 0.1 * rnd(q + 1700)), [...WEAR[Math.floor(rnd(q + 2500) * WEAR.length)].map(v => v * (0.75 + 0.5 * rnd(q + 2700))), rnd(q + 2100)]]); }
      const team = [['c_short', [0.16, 0.08, 0.32]], ['c_scarf', [0.04, 0.12, 0.30]], ['c_long', [0.34, 0.15, 0.02]], ['c_short', [0.02, 0.22, 0.19]]]; team.forEach((t, i) => seats.push([M4((i - 1.5) * 0.96, 0, CREWZ)])); many('chair', G.chair, seats, solid);
      for (const n in folk) many(n, G[n], folk[n], people, 2); ['c_short', 'c_scarf', 'c_long'].forEach(n => many(n, G[n], team.map((t, i) => [t, i]).filter(([t]) => t[0] === n).map(([t, i]) => [M4((i - 1.5) * 0.96, 0, CREWZ), [...t[1], 0.2 + i * 0.13]]), crew));
      many('p_church', G.p_long, folk.p_scarf, people, 2); many('c_church', G.c_long, [[M4(-0.48, 0, CREWZ), [...team[1][1], 0.33]]], crew);      /* a church has other people than a public show */
      [['c_king', 1, [1.7, 0.86, 0.15]], ['c_kelip', 2, [1.9, 0.80, 0.09]], ['c_dj', 3, [0.10, 1.35, 1.15]]].forEach(([k, i, glow]) => { if (G[k]) many(k, G[k], [[M4((i - 1.5) * 0.96, 0, CREWZ), [...glow, 0.2 + i * 0.13]]], crew); });      /* the Monkey King at the LCD, Kelip at the lights, the DJ at the sound */
      H.crew = team.map((_, i) => new THREE.Vector3((i - 1.5) * 0.96, 1.46, CREWZ)); H.people = Object.keys(folk);
      const stars = [[0.62, 0.60, 0.56], [0.50, 0.34, 0.10], [0.42, 0.10, 0.14]]; ['s_scarf', 's_long', 's_short'].forEach((n, k) => many(n, G[n], [0, 1].map(j => [M4(0, -9, 0), [...stars[(k + j) % 3], 0.15 + 0.2 * k + 0.1 * j]]), people, 2));
      /* level 0: a plain block for every part */
      blocks = new THREE.Group(); const bm = new THREE.MeshBasicMaterial({ vertexColors: false }), boxOf = (x, y, z, w, h, d, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); blocks.add(m); }; bm.dispose();
      boxOf(0, -0.05, 5, 10.4, 0.1, 17.4, 0x6b4a30); boxOf(0, 0.31, -1.8, 8.6, 0.62, 3.6, 0x33383c); boxOf(-5.25, 2.35, 5, 0.1, 4.7, 17.4, 0x8a9290); boxOf(5.25, 2.35, 5, 0.1, 4.7, 17.4, 0x8a9290); boxOf(0, 2.35, -3.6, 10.4, 4.7, 0.1, 0x1d4652); boxOf(0, 3.86, 0.42, 9, 0.29, 0.29, 0x9aa0a6); [-1, 1].forEach(s => { boxOf(s * 4.55, 0.35, 0.72, 0.58, 0.68, 0.6, 0x222529); boxOf(s * 4.55, 1.87, 0.72, 0.44, 0.72, 0.38, 0x222529); }); boxOf(0, 0.4, CREWZ - 0.75, 3.9, 0.77, 0.78, 0x30363b); for (let i = 0; i < 4; i++) boxOf((i - 1.5) * 0.96, 0.93, CREWZ, 0.42, 0.86, 0.26, [0x7a5bc0, 0x3a78c8, 0xc98a2a, 0x2aa79c][i]); seats.forEach(s => { const e = s[0].elements; boxOf(e[12], 0.25, e[14], 0.44, 0.5, 0.44, 0x24424c); }); for (const n in folk) folk[n].forEach(s => { const e = s[0].elements; boxOf(e[12], 0.93, e[14], 0.42, 0.86, 0.26, 0x39434d); }); blocks.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 8, 6); blocks.add(sun); blocks.visible = false; scene.add(blocks);
      /* dust and confetti */
      { const n = small ? 700 : 2200, a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rnd(i + 5000); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 4)); dustP = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: DUSTV, fragmentShader: DUSTF, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); dustP.frustumCulled = false; scene.add(dustP); }
      { const n = small ? 700 : 2400, a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) { a[i] = rnd(i + 9000); b[i] = rnd(i + 22000); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n; confetti = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: CONFV, fragmentShader: CONFF, side: THREE.DoubleSide })); confetti.frustumCulled = false; confetti.visible = false; scene.add(confetti); }
      cam = new THREE.PerspectiveCamera(50, 1, 0.1, 40); quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quadScene = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
      const half = (d, more) => new THREE.WebGLRenderTarget(4, 4, Object.assign({ type: THREE.HalfFloatType, depthBuffer: !!d }, more || {})), full = (frag, un) => new THREE.ShaderMaterial({ uniforms: un, vertexShader: FULLV, fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
      main = half(1, { samples: small ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); vol = half(); mix = half(); for (let i = 0; i < 5; i++) blooms.push(half(), half()); shade = new THREE.WebGLRenderTarget(small ? 1024 : 2048, small ? 1024 : 2048, { depthTexture: new THREE.DepthTexture(small ? 1024 : 2048, small ? 1024 : 2048, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uShadow.value = shade.depthTexture;
      const X = Object.assign({}, U, { uDepth: f(main.depthTexture), uInv: f(new THREE.Matrix4()), uVP: f(new THREE.Matrix4()), uWasVP: f(new THREE.Matrix4()), uFog: f(0), uHazeAmount: f(1), uGlow5: f(new THREE.Vector3()), uSteps: f(20), uRes: f(new THREE.Vector2()), uHazePx: f(new THREE.Vector2()), uScene: f(null), uHaze: f(null), uBlur: f(0), uRay: f(34) }); P.X = X;
      P.haze = full(HAZE, X); P.mix = full(MIX, X); P.down = full(DOWN, { t: f(null), d: f(new THREE.Vector2()), cut: f(0) }); P.up = full(UP, { t: f(null), b: f(null), d: f(new THREE.Vector2()), k: f(1) }); P.film = full(FILM, { t: f(null), g: f(null), uTime: U.uTime, uExpo: f(1.25), uLevel: U.uLevel });
      const cm = P.cam = { p: new THREE.Vector3(...VIEWS.desk.p), t: new THREE.Vector3(...VIEWS.desk.t), fov: VIEWS.desk.fov, yaw: 0, pitch: 0, wy: 0, wp: 0, vp: new THREE.Vector3(), first: true }; void cm;
      let from = null; cv.addEventListener('pointerdown', e => { if (H.split) { from = 'cut'; H.split = clamp(e.offsetX / W, 0.04, 0.96); cv.setPointerCapture(e.pointerId); return; } from = [e.clientX, e.clientY, P.cam.wy, P.cam.wp]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (!from) return; if (from === 'cut') { H.split = clamp(e.offsetX / W, 0.04, 0.96); return; } P.cam.wy = clamp(from[2] - (e.clientX - from[0]) * 0.0045, -0.85, 0.85); P.cam.wp = clamp(from[3] - (e.clientY - from[1]) * 0.003, -0.22, 0.42); }); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { from = null; hot = performance.now(); });
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); H.ok = false; cv.remove(); document.body.classList.remove('has3d'); H.onLost && H.onLost(); });
      new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; }).observe(cv); H.renderer = gl; U.uLevel.value = 9; confetti.visible = true;
      const calm = p => Promise.race([p.catch(() => 0), new Promise(ok => setTimeout(ok, 6000))]); if (gl.compileAsync) { await calm(gl.compileAsync(scene, cam)); for (const m of [P.haze, P.mix, P.down, P.up, P.film]) { quad.material = m; await calm(gl.compileAsync(quadScene, quadCam)); } } confetti.visible = false; H.ok = true; requestAnimationFrame(loop); return true;
    } catch (e) { H.error = String(e && e.message || e); H.ok = false; return false; }
  };
  H.mount = (el, view, live) => { if (!H.ok) return; H.live = !!live; H.place = el ? el.id : ''; quiet = performance.now(); if (el === box) { if (view) H.go(view); return; } box = el; if (el) el.prepend(cv); else cv.remove(); W = 0; if (view) H.go(view); };
  H.go = v => { if (!VIEWS[v]) return; H.view = v; if (P.cam) { P.cam.wy = 0; P.cam.wp = 0; } };
  H.LEVELS = ['Plain blocks', 'Real shapes', 'Wood, cloth and metal', 'Light and shadow', 'Haze in the beams', 'Low fog on the stage', 'Shiny floor', 'Dust and confetti', 'Camera with weight', 'Film look'];
  H.setLevel = n => { H.level = clamp(Math.round(n), 0, 9); };

  /* ================= each picture ================= */
  const kept = {}, ease = (k, to, dt, r) => { let v = kept[k]; if (v === undefined || H.lock) v = to; v += (to - v) * (1 - Math.exp(-dt * (r || 5))); kept[k] = v; return v; };
  const lin = c => c.map(v => Math.pow(v / 255, 2.2)), v3a = new THREE_V(), v3b = new THREE_V(); function THREE_V() { this.v = null; }
  let sc = null, ma = null, mb = null;
  function setLook(t, dt) {
    const V = H.live ? H.V : (H.V.look || H.V), n = Math.min(MAXH, V.heads.length), zones = V.zones, nz = zones.length || 1, Z = [0, 0, 0, 0]; if (!sc) { sc = new THREE.PerspectiveCamera(20, 1, 0.35, 14); ma = new THREE.Matrix4(); mb = new THREE.Matrix4(); v3a.v = new THREE.Vector3(); v3b.v = new THREE.Vector3(); }
    zones.forEach((z, i) => { const a = i / nz * 4, b = (i + 1) / nz * 4; for (let k = 0; k < 4; k++) Z[k] = Math.max(Z[k], z.on ? clamp(Math.min(b, k + 1) - Math.max(a, k), 0, 1) >= Math.min(0.5, 2 / nz) ? 1 : 0 : 0); }); U.uZ.value.set(...Z.map((z, i) => ease('z' + i, z, dt, z ? 3.2 : 6) * 0.62));
    for (let i = 0; i < 4; i++) { const k = U.uZ.value.getComponent(i); U.uGlow.value[i + 1].set(0.055 + 6.2 * k, 0.06 + 5.4 * k, 0.07 + 4.3 * k); }
    const lcd = V.lcd || {}, rgb = lin(lcd.rgb || [53, 220, 211]), dark = lcd.black ? 0 : 1, g = ease('lcd', dark, dt, 5), lum = 0.85; U.uLcdGain.value = 1.9 * g; ['x', 'y', 'z'].forEach((a, i) => { U.uLcdCol.value[a] = ease('lc' + a, (rgb[i] * 0.75 + 0.09) * lum * 4.2, dt, 4) * g; });
    const song = V.mood ? lin((V.heads[0] || {}).rgb || [53, 220, 211]) : [0.036, 0.72, 0.65]; ['x', 'y', 'z'].forEach((a, i) => { U.uGlow.value[5][a] = ease('ed' + a, 0.35 + song[i] * 5.5, dt, 4); }); U.uGlow.value[6].set(1.5, 1.5, 1.5); U.uGlow.value[7].set(1.9, 1.9, 1.9); U.uGlow.value[8].set(2.6, 2.6, 2.6);
    const bpm = V.bpm || 90, beat = Math.pow(0.5 + 0.5 * Math.cos(t * bpm / 60 * TAU), 3), lv = ease('lv', V.level || 0, dt, 4); U.uBpm.value = bpm; U.uSway.value = ease('sw', V.people && V.mood ? lv * (bpm > 115 ? 1 : bpm > 85 ? 0.75 : 0.45) : 0, dt, 2); const holy = !!(H.V.look && H.V.look.church), live = V.mood || V.talk; H.people.concat('p_church', 'c_short', 'c_scarf', 'c_long', 'c_church', 'c_king', 'c_kelip', 'c_dj').forEach(k => { if (parts[k]) parts[k].visible = H.level > 0 && (V.people !== 0 || k[0] === 'c') && (/scarf/.test(k) ? !holy : /church/.test(k) ? holy : true); });
    /* moving heads: each aims at a point on the floor plan, then turns its own motors to reach it */
    U.uHeads.value = n; U.uShadows.value = H.level >= 3 ? Math.min(n, 4) : 0; const full = 150;
    for (let i = 0; i < MAXH; i++) {
      const h = V.heads[i]; if (!h) { for (const k of ['head_base', 'head_yoke', 'head_lamp']) parts[k].setMatrixAt(i, ma.makeTranslation(0, -9, 0)); continue; }
      const x0 = n === 1 ? 0 : mixn(-3.1, 3.1, i / (n - 1)), p = Calc.pose(h, t, i * Math.PI), tx = ease('tx' + i, clamp(x0 * 0.34 + p.x * 4.6, -4.7, 4.7), dt, 7), tz = ease('tz' + i, p.y > 0 ? p.y * 9.5 : p.y * 4.3 - 0.05, dt, 7), ty = tz < 0.3 ? DECK : 0.1, H0 = U.uHP.value[i].set(x0, TRUSSY - 0.29, TRUSSZ), d = U.uHD.value[i].set(tx - x0, ty - H0.y, tz - TRUSSZ).normalize();
      const pan = Math.atan2(d.x, d.z), tilt = Math.acos(clamp(-d.y, -1, 1)); ma.makeTranslation(x0, TRUSSY, TRUSSZ); parts.head_base.setMatrixAt(i, ma); mb.makeRotationY(pan); ma.multiply(mb); parts.head_yoke.setMatrixAt(i, ma); mb.makeTranslation(0, -0.29, 0); ma.multiply(mb); mb.makeRotationX(-tilt); ma.multiply(mb); parts.head_lamp.setMatrixAt(i, ma);
      const flash = h.strobe > 0 && (!root.FX || FX.motion) ? (Math.sin(t * (6 + h.strobe * 0.12)) > 0 ? 1 : 0.1) : 1, a = ease('hd' + i, h.on ? Math.pow(h.dim / 100, 1.3) : 0, dt, 5) * flash, c = lin(h.rgb), white = 0.07; const C = U.uHC.value[i].set(...c.map((v, k) => ease('hc' + i + k, v * 0.93 + white, dt, 6) * a * full)); parts.head_lamp.geometry.attributes.iTint.setXYZW(i, C.x * 0.45, C.y * 0.45, C.z * 0.45, 0);
      const spread = 8.6 * Math.PI / 180; U.uHK.value[i].set(Math.cos(spread), Math.cos(spread * 0.80), Math.max(0, Calc.GOBOS.indexOf(h.gobo)), t * (h.gobo === 'Swirl' ? 0.9 : 0.35) * (i % 2 ? -1 : 1)); v3a.v.copy(H0).addScaledVector(d, 0.2); sc.position.copy(H0); sc.up.set(0, 0, -1); sc.lookAt(v3b.v.copy(H0).add(d)); sc.fov = 2 * 8.75; sc.updateProjectionMatrix(); sc.updateMatrixWorld(); U.uHM.value[i].multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse); H0.copy(v3a.v);
      const far = (ty - H0.y) / d.y, hit = U.uHit.value[i].copy(H0).addScaledVector(d, far); hit.y += 0.05; const tone = tz < 0.3 ? 0.30 : 0.32, area = Math.pow(far * Math.tan(spread), 2) * Math.PI, bl = tone * area / (far * far) * 0.75 * Math.max(0.2, -d.y); U.uHB.value[i].set(C.x * bl, C.y * bl, C.z * bl);
    }
    { const w = U.uWash.value.set(0, 0, 0); for (let i = 0; i < n; i++) w.addScaledVector(U.uHC.value[i], 0.0145 / Math.max(1, n)); w.addScaledVector(U.uLampCol.value, 0.16 * (U.uZ.value.x + U.uZ.value.y)); }
    for (const k of ['head_base', 'head_yoke', 'head_lamp']) { parts[k].instanceMatrix.needsUpdate = true; } parts.head_lamp.geometry.attributes.iTint.needsUpdate = true;
    const mics = (V.mics || []).slice(0, 6), open = mics.filter(m => m.open); for (let i = 0; i < 6; i++) { const m = mics[i], on = m && (live ? m.open : true), k = live ? open.indexOf(m) : i, cnt = live ? open.length : mics.length; parts.mic.setMatrixAt(i, on ? M4((k - (cnt - 1) / 2) * 1.15, DECK, -1.05) : ma.makeTranslation(0, -9, 0)); } parts.mic.instanceMatrix.needsUpdate = true;
    (holy ? ['s_short', 's_long', 's_scarf'] : ['s_scarf', 's_long', 's_short']).forEach((k, a) => { for (let j = 0; j < 2; j++) { const i = holy ? a + j * 2 : a + j * 3, on = live && i < open.length && !(holy && a === 2); parts[k].setMatrixAt(j, on ? M4((i - (open.length - 1) / 2) * 1.15, DECK, -1.38, Math.PI + 0.12 * Math.sin(t * 0.5 + i * 2)) : ma.makeTranslation(0, -9, 0)); } parts[k].instanceMatrix.needsUpdate = true; parts[k].visible = H.level > 0 && H.view !== 'singer'; });
    [-1, 1].forEach((s, i) => { const push = 0.012 * lv * (V.mood ? beat : 0.4 * Math.sin(t * 9)); parts.top_cone.setMatrixAt(i, M4(s * 4.55, 1.515, 0.72, s * -0.244).multiply(mb.makeTranslation(0, 0.235, 0.189 + push))); }); parts.top_cone.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 6; i++) parts.fan.setMatrixAt(i, M4([-2.5, 2.5][i % 2], 4.22, [3.4, 6.4, 9.4][i >> 1], t * 5.2 + i)); parts.fan.instanceMatrix.needsUpdate = true;
    U.uParty.value = 1; confetti.visible = H.level >= 7 && V.mood === 'finale' && !holy; dustP.visible = H.level >= 7; P.X.uFog.value = ease('fog', { calm: 0.95, warm: 0.7, finale: 0.6, power: 0.4, happy: 0.3 }[V.mood] || 0.0, dt, 1.2); P.X.uHazeAmount.value = ease('hz', V.mood || H.live ? 1 : V.talk ? 0.6 : 0.4, dt, 1.5);
    U.uFill.value.set(0.020, 0.043, 0.056); P.X.uGlow5.value.copy(U.uGlow.value[5]); if (tick++ % (small ? 8 : 4) === 0) { if (H.live) Lcd.paint(lcdCtx, lcdCv.width, lcdCv.height, t, true); else Lcd.card(lcdCtx, lcdCv.width, lcdCv.height, t, Object.assign({}, lcd)); lcdTex.needsUpdate = true; }
  }
  function camera(t, dt) {
    const c = P.cam, v = VIEWS[H.view], wide = cam.aspect, heavy = H.level >= 8, k = H.lock || c.first ? 1 : 1 - Math.exp(-dt * (heavy ? 2.6 : 9)); c.first = false; if (!v) return; if (hot && performance.now() - hot > 9000) { c.wy = 0; c.wp = 0; hot = null; }
    c.yaw += (c.wy - c.yaw) * (H.lock ? 1 : 1 - Math.exp(-dt * 6)); c.pitch += (c.wp - c.pitch) * (H.lock ? 1 : 1 - Math.exp(-dt * 6)); const tp = v3a.v.set(...v.t), pp = v3b.v.set(...v.p); if (H.view === 'desk' && wide < 1.4) { pp.z += Math.min(0.75, (1.4 - wide) * 1.7); pp.x = 0; tp.y = 1.5; } pp.sub(tp); const s = heavy && (!root.FX || FX.motion) ? 1 : 0, y = c.yaw + s * (/^(seat|stage|side|singer)$/.test(H.view) ? 0.050 : 0.011) * Math.sin(t * 0.17), r = pp.length(), a0 = Math.atan2(pp.x, pp.z) + y, e0 = clamp(Math.asin(pp.y / r) + c.pitch + s * 0.012 * Math.sin(t * 0.23 + 1), -0.12, 1.2);
    pp.set(Math.sin(a0) * Math.cos(e0) * r, Math.sin(e0) * r, Math.cos(a0) * Math.cos(e0) * r).add(tp); pp.x = clamp(pp.x, -4.95, 4.95); pp.y = clamp(pp.y, 0.5, 4.45); pp.z = clamp(pp.z, -2.75, 13.4); c.p.lerp(pp, k); c.t.lerp(tp, k); const fov = v.fov + (wide < 1.4 ? (1.4 - wide) * (H.view === 'desk' ? 35 : 20) : wide > 2 ? -(wide - 2) * 7 : 0) + (heavy ? 2.5 * (kept.lv || 0) : 0); c.fov += (fov - c.fov) * k;
    cam.position.copy(c.p); if (s) cam.position.add(new THREE.Vector3(0.010 * Math.sin(t * 1.1), 0.008 * Math.sin(t * 1.43 + 2), 0)); cam.fov = c.fov; cam.lookAt(c.t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.uCam.value.copy(cam.position);
  }
  function size() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) { W = 0; return; } const own = root.devicePixelRatio || 1, k = Math.min(own, Math.min(own, small ? 1.5 : 1.6) * H.scale); if (w === W && h === Hh && k === dpr) return; W = w; Hh = h; dpr = k; const a = Math.max(8, Math.round(w * k)), b = Math.max(8, Math.round(h * k));
    gl.setPixelRatio(1); gl.setSize(a, b, false); cam.aspect = w / h; main.setSize(a, b); mix.setSize(a, b); vol.setSize(a >> 1, b >> 1); P.X.uRes.value.set(a >> 1, b >> 1); P.X.uHazePx.value.set(2 / a, 2 / b); for (let i = 0; i < 5; i++) { const x = Math.max(2, a >> i + 1), y = Math.max(2, b >> i + 1); blooms[i * 2].setSize(x, y); blooms[i * 2 + 1].setSize(x, y); } U.uPx.value = b * 0.03; P.cam.first = P.cam.first || false;
  }
  function pass(m, to) { quad.material = m; gl.setRenderTarget(to); gl.render(quadScene, quadCam); }
  function draw(t, dt) {
    const L = H.level; gl.info.reset(); U.uLevel.value = L; U.uTime.value = t; setLook(t, dt); camera(t, dt); blocks.visible = L === 0; for (const k in parts) if (!/^[pcs]_/.test(k)) parts[k].visible = L > 0 || k === 'screen'; const X = P.X;
    if (U.uShadows.value && L >= 3) {                       /* four small shadow pictures share one sheet */
      const S = shade.width / 2, keep = [], cast = small || H.scale < 0.8 ? ['mic', 'wedge', 'sub', 'top_box', 's_short', 's_long', 's_scarf'] : ['mic', 'wedge', 'sub', 'top_box', 'p_short', 'p_long', 'p_scarf', 'p_church', 'p_bun', 's_short', 's_long', 's_scarf']; scene.children.forEach(o => { keep.push(o.visible); o.visible = cast.some(k => parts[k] === o) && o.visible; }); scene.overrideMaterial = P.depth; gl.setRenderTarget(shade); gl.clear();
      for (let i = 0; i < U.uShadows.value; i++) { const d = U.uHD.value[i]; sc.position.copy(U.uHP.value[i]).addScaledVector(d, -0.2); sc.up.set(0, 0, -1); sc.lookAt(v3b.v.copy(sc.position).add(d)); sc.updateMatrixWorld(); shade.viewport.set((i % 2) * S, (i >> 1) * S, S, S); gl.setRenderTarget(shade); gl.render(scene, sc); } scene.overrideMaterial = null; scene.children.forEach((o, i) => { o.visible = keep[i]; });
    }
    gl.setClearColor(0x02070a, 1); gl.setRenderTarget(main); gl.clear(); gl.render(scene, cam); X.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); X.uInv.value.copy(X.uVP.value).invert();
    const lo = small || H.scale < 0.8; X.uSteps.value = lo ? 10 : 20; X.uRay.value = lo ? 18 : 34; if (L >= 4) pass(P.haze, vol); X.uHaze.value = vol.texture; X.uScene.value = main.texture; X.uBlur.value = L >= 8 && dt > 0 && !H.lock ? clamp(0.016 / dt, 0.4, 1) : 0; pass(P.mix, mix); X.uWasVP.value.copy(X.uVP.value);
    if (L >= 9) {
      let src = mix; for (let i = 0; i < 5; i++) { const to = blooms[i * 2]; P.down.uniforms.t.value = src.texture; P.down.uniforms.d.value.set(1 / src.width, 1 / src.height); P.down.uniforms.cut.value = i ? 0 : 1.1; pass(P.down, to); src = to; }
      for (let i = 3; i >= 0; i--) { const to = blooms[i * 2 + 1]; P.up.uniforms.t.value = src.texture; P.up.uniforms.b.value = blooms[i * 2].texture; P.up.uniforms.d.value.set(1 / src.width, 1 / src.height); P.up.uniforms.k.value = 1.0; pass(P.up, to); src = to; } P.film.uniforms.g.value = src.texture;
    }
    P.film.uniforms.t.value = mix.texture; if (H.cutTo) { gl.setRenderTarget(null); gl.setScissor(...H.cutTo); gl.setScissorTest(true); } pass(P.film, null); if (H.cutTo) gl.setScissorTest(false);
  }
  H.shot = t => { size(); for (let i = 0; i < 2; i++) draw(t, 1 / 60); };              /* one exact moment, for checking */
  /* where things are in the picture, so the page can write names and draw lines on top */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), at = {}, tmp = { v: null };
  H.project = v => { const p = (tmp.v || (tmp.v = V3(0, 0, 0))).copy(v).project(cam); return { x: (p.x * 0.5 + 0.5) * W, y: (0.5 - p.y * 0.5) * Hh, front: p.z < 1 && p.z > -1 }; };
  H.places = () => {
    if (!at.lcd) { at.lcd = V3(0, LCDY, LCDZ); at.edge = V3(LCDW / 2, LCDY, LCDZ); at.song = V3(0, 2.50, -1.38); at.foot = V3(1.95, 0.98, -1.2); at.top = V3(-1.15, LCDY + LCDH / 2 + 0.12, LCDZ); at.box = V3(4.55, 2.28, 0.9); at.box2 = V3(-4.55, 2.28, 0.9); }
    const n = U.uHeads.value, heads = []; for (let i = 0; i < n; i++) heads.push(H.project(U.uHP.value[i])); const c = H.project(at.lcd), e = H.project(at.edge);
    return { crew: H.crew.map(H.project), lcd: Object.assign(c, { half: Math.hypot(e.x - c.x, e.y - c.y) }), top: H.project(at.top), song: H.project(at.song), foot: H.project(at.foot), heads, boxes: [H.project(at.box2), H.project(at.box)], near: Math.abs(cam.position.z) > 9 };
  };
  /* two levels in one picture, with a line between them */
  function twice(t, dt) { const keep = H.level, a = cv.width, b = cv.height, x = Math.round(a * H.split); gl.setScissorTest(false); H.level = 0; H.cutTo = [0, 0, x, b]; draw(t, dt); H.level = keep; H.cutTo = [x, 0, a - x, b]; draw(t, 0); H.cutTo = null; }
  let busy = null, fast = 0, most = 1.34;
  /* how many pictures a second this phone or PC makes at each level */
  H.measure = say => new Promise(done => { if (!H.ok || busy) return done(null); const keep = [H.level, H.scale, H.split]; H.split = 0; busy = { n: 0, t0: 0, count: 0, out: [], end() { [H.level, H.scale, H.split] = keep; busy = null; done(this.out); }, say }; H.level = 0; });
  function loop(now) {
    requestAnimationFrame(loop); if (!H.ok || !box || document.hidden || !seen || !box.offsetParent || !root.FX || !FX.V || H.lock) { if (busy) busy.end(); return; } H.V = FX.V; const since = now - was, calm = now - quiet > 45000; if (!busy && since < (H.slow || calm ? 30 : 14)) return; was = now; const dt = Math.min(0.05, since / 1000), moving = FX.motion; if (!busy && !moving && H.still === H.key()) return; H.still = H.key(); clock += moving ? dt : 0; size(); if (!W) return; if (H.split) twice(clock, moving ? dt : 0.2); else draw(clock, moving ? dt : 0.2);
    if (busy) { if (!busy.t0) { if (++busy.count > 6) { busy.t0 = now; busy.count = 0; } } else { busy.count++; if (now - busy.t0 > 1100) { busy.out.push({ level: busy.n, fps: Math.round(busy.count * 1000 / (now - busy.t0)) }); busy.say && busy.say(busy.out); busy.n++; busy.t0 = 0; busy.count = 0; if (busy.n > 9) busy.end(); else H.level = busy.n; } } return; }
    if (since < 400 && !calm) gap += (since - gap) * 0.06; if (now - checked > 1600 && clock > 1.5) { checked = now; if (H.split) fast = 0; else if (gap > 27) { fast = 0; if (H.scale > 0.5) { H.scale = most = Math.max(0.5, H.scale - 0.17); gap = 18; } else H.slow = true; } else if (gap < 20 && H.scale < most && ++fast > 2) { fast = 0; H.scale = Math.min(most, H.scale + 0.17); }      /* slow: a smaller picture. Fast: a sharper one */ H.onPace && H.onPace(); }
  }
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => { quiet = performance.now(); }, { passive: true });      /* nobody touches it for a while: fewer pictures, cooler phone */
  let turn = 0; H.key = () => FX.motion ? '' : JSON.stringify([H.view, H.level, H.split, W, Hh, H.live, H.V && H.V.look && H.V.look.set, turn]); H.touch = () => { turn = (turn + 1) % 1e6; };
  H.stats = () => ({ ok: H.ok, error: H.error, level: H.level, scale: Math.round(H.scale * 100) / 100, fps: Math.round(1000 / gap), calls: gl ? gl.info.render.calls : 0, tris: gl ? gl.info.render.triangles : 0 });
  root.Hall = H;
})(window);
