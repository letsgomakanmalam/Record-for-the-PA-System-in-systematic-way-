"""Builds the hall, bakes how the room lights and the LCD light it up, and saves everything.
   Run it in Blender:   blender -b -P hall.py
   or with the bpy module:   python hall.py [quick] [nopicture]"""
import bpy, math, os, random, sys, time
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *
import parts

TAU = math.tau
# the room: x is left to right, y goes to the stage, z is up
W, BACK, STAGE, WALL, TOP, DECK = 5.2, -13.6, 0.0, 3.7, 4.7, 0.62
ROWS = (-1.9, -4.9, -7.9, -10.9)                                   # four rows of room lights
LAMPS = (-3.75, -1.25, 1.25, 3.75)
LCD = dict(w=3.72, h=2.0925, x=0, y=3.02, z=2.42)
TRUSS = dict(y=-0.42, z=3.86, half=4.5)
rnd = random.Random(7)                                             # the same hall every time


def colours():
    return dict(floor=mat('floor', (0.200, 0.125, 0.072), 0.30), planks=mat('planks', (0.055, 0.050, 0.050), 0.42), wall=mat('wall', (0.42, 0.44, 0.44), 0.85), slat=mat('slat', (0.21, 0.120, 0.062), 0.5),
                panel=mat('panel', (0.055, 0.135, 0.160), 0.95), curtain=mat('curtain', (0.020, 0.075, 0.095), 0.92), ceiling=mat('ceiling', (0.40, 0.42, 0.42), 0.9), beam=mat('beam', (0.10, 0.11, 0.12), 0.7),
                skirt=mat('skirt', (0.020, 0.024, 0.030), 0.8), edge=mat('edge', (0.21, 0.86, 0.83), 0.3, 0, 3.0), line=mat('line', (0.21, 0.86, 0.83), 0.3, 0, 2.0), aisle=mat('aisle', (1.0, 0.62, 0.28), 0.3, 0, 1.0), exitm=mat('exit', (0.10, 0.85, 0.36), 0.4, 0, 2.0),
                exitw=mat('exitw', (0.9, 1.0, 0.94), 0.4, 0, 2.0), screen=mat('screen', (0.5, 0.7, 1.0), 0.2, 0, 1.0), **{f'lamp{i + 1}': mat(f'lamp{i + 1}', (1.0, 0.94, 0.84), 0.4, 0, 1.0) for i in range(4)})


def apron(x):
    """The front of the stage is a soft curve."""
    return STAGE - 0.42 * max(0.0, 1 - (x / 4.3) ** 2)


