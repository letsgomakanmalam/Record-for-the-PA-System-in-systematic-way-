"""The equipment and the people, built from code in real sizes (metres).
z is up. The stage is towards +y, the audience towards -y."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from kit import Part, mat, empty

TAU = math.tau


def paints():
    return dict(
        black=mat('black', (0.035, 0.037, 0.042), 0.48), dark=mat('dark', (0.09, 0.095, 0.105), 0.42), rubber=mat('rubber', (0.02, 0.02, 0.022), 0.85), alu=mat('alu', (0.62, 0.64, 0.67), 0.32, 1.0),
        steel=mat('steel', (0.45, 0.46, 0.48), 0.36, 1.0), chrome=mat('chrome', (0.75, 0.77, 0.8), 0.14, 1.0), grille=mat('grille', (0.05, 0.052, 0.058), 0.6, 0.5), cone=mat('cone', (0.045, 0.045, 0.05), 0.7),
        lens=mat('lens', (0.9, 0.95, 1.0), 0.05, 0, 2.0), show=mat('show', (0.12, 0.9, 0.86), 0.3, 0, 3.0), seat=mat('seat', (0.05, 0.10, 0.13), 0.85), wood=mat('wood', (0.23, 0.13, 0.07), 0.5), white=mat('white', (0.72, 0.72, 0.70), 0.6),
        cloth=mat('cloth', (0.06, 0.07, 0.09), 0.9), skin=mat('skin', (0.32, 0.19, 0.12), 0.6), hair=mat('hair', (0.012, 0.010, 0.010), 0.55), scarf=mat('scarf', (0.10, 0.16, 0.20), 0.85),
        stA=mat('stationA', (0.76, 0.6, 1.0), 0.3, 0, 3.0), stB=mat('stationB', (0.36, 0.67, 0.96), 0.3, 0, 3.0), stC=mat('stationC', (1.0, 0.7, 0.21), 0.3, 0, 3.0), stD=mat('stationD', (0.21, 0.86, 0.83), 0.3, 0, 3.0))


def moving_head(P):
    """Hangs from the truss. Three nested pieces: base, yoke (turns), head (tilts). It shines down (-z)."""
    b = Part('head_base')
    b.box((0.40, 0.29, 0.115), (0, 0, 0.0675), P['black'], 0.022, 3)
    b.box((0.30, 0.012, 0.075), (0, -0.146, 0.068), P['dark'], 0.004, 1)
    b.box((0.086, 0.006, 0.046), (-0.055, -0.153, 0.070), P['show'], 0.002, 1)
    for i in range(4):
        b.cyl(0.0085, 0.008, (0.035 + i * 0.026, -0.154, 0.070), P['steel'], 12, 0.002, 1, (math.pi / 2, 0, 0))
    for s in (-1, 1):
        for i in range(7):
            b.box((0.006, 0.18, 0.006), (s * 0.2005, 0.0, 0.035 + i * 0.011), P['rubber'])
        b.tube([(s * 0.208, -0.075, 0.09), (s * 0.236, -0.06, 0.09), (s * 0.236, 0.06, 0.09), (s * 0.208, 0.075, 0.09)], 0.0095, P['dark'], 8)
        b.box((0.035, 0.055, 0.03), (s * 0.105, 0, 0.138), P['dark'], 0.005, 1)                       # clamp round the truss bar
        b.tube([(s * 0.105 , 0.034 * math.cos(a), 0.182 + 0.034 * math.sin(a)) for a in [TAU * k / 14 for k in range(14)]], 0.011, P['alu'], 6, closed=True)
        b.cyl(0.008, 0.075, (s * 0.105, 0.045, 0.165), P['chrome'], 8, 0, 1, (0, 0, 0))
    base = b.done()
    y = Part('head_yoke')
    y.cyl(0.098, 0.022, (0, 0, -0.010), P['dark'], 32, 0.005, 2)
    y.box((0.375, 0.115, 0.050), (0, 0, -0.043), P['black'], 0.018, 3)
    for s in (-1, 1):
        def lean(co, s=s):
            k = (co.z + 0.16) / 0.32
            co.y *= 0.80 + 0.30 * k
        y.box((0.046, 0.125, 0.32), (s * 0.176, 0, -0.195), P['black'], 0.017, 3, taper=lean)
        y.cyl(0.054, 0.012, (s * 0.203, 0, -0.290), P['dark'], 28, 0.004, 2, (0, math.pi / 2, 0))
        y.cyl(0.020, 0.018, (s * 0.206, 0, -0.290), P['steel'], 6, 0.002, 1, (0, math.pi / 2, 0))
        y.box((0.004, 0.012, 0.13), (s * 0.2, 0, -0.165), P['show'])
    yoke = y.done()
    h = Part('head_lamp')
    r = [(0, 0.182), (0.070, 0.182), (0.086, 0.172), (0.090, 0.150), (0.090, 0.140), (0.104, 0.136), (0.104, 0.124), (0.093, 0.120), (0.093, 0.108), (0.108, 0.104), (0.108, 0.092), (0.097, 0.088), (0.097, 0.076), (0.112, 0.072), (0.116, 0.052), (0.120, 0.0), (0.121, -0.070), (0.124, -0.110), (0.134, -0.120), (0.136, -0.170), (0.130, -0.182), (0.112, -0.184), (0.104, -0.168), (0.102, -0.150)]
    h.lathe(r, (0, 0, 0), P['black'], 40)
    for i in range(12):
        a = TAU * i / 12
        h.box((0.004, 0.030, 0.058), (0.098 * math.cos(a), 0.098 * math.sin(a), 0.112), P['dark'], 0, 1, (0, 0, a + math.pi / 2))
    h.lathe([(0.0, -0.172), (0.040, -0.170), (0.072, -0.164), (0.101, -0.152)], (0, 0, 0), P['lens'], 32)
    h.lathe([(0.1375, -0.128), (0.1405, -0.132), (0.1405, -0.140), (0.1375, -0.144)], (0, 0, 0), P['show'], 40)
    for s in (-1, 1):
        h.cyl(0.040, 0.040, (s * 0.137, 0, 0), P['dark'], 24, 0.004, 2, (0, math.pi / 2, 0))
    lamp = h.done()
    yoke.parent, lamp.parent = base, yoke
    lamp.location = (0, 0, -0.290)
    return base


def speaker(P):
    """15 inch top speaker with a horn. The bass cone is its own piece, so it can move."""
    w, d, hh = 0.44, 0.38, 0.72

    def shape(co):
        if co.y > 0:
            co.x *= 0.66                                           # narrower at the back
    p = Part('top_box')
    p.box((w, d, hh), (0, 0, hh / 2), P['black'], 0.020, 3, taper=shape)
    f = -d / 2 - 0.001
    p.box((w - 0.05, 0.010, hh - 0.05), (0, f, hh / 2), P['dark'], 0.004, 1)
    hole = Part('hole')
    hole.lathe([(0, -0.02), (0.172, -0.02), (0.172, 0.07), (0, 0.07)], (0, f, 0.235), P['rubber'], 40, (-math.pi / 2, 0, 0))
    horn = Part('horn')                                                     # a wide mouth that gets smaller inside
    rings, bm = [], bmesh.new()
    for a, b, t in ((0.158, 0.098, -0.02), (0.152, 0.092, 0.004), (0.104, 0.066, 0.022), (0.060, 0.044, 0.050), (0.026, 0.024, 0.085)):
        rr, ring = min(a, b) * 0.34, []
        for cx, cz, q0 in ((a - rr, b - rr, 0), (rr - a, b - rr, 1), (rr - a, rr - b, 2), (a - rr, rr - b, 3)):
            ring += [bm.verts.new((cx + rr * math.cos((q0 + k / 4) * math.pi / 2), t, cz + rr * math.sin((q0 + k / 4) * math.pi / 2))) for k in range(5)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(len(a)):
            q = (k + 1) % len(a)
            bm.faces.new((a[k], a[q], b[q], b[k]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    horn._add(bm, P['rubber'], Matrix.Translation((0, f, 0.545)))
    p.cut([hole, horn])
    p.lathe([(0.170, 0.0), (0.178, 0.006), (0.188, 0.004), (0.190, -0.002), (0.170, -0.004)], (0, f - 0.005, 0.235), P['steel'], 40, (math.pi / 2, 0, 0))
    p.box((0.32, 0.006, 0.004), (0, f - 0.007, 0.648), P['steel'])
    p.box((0.32, 0.006, 0.004), (0, f - 0.007, 0.442), P['steel'])
    p.box((0.052, 0.006, 0.014), (0.0, f - 0.007, 0.036), P['show'], 0.002, 1)
    for s in (-1, 1):
        p.tube([(s * 0.196, 0.02, 0.33), (s * 0.222, 0.02, 0.35), (s * 0.222, 0.02, 0.47), (s * 0.196, 0.02, 0.49)], 0.010, P['rubber'], 8)
    box = p.done()
    c = Part('top_cone')
    c.lathe([(0.168, 0.0), (0.160, 0.013), (0.148, 0.013), (0.140, 0.000), (0.070, -0.052), (0.058, -0.060), (0.052, -0.048), (0.034, -0.034), (0, -0.028)], (0, 0, 0), P['cone'], 36, (math.pi / 2, 0, 0))
    cone = c.done()
    cone.parent = box
    cone.location = (0, f + 0.002, 0.235)
    s = Part('sub')
    s.box((0.58, 0.60, 0.66), (0, 0, 0.36), P['black'], 0.022, 3)
    s.box((0.53, 0.012, 0.61), (0, -0.302, 0.36), P['grille'], 0.004, 1)
    for i in range(15):
        s.box((0.50, 0.006, 0.006), (0, -0.311, 0.085 + i * 0.0393), P['dark'])
    s.box((0.10, 0.006, 0.020), (0, -0.316, 0.36), P['show'], 0.002, 1)
    for a in (-1, 1):
        for b in (-1, 1):
            s.cyl(0.028, 0.032, (a * 0.23, b * 0.23, 0.016), P['rubber'], 14)
    s.cyl(0.0175, 0.80, (0, 0, 1.08), P['black'], 14)
    s.cyl(0.030, 0.05, (0, 0, 0.71), P['steel'], 16, 0.004, 1)
    s.cyl(0.028, 0.05, (0, 0, 1.49), P['steel'], 16, 0.004, 1)
    return box, s.done()


def wedge(P):
    p = Part('wedge')
    out = [(-0.20, 0), (0.20, 0), (0.20, 0.10), (-0.02, 0.36), (-0.20, 0.36)]
    at = Matrix.Rotation(math.pi / 2, 4, 'X')
    p.plate(out, 0.58, P['black'], bevel=0.012, at=Matrix.Rotation(math.pi / 2, 4, 'Z') @ at)
    q = Matrix.Translation((0, 0.105, 0.245)) @ Matrix.Rotation(math.radians(-49.8), 4, 'X')
    p.box((0.52, 0.30, 0.008), q @ Vector((0, 0, 0)), P['grille'], 0.002, 1, (math.radians(-49.8), 0, 0))
    return p.done()


def mic(P):
    p = Part('mic')
    p.cyl(0.135, 0.018, (0, 0, 0.012), P['black'], 36, 0.006, 2)
    p.cyl(0.011, 0.86, (0, 0, 0.45), P['chrome'], 12)
    p.cyl(0.0155, 0.10, (0, 0, 0.84), P['black'], 14, 0.003, 1)
    p.cyl(0.0085, 0.55, (0, 0, 1.13), P['chrome'], 10)
    a = math.radians(-62)
    d = Vector((0, math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)))
    at = Vector((0, 0, 1.42))
    p.cyl(0.017, 0.045, at, P['black'], 14, 0.003, 1, (a, 0, 0))
    p.lathe([(0, -0.085), (0.0105, -0.085), (0.0125, -0.07), (0.0165, 0.06), (0.0185, 0.075), (0.0185, 0.082), (0.0, 0.082)], at + Vector((0, 0, 0.0)), P['dark'], 18, (a, 0, 0))
    tip = Matrix.Rotation(a, 3, 'X') @ Vector((0, 0, 0.102))
    p.ball(0.0255, at + tip, P['steel'], 16, 11)
    p.lathe([(0.0258, 0.100), (0.0268, 0.102), (0.0268, 0.106), (0.0258, 0.108)], at, P['chrome'], 18, (a, 0, 0))
    return p.done()


def chair(P):
    p = Part('chair')
    for s in (-1, 1):
        x = s * 0.215
        p.tube([(x, -0.235, 0.012), (x, -0.215, 0.41), (x, -0.200, 0.445), (x, 0.175, 0.43), (x, 0.200, 0.41), (x, 0.245, 0.012)], 0.0115, P['steel'], 6)
        p.tube([(x * 0.98, -0.19, 0.44), (x * 0.98, -0.225, 0.56), (x * 0.96, -0.285, 0.86)], 0.0115, P['steel'], 6)
    p.box((0.44, 0.44, 0.060), (0, 0.0, 0.468), P['seat'], 0.024, 3)
    p.box((0.42, 0.042, 0.34), (0, -0.258, 0.715), P['seat'], 0.019, 3, (math.radians(11), 0, 0))
    return p.done()


def body(name, points, links, material, smooth=2):
    """A soft body grown round a stick figure. points = {key: (x, y, z, r)}"""
    keys = list(points)
    me = bpy.data.meshes.new(name)
    me.from_pydata([points[k][:3] for k in keys], [(keys.index(a), keys.index(b)) for a, b in links], [])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    sk = ob.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    sk.branch_smoothing = 0.6
    for i, k in enumerate(keys):
        r = points[k][3]
        ob.data.skin_vertices[0].data[i].radius = (r, r) if not isinstance(r, tuple) else r
        ob.data.skin_vertices[0].data[i].use_root = i == 0
    ss = ob.modifiers.new('soft', 'SUBSURF')
    ss.levels = ss.render_levels = smooth
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    bm = bmesh.new()
    bm.from_mesh(out)
    bpy.data.meshes.remove(out)
    return bm


def person(P, name, look='short', arms='lap'):
    """Facing +y. Sitting on a seat at z = 0.50, or standing at a microphone when arms = 'sing'."""
    p = Part(name)
    stand = arms == 'sing'
    up = 0.335 if stand else 0.0
    pts = {'hip': (0, -0.01, 0.585, (0.175, 0.135)), 'waist': (0, -0.05, 0.76, (0.140, 0.100)), 'chest': (0, -0.045, 0.94, (0.172, 0.112)), 'neck0': (0, -0.02, 1.085, (0.098, 0.072)), 'neck1': (0, 0.0, 1.195, 0.054)}
    links = [('hip', 'waist'), ('waist', 'chest'), ('chest', 'neck0'), ('neck0', 'neck1')]
    for s, t in ((-1, 'L'), (1, 'R')):
        pts['sh' + t] = (s * 0.178, -0.035, 1.035, 0.068)
        if arms == 'desk':
            pts['el' + t], pts['ha' + t] = (s * 0.215, 0.100, 0.82, 0.050), (s * 0.150, 0.36, 0.84, 0.036)
        elif stand:
            pts['el' + t], pts['ha' + t] = ((0.262, 0.105, 0.845, 0.050), (0.075, 0.255, 0.985, 0.037)) if s > 0 else ((-0.255, 0.010, 0.800, 0.050), (-0.262, 0.120, 0.585, 0.037))
        elif arms == 'up':
            pts['el' + t], pts['ha' + t] = (s * 0.27, 0.05, 1.24, 0.048), (s * 0.20, 0.09, 1.50, 0.036)
        else:
            pts['el' + t], pts['ha' + t] = (s * 0.218, 0.03, 0.80, 0.050), (s * 0.090, 0.20, 0.68, 0.036)
        links += [('chest', 'sh' + t), ('sh' + t, 'el' + t), ('el' + t, 'ha' + t)]
    if stand:
        pts = {k: (v[0], v[1], v[2] + up, v[3]) for k, v in pts.items()}
        pts['hem'] = (0, -0.008, 0.815, (0.168, 0.128))
        links.append(('hip', 'hem'))
        p.ball(0.150, (0, -0.006, 0.835), P['dark'], 16, 10, (0.98, 0.72, 0.80))
    p._add(body(name + '_b', pts, links, P['cloth'], 1), P['cloth'])
    for s in (-1, 1):
        if stand:
            p._add(body(name + '_l', {'a': (s * 0.085, -0.02, 0.925, 0.108), 'b': (s * 0.125, 0.015 + 0.02 * s, 0.50, 0.066), 'c': (s * 0.150, -0.02 + 0.03 * s, 0.085, 0.044), 'd': (s * 0.165, 0.11 + 0.03 * s, 0.045, 0.040)}, [('a', 'b'), ('b', 'c'), ('c', 'd')], P['cloth'], 1), P['dark'])
            continue
        p._add(body(name + '_l', {'a': (s * 0.090, -0.06, 0.575, 0.105), 'a2': (s * 0.095, 0.10, 0.568, 0.092), 'b': (s * 0.105, 0.40, 0.555, 0.062), 'c': (s * 0.110, 0.44, 0.30, 0.050), 'd': (s * 0.112, 0.42, 0.075, 0.040), 'e': (s * 0.118, 0.54, 0.045, 0.038)}, [('a', 'a2'), ('a2', 'b'), ('b', 'c'), ('c', 'd'), ('d', 'e')], P['cloth'], 1), P['cloth'])
    if stand:
        p.ball(0.040, (0.066, 0.268, 0.995 + up), P['skin'], 9, 7, (0.85, 1.0, 1.05))                       # hand on the microphone
    p.ball(0.094, (0, 0.016, 1.262 + up), P['skin'], 16, 11, (0.86, 1.0, 1.20))
    for s in (-1, 1):
        p.ball(0.019, (s * 0.083, 0.006, 1.255 + up), P['skin'], 7, 5, (0.45, 1, 1.4))
    if look == 'short':
        p.ball(0.099, (0, -0.002 - (0.010 if stand else 0), 1.286 + up), P['hair'], 16, 11, (0.90, 1.02, 1.08))
    elif look == 'long':
        p.ball(0.102, (0, -0.004 - (0.012 if stand else 0), 1.284 + up), P['hair'], 16, 11, (0.93, 1.02, 1.10))
        p.lathe([(0.0, 0.10), (0.082, 0.08), (0.100, 0.0), (0.104, -0.10), (0.092, -0.20), (0.0, -0.22)], (0, -0.050 - (0.012 if stand else 0), 1.23 + up), P['hair'], 18)
    elif look == 'bun':
        p.ball(0.100, (0, -0.002, 1.284), P['hair'], 16, 11, (0.91, 1.02, 1.09))
        p.ball(0.044, (0, -0.088, 1.345), P['hair'], 10, 8)
    elif look == 'scarf':
        p.lathe([(0.0, 0.142), (0.045, 0.134), (0.084, 0.098), (0.101, 0.040), (0.104, -0.02), (0.098, -0.075), (0.112, -0.130), (0.165, -0.195), (0.205, -0.250), (0.205, -0.262)], (0, -0.012, 1.258 + up), P['scarf'], 26)
        p.ball(0.080, (0, 0.040, 1.252 + up), P['skin'], 14, 10, (0.80, 0.90, 1.12))
    return p.done(smooth=70, weighted=False)


def costumes(P):
    """What three of the team wear, as lines of light: DJ headphones (sound), the Monkey King's gold ring, feathers and staff (LCD),
    and Kelip the firefly's feelers, wings and tail lamp (lights). Made for the people that sit at the desk."""
    g = P['lens']
    arc = lambda c, r, a0, a1, n: [(c[0] + r * math.cos(a0 + (a1 - a0) * i / n), c[1], c[2] + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    dj = Part('c_dj')
    dj.tube(arc((0, -0.010, 1.268), 0.122, math.radians(4), math.radians(176), 26), 0.0125, g, 10)
    for s in (-1, 1):
        dj.cyl(0.050, 0.034, (s * 0.112, -0.004, 1.258), g, 22, 0.010, 2, (0, math.pi / 2, 0))
        dj.tube([(s * 0.129, 0.0 + 0.031 * math.cos(q), 1.258 + 0.031 * math.sin(q)) for q in [i / 20 * TAU for i in range(20)]], 0.0040, g, 6, closed=True)
    king = Part('c_king')
    king.tube([(0.104 * math.cos(q), -0.004 + 0.118 * math.sin(q), 1.318) for q in [i / 36 * TAU for i in range(36)]], 0.0085, g, 8, closed=True)
    for s in (-1, 1):
        path = [(s * 0.030, -0.030, 1.372), (s * 0.062, -0.050, 1.436), (s * 0.120, -0.075, 1.482), (s * 0.195, -0.100, 1.494), (s * 0.270, -0.125, 1.466), (s * 0.330, -0.150, 1.402), (s * 0.366, -0.170, 1.318), (s * 0.380, -0.185, 1.230)]
        king.tube(path, [0.0060, 0.0085, 0.0095, 0.0095, 0.0090, 0.0075, 0.0055, 0.0015], g, 8)
        for q in path[1:-2]:
            king.ball(0.0135, q, g, 8, 6)
    a, b = Vector((-0.250, -0.262, 0.700)), Vector((0.265, -0.262, 1.215))
    king.tube([a, b], 0.0065, g, 8)
    for u, v in ((0.0, 0.16), (0.84, 1.0)):
        king.tube([a.lerp(b, u), a.lerp(b, v)], 0.0150, g, 12)
    kelip = Part('c_kelip')
    for s in (-1, 1):
        path = [(s * 0.028, 0.0, 1.380), (s * 0.044, -0.004, 1.436), (s * 0.078, -0.010, 1.476), (s * 0.122, -0.016, 1.484)]
        kelip.tube(path, 0.0048, g, 7)
        kelip.ball(0.0175, path[-1], g, 12, 8)
        for cx, cz, ra, rb, turn in ((0.205, 1.045, 0.185, 0.072, 26), (0.175, 0.880, 0.130, 0.050, -20)):
            t = math.radians(turn)
            kelip.tube([(s * (cx + ra * math.cos(q) * math.cos(t) - rb * math.sin(q) * math.sin(t)), -0.262, cz + ra * math.cos(q) * math.sin(t) + rb * math.sin(q) * math.cos(t)) for q in [i / 32 * TAU for i in range(32)]], 0.0048, g, 6, closed=True)
            kelip.tube([(s * 0.035, -0.262, 0.955), (s * (cx + 0.55 * ra * math.cos(t)), -0.262, cz + 0.55 * ra * math.sin(t))], 0.0026, g, 5)
    kelip.tube([(0.104 * math.cos(q), -0.004 + 0.118 * math.sin(q), 1.290) for q in [i / 36 * TAU for i in range(36)]], 0.0060, g, 8, closed=True)
    kelip.ball(0.050, (0, -0.285, 0.700), g, 18, 12, (0.82, 0.82, 1.35))
    return [k.done(smooth=70, weighted=False) for k in (dj, king, kelip)]


def desk(P):
    """The four places of the team: songs, LCD, lights, sound."""
    p = Part('desk')
    p.box((3.9, 0.78, 0.036), (0, 0, 0.752), P['dark'], 0.008, 2)
    p.box((3.86, 0.022, 0.52), (0, 0.375, 0.475), P['cloth'], 0.004, 1)
    for s in (-1, 1):
        for y in (-0.32, 0.32):
            p.cyl(0.020, 0.735, (s * 1.86, y, 0.3675), P['steel'], 12)
    glow = [P['stA'], P['stB'], P['stC'], P['stD']]
    for i, g in enumerate(glow):
        x = (i - 1.5) * 0.96
        p.box((0.86, 0.006, 0.010), (x, -0.391, 0.752), g)                                             # a line in each person's colour
        if i < 2:                                                                                      # laptops
            p.box((0.36, 0.25, 0.016), (x, -0.05, 0.779), P['steel'], 0.005, 2)
            p.box((0.31, 0.105, 0.002), (x, -0.025, 0.7885), P['rubber'])
            q = math.radians(-16)
            p.box((0.36, 0.010, 0.236), (x, 0.108, 0.897), P['steel'], 0.004, 1, (q, 0, 0))
            p.box((0.335, 0.003, 0.208), (x, 0.1005, 0.8985), g, 0, 1, (q, 0, 0))
        else:                                                                                          # light desk and sound mixer
            t = math.radians(9)
            p.box((0.70, 0.46, 0.070), (x, 0.0, 0.815), P['black'], 0.012, 2, (t, 0, 0))
            up = Matrix.Translation((x, 0.0, 0.815)) @ Matrix.Rotation(t, 4, 'X')
            for k in range(12):
                fx = -0.30 + k * 0.0545
                p.box((0.004, 0.130, 0.002), up @ Vector((fx, -0.125, 0.0362)), P['rubber'], 0, 1, (t, 0, 0))
                fy = -0.125 + 0.045 * math.sin(k * 1.9 + i)
                p.box((0.017, 0.030, 0.012), up @ Vector((fx, fy, 0.041)), P['white'], 0, 1, (t, 0, 0))
                for r in range(3):
                    p.cyl(0.0085, 0.013, up @ Vector((fx, 0.005 + r * 0.036, 0.042)), P['steel'], 7, 0, 1, (t, 0, 0))
                p.box((0.012, 0.007, 0.003), up @ Vector((fx, -0.040, 0.0368)), g, 0, 1, (t, 0, 0))
            p.box((0.30, 0.105, 0.004), up @ Vector((0.12, 0.165, 0.037)), g, 0, 1, (t, 0, 0))
            p.box((0.26, 0.09, 0.003), up @ Vector((-0.19, 0.165, 0.037)), P['rubber'], 0, 1, (t, 0, 0))
        p.tube([(x + 0.40, 0.31, 0.77), (x + 0.40, 0.31, 0.98), (x + 0.38, 0.27, 1.07), (x + 0.33, 0.17, 1.10)], 0.005, P['steel'], 6)      # small lamp
        p.cyl(0.018, 0.045, (x + 0.315, 0.145, 1.093), P['black'], 10, 0.003, 1, (math.radians(62), 0, math.radians(20)))
    return p.done()


def fan(P):
    p = Part('fan')
    p.cyl(0.095, 0.10, (0, 0, 0), P['white'], 24, 0.02, 2)
    for i in range(3):
        a = TAU * i / 3
        m = Matrix.Rotation(a, 4, 'Z')
        c = m @ Vector((0.40, 0, -0.01))
        p.box((0.58, 0.115, 0.010), c, P['white'], 0.004, 1, (math.radians(10), 0, a))
    return p.done()