def room(P, C):
    h = Part('hall')
    nx, ny = 30, 40
    h.grid((-W, BACK, 0), (0, STAGE + 0.6 - BACK, 0), (2 * W, 0, 0), ny, nx, C['floor'])
    h.grid((-W, BACK, TOP), (2 * W, 0, 0), (0, WALL - BACK, 0), 24, 40, C['ceiling'])
    mids, gap = [BACK + 1.15 + i * 1.53 for i in range(8)], 0.70                       # middle of each soft panel, half its width
    ys = sorted({BACK, WALL} | {round(WALL - k * 0.33, 4) for k in range(1, 13)} | {round(m + e, 4) for m in mids for e in (-gap - 0.05, -gap + 0.02, 0.0, gap - 0.02, gap + 0.05)})
    zs = [0, 0.35, 0.7, 1.05, 1.30, 1.42, 1.53, 1.60, 1.85, 2.08, 2.33, 2.56, 2.63, 2.70, 2.77, 3.04, 3.32, 3.60, 3.87, 3.94, 4.10, 4.25, 4.40, 4.55, TOP]
    for s in (-1, 1):
        h.sheet([[(s * W, y, z) for z in zs] for y in ys], C['wall'], flip=s > 0)
    h.grid((-W, BACK, 0), (0, 0, TOP), (2 * W, 0, 0), 12, 26, C['wall'])
    h.grid((-W, WALL, 0), (2 * W, 0, 0), (0, 0, TOP), 26, 12, C['skirt'])
    # wooden slats low on both walls, with a thin warm light on top
    for s in (-1, 1):
        x = s * (W - 0.022)
        n = int((STAGE - 0.7 - BACK) / 0.105)
        for i in range(n):
            y = BACK + 0.06 + i * 0.105
            if s > 0 and -12.9 < y < -11.2:
                continue
            h.box((0.044, 0.062, 1.18), (x, y, 0.70), C['slat'])
        h.box((0.075, n * 0.105, 0.045), (s * (W - 0.037), BACK + 0.03 + n * 0.0525, 1.325), C['beam'], 0.006, 1)
        h.box((0.012, n * 0.105 - 0.1, 0.010), (s * (W - 0.040), BACK + 0.03 + n * 0.0525, 1.352), C['aisle'])
        h.box((0.05, n * 0.105, 0.10), (s * (W - 0.025), BACK + 0.03 + n * 0.0525, 0.05), C['beam'], 0.006, 1)
        for i, y in enumerate(mids):                                                  # soft panels that swallow echo
            for z, hh in ((2.08, 1.02), (3.32, 1.16)):
                h.box((0.060, 1.36, hh), (s * (W - 0.032), y, z), C['panel'], 0.022, 2)
            h.box((0.022, 0.050, 2.62), (s * (W - 0.012), y + 0.765, 2.74), C['beam'], 0.004, 1)      # a line of light in every gap
            h.box((0.008, 0.016, 2.56), (s * (W - 0.026), y + 0.765, 2.74), C['line'])
    # ceiling beams, light rows with frames
    for y in (-3.4, -6.4, -9.4, -12.3, -0.9):
        h.box((2 * W, 0.24, 0.30), (0, y, TOP - 0.15), C['beam'], 0.012, 1)
        if y < -3:
            h.box((2 * W - 0.7, 0.014, 0.008), (0, y, TOP - 0.303), C['line'])
    for i, y in enumerate(ROWS):
        for x in LAMPS:
            h.box((1.50, 0.40, 0.070), (x, y, TOP - 0.035), C['beam'], 0.010, 1)
            h.box((1.42, 0.32, 0.012), (x, y, TOP - 0.078), C[f'lamp{i + 1}'])
    # stage: curved front, boards on top, a thin line of light under the edge
    n, m = 34, 12
    top = lambda s, t: (0, 0, 0)
    xs = [-4.3 + 8.6 * i / n for i in range(n + 1)]
    import bmesh as bmm
    bm = bmm.new()
    q = [[bm.verts.new((x, apron(x) + (WALL - apron(x)) * (j / m) ** 1.0, DECK)) for j in range(m + 1)] for x in xs]
    for i in range(n):
        for j in range(m):
            bm.faces.new((q[i][j], q[i + 1][j], q[i + 1][j + 1], q[i][j + 1]))
    h._add(bm, C['planks'])
    bm = bmm.new()
    zs = [0.0, 0.14, 0.30, 0.44, 0.535]
    q = [[bm.verts.new((x, apron(x) + 0.05, z)) for z in zs] for x in xs]
    for i in range(n):
        for j in range(len(zs) - 1):
            bm.faces.new((q[i][j], q[i + 1][j], q[i + 1][j + 1], q[i][j + 1]))
    h._add(bm, C['skirt'])
    h.tube([(x, apron(x) + 0.018, DECK - 0.030) for x in xs], 0.032, C['beam'], 8)
    h.tube([(x, apron(x) + 0.030, DECK - 0.078) for x in xs[1:-1]], 0.0075, C['edge'], 5)
    for s in (-1, 1):
        h.box((0.03, WALL - 0.02, DECK), (s * 4.315, WALL / 2 + 0.02, DECK / 2), C['skirt'], 0.004, 1)
        for k in range(3):                                                            # steps at both sides
            zz = DECK * (3 - k) / 4
            h.box((0.86, 0.30, zz), (s * 4.76, 1.15 - k * 0.30 + 0.0, zz / 2), C['beam'], 0.008, 1)
            h.box((0.80, 0.008, 0.008), (s * 4.76, 1.15 - k * 0.30 - 0.147, zz - 0.02), C['edge'])
    # curtains: back, and two at the sides
    def folds(amp, count, seed):
        ph = [rnd.random() * TAU for _ in range(4)]
        def f(s, t):
            a = s * count * TAU
            w = amp * (0.62 * math.sin(a + 0.8 * math.sin(a * 0.31 + ph[0])) + 0.25 * math.sin(a * 2.3 + ph[1]) + 0.18 * math.sin(a * 0.47 + ph[2]))
            return (0.35 * w * math.cos(a), w * (0.75 + 0.25 * t), 0.012 * math.sin(a * 0.9 + ph[3]) * (1 - t))
        return f
    h.grid((-5.05, WALL - 0.22, DECK + 0.015), (10.1, 0, 0), (0, 0, TOP - DECK - 0.05), 230, 5, C['curtain'], folds(0.085, 38, 1))
    for s in (-1, 1):
        o = (s * 4.98, 1.75, DECK + 0.015) if s > 0 else (-4.98, 1.75, DECK + 0.015)
        h.grid(o, (-s * 0.95, 0, 0), (0, 0, TOP - DECK - 0.05), 38, 5, C['curtain'], folds(0.075, 6, 2 + s))
    h.box((9.9, 0.03, 0.42), (0, 0.32, TOP - 0.21), C['curtain'], 0.004, 1)
    # doors and the exit sign (KELUAR)
    for k in (0, 1):
        h.box((0.055, 0.80, 2.12), (W - 0.028, -12.46 + k * 0.83, 1.06), C['beam'], 0.012, 1)
        h.box((0.03, 0.04, 0.34), (W - 0.075, -12.12 + k * 0.15, 1.08), P['steel'], 0.006, 1)
    h.box((0.050, 0.62, 0.22), (W - 0.030, -12.045, 2.36), C['exitm'], 0.008, 1)
    cu = bpy.data.curves.new('word', 'FONT')
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = 'KELUAR', 0.135, 0.002, 'CENTER', 'CENTER'
    wo = bpy.data.objects.new('word', cu)
    bpy.context.scene.collection.objects.link(wo)
    me = bpy.data.meshes.new_from_object(wo.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmm.new()
    bm.from_mesh(me)
    bpy.data.objects.remove(wo)
    h._add(bm, C['exitw'], Matrix.Translation((W - 0.059, -12.045, 2.36)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    # LCD wall
    w, hh, y, z = LCD['w'], LCD['h'], LCD['y'], LCD['z']
    h.box((w + 0.16, 0.10, hh + 0.16), (0, y + 0.062, z), P['black'], 0.016, 2)
    a, b = w / 2 + 0.115, hh / 2 + 0.115                                               # a line of light around the LCD
    h.tube([(-a, y + 0.05, z - b), (a, y + 0.05, z - b), (a, y + 0.05, z + b), (-a, y + 0.05, z + b)], 0.008, C['line'], 5, closed=True)
    h.box((w + 0.22, 0.05, 0.05), (0, y + 0.10, z - hh / 2 - 0.13), P['alu'], 0.006, 1)
    for s in (-1, 1):
        h.box((0.07, 0.07, z - hh / 2 - 0.08 - DECK), (s * 1.25, y + 0.10, (z - hh / 2 - 0.08 + DECK) / 2), P['alu'], 0.006, 1)
        h.box((0.09, 0.80, 0.045), (s * 1.25, y - 0.02, DECK + 0.023), P['black'], 0.008, 1)
    # truss: four long bars, zigzag between, steel wires to the ceiling
    t, y, z = 0.145, TRUSS['y'], TRUSS['z']
    half = TRUSS['half']
    for a in (-1, 1):
        for b in (-1, 1):
            h.tube([(-half, y + a * t, z + b * t), (half, y + a * t, z + b * t)], 0.0245, P['alu'], 9)
    k = int(2 * half / 0.36)
    for i in range(k):
        x0, x1 = -half + i * 2 * half / k, -half + (i + 1) * 2 * half / k
        f = 1 if i % 2 else -1
        for a in (-1, 1):
            h.tube([(x0, y + a * t, z + f * t), (x1, y + a * t, z - f * t)], 0.0095, P['alu'], 5, caps=False)
            h.tube([(x0, y + f * t, z + a * t), (x1, y - f * t, z + a * t)], 0.0095, P['alu'], 5, caps=False)
    for s in (-1, 1):
        h.box((0.012, 0.36, 0.36), (s * half, y, z), P['alu'], 0.004, 1)
    for x in (-3.4, 0, 3.4):
        h.tube([(x, y - t, z + t), (x, y, TOP - 0.02), (x, y + t, z + t)], 0.0045, P['steel'], 5)
    return h.done(smooth=34, weighted=False)


def screen(C):
    """The picture surface. Its corners are used by the page to place the live picture."""
    p = Part('screen')
    p.grid((-LCD['w'] / 2, LCD['y'], LCD['z'] - LCD['h'] / 2), (LCD['w'], 0, 0), (0, 0, LCD['h']), 1, 1, C['screen'])
    return p.done(smooth=0)


def bake(ob, samples):
    """How each row of room lights, the LCD and plain daylight reach every point. Bounced light included."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces, s.cycles.diffuse_bounces = samples, False, 6, 5
    s.render.bake.target = 'VERTEX_COLORS'
    me = ob.data
    if not s.world:
        s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = 0
    for m in bpy.data.materials:                                    # lamps are made below, so painted glow must not add light
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                m['keep'] = n.inputs['Emission Strength'].default_value
                n.inputs['Emission Strength'].default_value = 0
    def lamps(kind):
        out = []
        if kind == 'lcd':
            spots = [((0, LCD['y'] - 0.03, LCD['z']), (math.pi / 2, 0, 0), LCD['w'], LCD['h'], 90)]
        else:
            spots = [((x, ROWS[kind], TOP - 0.10), (0, 0, 0), 1.42, 0.32, 60) for x in LAMPS]
        for loc, rot, a, b, power in spots:
            l = bpy.data.lights.new('bake', 'AREA')
            l.shape, l.size, l.size_y, l.energy = 'RECTANGLE', a, b, power
            o = bpy.data.objects.new('bake', l)
            o.location, o.rotation_euler = loc, rot
            s.collection.objects.link(o)
            out.append(o)
        return out
    for o in s.collection.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    got = {}
    for name in (0, 1, 2, 3, 'lcd', 'ao'):
        t = time.time()
        a = me.color_attributes.new(f'b{name}', 'FLOAT_COLOR', 'CORNER')
        me.color_attributes.active_color = a
        made = lamps(name) if name != 'ao' else []
        if name == 'ao':
            s.world.light_settings.distance = 1.6
            bpy.ops.object.bake(type='AO')
        else:
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
        a = me.color_attributes[f'b{name}']
        v = [0.0] * (len(a.data) * 4)
        a.data.foreach_get('color', v)
        got[name] = v[0::4]
        for o in made:
            bpy.data.objects.remove(o)
        print(f'  light {name}: {time.time() - t:.0f} s, middle {sorted(got[name])[len(got[name]) // 2]:.3f}, most {max(got[name]):.2f}', flush=True)
    # share the value between corners that meet, so the light is smooth
    flat = {}
    for p in me.polygons:
        for k in p.loop_indices:
            c = me.vertices[me.loops[k].vertex_index].co
            key = (round(c.x, 3), round(c.y, 3), round(c.z, 3), round(p.normal.x), round(p.normal.y), round(p.normal.z))
            flat.setdefault(key, []).append(k)
    for v in got.values():
        for ks in flat.values():
            m = sum(v[k] for k in ks) / len(ks)
            for k in ks:
                v[k] = m
    peak = max(sorted(v)[int(len(v) * 0.985)] for n, v in got.items() if n != 'ao')
    enc = lambda x: min(1.0, max(0.0, x / peak)) ** 0.5              # square root keeps detail in dark places
    for nm, (r, g, b) in (('L1', (0, 1, 2)), ('L2', (3, 'lcd', 'ao'))):
        a = me.color_attributes.new(nm, 'FLOAT_COLOR', 'CORNER')
        out = []
        for i in range(len(a.data)):
            out += [enc(got[r][i]), enc(got[g][i]), got[b][i] if b == 'ao' else enc(got[b][i]), 1.0]
        a.data.foreach_set('color', out)
    for n in list(got):
        me.color_attributes.remove(me.color_attributes[f'b{n}'])
    for m in bpy.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED' and 'keep' in m:
                n.inputs['Emission Strength'].default_value = m['keep']
    return peak


def main(quick=False):
    clear()
    P, C = parts.paints(), colours()
    hall = room(P, C)
    scr = screen(C)
    print('hall', tris([hall]), 'triangles,', len(hall.data.vertices), 'points', flush=True)
    peak = bake(hall, 24 if quick else 220)
    print('peak', round(peak, 3))
    kit = [hall, scr, parts.moving_head(P)]
    top, sub = parts.speaker(P)
    kit += [top, sub, parts.wedge(P), parts.mic(P), parts.chair(P), parts.desk(P), parts.fan(P)]
    kit += [parts.person(P, 'p_short', 'short'), parts.person(P, 'p_long', 'long'), parts.person(P, 'p_scarf', 'scarf'), parts.person(P, 'p_bun', 'bun', 'up')]
    kit += [parts.person(P, 'c_short', 'short', 'desk'), parts.person(P, 'c_long', 'long', 'desk'), parts.person(P, 'c_scarf', 'scarf', 'desk')]
    kit += parts.costumes(P)
    kit += [parts.person(P, 's_short', 'short', 'sing'), parts.person(P, 's_long', 'long', 'sing'), parts.person(P, 's_scarf', 'scarf', 'sing')]
    flat = []
    for o in kit:
        flat += [o] + list(o.children_recursive)
    out = os.path.join(HERE, 'out')
    os.makedirs(out, exist_ok=True)
    n = export_json(os.path.join(HERE, '..', 'models', 'hall.json'), flat, unit=1000, light=('L1', 'L2'), small=True)
    print('points', n, sum(n.values()))
    export(os.path.join(out, 'pa-hall.glb'), kit, os.path.join(out, 'pa-hall.fbx'))
    return kit, dict(zip([o.name for o in flat], flat))


def set_scene(by):
    """Puts copies in their places, for the Blender file and the still picture."""
    s = bpy.context.scene
    def put(name, loc, turn=0.0):
        src = by[name]
        o = src.copy()
        s.collection.objects.link(o)
        o.location, o.rotation_euler = loc, (0, 0, turn)
        for c in src.children:
            cc = c.copy()
            s.collection.objects.link(cc)
            cc.parent, cc.location = o, c.location
            for d in c.children:
                dd = d.copy()
                s.collection.objects.link(dd)
                dd.parent, dd.location = cc, d.location
        return o
    for i in range(4):
        put('head_base', (-3.0 + i * 2.0, TRUSS['y'], TRUSS['z'] - 0.33))
    for a in (-1, 1):
        put('sub', (a * 4.55, -0.72, 0), a * math.radians(-14))
        put('top_box', (a * 4.55, -0.72, 1.515), a * math.radians(-14))
        put('wedge', (a * 1.5, 0.35, DECK), math.pi)
    for i, k in enumerate(('s_scarf', 's_short', 's_long')):
        put('mic', ((i - 1) * 1.15, 1.05, DECK))
        put(k, ((i - 1) * 1.15, 1.40, DECK), math.pi)
    looks = ['p_short', 'p_long', 'p_scarf', 'p_short', 'p_bun']
    for r in range(6):
        for c in range(8):
            x, y = (c - 3.5) * 0.60 + (0.52 if c > 3 else -0.52), -2.6 - r * 0.92
            put('chair', (x, y, 0), rnd.uniform(-0.05, 0.05))
            if rnd.random() < 0.8:
                put(rnd.choice(looks[:4]), (x, y, 0), rnd.uniform(-0.1, 0.1))
    put('desk', (0, -8.8, 0))
    for i, k in enumerate(('c_short', 'c_scarf', 'c_long', 'c_short')):
        put('chair', ((i - 1.5) * 0.96, -9.55, 0))
        put(k, ((i - 1.5) * 0.96, -9.55, 0))
    for o in by.values():
        if o.name not in ('hall', 'screen'):
            o.hide_render = o.hide_viewport = True


if __name__ == '__main__':
    q = 'quick' in sys.argv
    kit, by = main(q)
    set_scene(by)
    lights = [((-3.0 + i * 2.0, TRUSS['y'], TRUSS['z'] - 0.75), 0, 0.1, (1, 1, 1)) for i in range(0)]
    if 'nopicture' in sys.argv:
        sys.exit()
    studio((0.5, -12.3, 2.25), (0, 0, 1.62), lens=26, size=(1280, 720), samples=24 if q else 96, world=(0.004, 0.010, 0.014))
    s = bpy.context.scene
    for i, (rgb, aim) in enumerate((((1, 0.2, 0.6), (-0.9, 0.9, DECK)), ((0.25, 0.5, 1), (0.4, 1.0, DECK)), ((0.25, 0.5, 1), (-0.4, 1.0, DECK)), ((1, 0.2, 0.6), (0.9, 0.9, DECK)))):
        l = bpy.data.lights.new('head', 'SPOT')
        l.energy, l.spot_size, l.spot_blend, l.color, l.shadow_soft_size = 2600, math.radians(17), 0.25, rgb, 0.05
        o = bpy.data.objects.new('head', l)
        s.collection.objects.link(o)
        o.location = (-3.0 + i * 2.0, TRUSS['y'], TRUSS['z'] - 0.82)
        o.rotation_euler = (Vector(aim) - o.location).to_track_quat('-Z', 'Y').to_euler()
    for m, g in (('screen', 2.4), ('lamp4', 0.25), ('lamp3', 0.12), ('aisle', 3), ('edge', 6), ('line', 4)):
        next(n for n in bpy.data.materials[m].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = g
    shoot(os.path.join(HERE, 'out', 'pa-hall.png'))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'out', 'pa-hall.blend'), compress=True)
