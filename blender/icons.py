"""The icons: clear glass with a glowing edge, one colour for each job. Every icon turns from one side to the other in 16 pictures;
   the page plays them there and back.
   Run it in Blender:   blender -b -P icons.py
   or with the bpy module:   python icons.py [test] [name ...]"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *

TAU, FRAMES, SIZE = math.tau, 16, 144
VIOLET, BLUE, AMBER, TEAL, ICE, STEEL = (0.52, 0.27, 1.0), (0.10, 0.40, 0.95), (1.0, 0.42, 0.035), (0.03, 0.72, 0.62), (0.55, 0.92, 0.95), (0.30, 0.55, 0.66)


def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    return m, t, t.nodes.new('ShaderNodeOutputMaterial')


def glass(rgb, rim=1.5, body=0.10):
    """See-through in the middle, bright where the surface turns away: the same idea as the DNA on the page."""
    m, t, out = nodes('glass')
    g = t.nodes.new('ShaderNodeBsdfGlass')
    g.inputs['Color'].default_value = (*[0.45 + 0.55 * c for c in rgb], 1)
    g.inputs['Roughness'].default_value, g.inputs['IOR'].default_value = 0.03, 1.22
    e = t.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*rgb, 1)
    w = t.nodes.new('ShaderNodeLayerWeight')
    w.inputs['Blend'].default_value = 0.42
    p = t.nodes.new('ShaderNodeMath')
    p.operation, p.inputs[1].default_value = 'POWER', 2.3
    k = t.nodes.new('ShaderNodeMath')
    k.operation, k.inputs[1].default_value, k.inputs[2].default_value = 'MULTIPLY_ADD', rim, body
    a = t.nodes.new('ShaderNodeAddShader')
    t.links.new(w.outputs['Facing'], p.inputs[0])
    t.links.new(p.outputs[0], k.inputs[0])
    t.links.new(k.outputs[0], e.inputs['Strength'])
    t.links.new(g.outputs[0], a.inputs[0])
    t.links.new(e.outputs[0], a.inputs[1])
    t.links.new(a.outputs[0], out.inputs[0])
    return m


def glow(rgb, power=5.0, white=0.35):
    power, white = 0.75 + power * 0.085, white * 0.9                 # above 1 a colour turns white, so stay near it
    m, t, out = nodes('glow')
    e = t.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*[c + (1 - c) * white for c in rgb], 1)
    e.inputs['Strength'].default_value = power
    t.links.new(e.outputs[0], out.inputs[0])
    return m


def ray(rgb, length, power=2.2):
    """Light in the air: strong at the lamp, gone at the end."""
    m, t, out = nodes('ray')
    e, tr = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeBsdfTransparent')
    e.inputs['Color'].default_value = (*[c + (1 - c) * 0.18 for c in rgb], 1)
    co, sep, mr, w, mul = (t.nodes.new(n) for n in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeMapRange', 'ShaderNodeLayerWeight', 'ShaderNodeMath'))
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = -length, 0
    mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 0.0, power
    w.inputs['Blend'].default_value = 0.5
    inv = t.nodes.new('ShaderNodeMath')
    inv.operation, inv.inputs[0].default_value = 'SUBTRACT', 1.0
    mul.operation = 'MULTIPLY'
    t.links.new(co.outputs['Object'], sep.inputs[0])
    t.links.new(sep.outputs['Z'], mr.inputs['Value'])
    t.links.new(w.outputs['Facing'], inv.inputs[1])
    t.links.new(inv.outputs[0], mul.inputs[0])
    t.links.new(mr.outputs[0], mul.inputs[1])
    mix = t.nodes.new('ShaderNodeMixShader')
    e.inputs['Strength'].default_value = 1.25
    t.links.new(mul.outputs[0], mix.inputs[0])
    t.links.new(tr.outputs[0], mix.inputs[1])
    t.links.new(e.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    return m


def ring(p, r, thick, m, at=None, a0=0.0, a1=TAU, n=56):
    full = a1 - a0 > TAU - 1e-3
    k = n if full else n + 1
    path = [Vector((r * math.cos(a0 + (a1 - a0) * i / n), 0, r * math.sin(a0 + (a1 - a0) * i / n))) for i in range(k)]
    p.tube([(at @ v if at else v) for v in path], thick, m, 9, closed=full, caps=not full)


def soft(p, outline, depth, m, bevel=0.05, z=0.0):
    """A flat shape (x, z points) with thickness and round edges, standing up and facing the camera."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, z - depth / 2, y)) for x, y in outline])
    got = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in got['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, depth, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.7 and abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
    if bevel:
        bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=4, profile=0.6, affect='EDGES', clamp_overlap=True)
    p._add(bm, m)


def rounded(w, h, r, n=7):
    out = []
    for cx, cy, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a + 90 * i / n)), cy + r * math.sin(math.radians(a + 90 * i / n))) for i in range(n + 1)]
    return out


def line(p, outline, y, m, r=0.013):
    p.tube([(a, y, b) for a, b in outline], r, m, 7, closed=True)


# ---------------------------------------------------------------- the icons, about 2 units tall
def note(p):
    g, l = glass(VIOLET), glow(VIOLET, 5.5)
    for x, z in ((-0.62, -0.66), (0.50, -0.50)):
        p.ball(0.36, (x, 0, z), g, 28, 18, (1.0, 0.72, 0.74), (0, math.radians(-24), 0))
        p.ball(0.13, (x, 0, z), l, 16, 10, (1.25, 0.7, 0.7), (0, math.radians(-24), 0))
    for x, z0, z1 in ((-0.33, -0.60, 0.72), (0.79, -0.44, 0.88)):
        p.tube([(x, 0, z0), (x, 0, z1)], 0.072, g, 14)
        p.tube([(x, 0, z0 + 0.05), (x, 0, z1 - 0.02)], 0.028, l, 8)
    soft(p, [(-0.405, 0.50), (0.865, 0.66), (0.865, 1.02), (-0.405, 0.86)], 0.17, g, 0.05)
    p.tube([(-0.30, 0, 0.695), (0.76, 0, 0.825)], 0.030, l, 8)


def lcd(p):
    g, l, w = glass(BLUE, 1.7, 0.16), glow(BLUE, 6), glow(BLUE, 5, 0.75)
    o = rounded(2.05, 1.30, 0.12)
    soft(p, [(x, z + 0.16) for x, z in o], 0.13, g, 0.05)
    line(p, [(x, z + 0.16) for x, z in rounded(1.80, 1.05, 0.07)], -0.075, l, 0.026)
    p.tube([(-0.62, -0.09, -0.06), (-0.24, -0.09, 0.30), (0.10, -0.09, 0.10), (0.60, -0.09, 0.50)], 0.046, w, 9)
    p.ball(0.090, (0.60, -0.09, 0.50), w, 14, 10)
    p.tube([(0, 0, -0.50), (0, 0, -0.82)], 0.075, g, 14)
    soft(p, [(x, z - 0.88) for x, z in rounded(0.98, 0.13, 0.06)], 0.42, g, 0.035)
    p.tube([(-0.40, -0.215, -0.88), (0.40, -0.215, -0.88)], 0.013, l, 7)


def light(p, extra):
    g, l, w = glass(AMBER, 1.6, 0.12), glow(AMBER, 6), glow(AMBER, 13, 0.7)
    soft(p, [(x - 0.10, z + 0.92) for x, z in rounded(1.02, 0.24, 0.07)], 0.54, g, 0.045)
    p.tube([(-0.48, -0.275, 0.92), (0.28, -0.275, 0.92)], 0.024, l, 7)
    for s in (-1, 1):
        soft(p, [(-0.10 + s * 0.50 + x, z + 0.42) for x, z in rounded(0.115, 0.92, 0.05)], 0.24, g, 0.03)
        p.ball(0.060, (-0.10 + s * 0.50, 0, 0.17), l, 14, 10, (0.6, 1, 1))
    at = Matrix.Translation((-0.10, 0, 0.17)) @ Matrix.Rotation(math.radians(-24), 4, 'Y')
    q = Part('head')
    q.lathe([(0.0, 0.40), (0.20, 0.40), (0.29, 0.31), (0.33, 0.10), (0.34, -0.22), (0.37, -0.27), (0.37, -0.35), (0.30, -0.37), (0.0, -0.37)], (0, 0, 0), g, 40)
    q.lathe([(0.0, -0.375), (0.27, -0.375), (0.27, -0.385), (0.0, -0.385)], (0, 0, 0), w, 32)
    ring(q, 0.375, 0.026, l, Matrix.Translation((0, 0, -0.31)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    extra.append((q, at))
    b = Part('beam')
    b.lathe([(0.255, 0.0), (0.60, -1.00)], (0, 0, 0), ray(AMBER, 1.00, 1.35), 56)
    extra.append((b, at @ Matrix.Translation((0, 0, -0.39))))


def sound(p):
    g, l, w = glass(TEAL, 1.7, 0.10), glow(TEAL, 6), glow(TEAL, 6, 0.75)
    soft(p, [(x - 0.30, z) for x, z in rounded(1.08, 1.96, 0.15)], 0.62, g, 0.08)
    for z, r in ((-0.36, 0.37), (0.54, 0.20)):
        ring(p, r, 0.042, l, Matrix.Translation((-0.30, -0.33, z)))
        ring(p, r * 0.62, 0.022, w, Matrix.Translation((-0.30, -0.315, z)))
        p.ball(r * 0.34, (-0.30, -0.30, z), w, 18, 12, (1, 0.6, 1))
    for i, r in enumerate((0.52, 0.80, 1.08)):
        ring(p, r, 0.046 - i * 0.004, glow(TEAL, 5.5 - i * 1.4, 0.3), Matrix.Translation((0.04, 0, -0.05)), -0.62, 0.62, 26)


def plug(p):
    g, l, w = glass(TEAL, 1.6, 0.12), glow(TEAL, 6), glow(ICE, 6, 0.6)
    for x in (-0.28, 0.28):
        soft(p, [(x + a, z + 0.86) for a, z in rounded(0.15, 0.56, 0.05)], 0.11, w, 0.02)
    soft(p, [(x, z + 0.52) for x, z in rounded(1.12, 0.20, 0.07)], 0.62, g, 0.05)
    p.lathe([(0.0, 0.42), (0.46, 0.42), (0.49, 0.30), (0.47, 0.02), (0.36, -0.22), (0.17, -0.34), (0.12, -0.46), (0.0, -0.46)], (0, 0, 0), g, 40)
    ring(p, 0.485, 0.028, l, Matrix.Translation((0, 0, 0.20)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    path = [(0.36 * math.sin(i / 26 * TAU * 0.86) * (i / 26) ** 0.7, 0, -0.44 - 0.66 * i / 26) for i in range(27)]
    p.tube(path, 0.062, g, 12)
    p.tube(path, 0.030, l, 8)


def case(p):
    g, l, w = glass((0.16, 0.42, 0.62), 1.5, 0.10), glow((0.16, 0.48, 0.70), 4, 0.15), glow(ICE, 3.5, 0.3)
    soft(p, [(x, z - 0.12) for x, z in rounded(2.02, 1.30, 0.15)], 0.70, g, 0.08)
    line(p, [(x, z - 0.12) for x, z in rounded(2.05, 0.03, 0.012)], -0.352, w, 0.022)
    for s in (-1, 1):
        p.box((0.20, 0.07, 0.30), (s * 0.54, -0.37, -0.12), w, 0.025, 3)
        for z in (-0.72, 0.48):
            p.ball(0.125, (s * 0.95, -0.28, z), l, 14, 10)
    p.tube([(-0.36, 0, 0.53), (-0.36, 0, 0.72), (-0.25, 0, 0.84), (0.25, 0, 0.84), (0.36, 0, 0.72), (0.36, 0, 0.53)], 0.058, g, 12)
    p.tube([(-0.36, 0, 0.53), (-0.36, 0, 0.72), (-0.25, 0, 0.84), (0.25, 0, 0.84), (0.36, 0, 0.72), (0.36, 0, 0.53)], 0.018, l, 8)


def star(r, p=0.55, m=13):
    """Four points with curved sides."""
    out = []
    for i in range(4 * m):
        a = (i // m + ((i % m) / m)) * math.pi / 2
        k = r / (abs(math.sin(a)) ** p + abs(math.cos(a)) ** p + 1e-9) ** (1 / p)
        out.append((k * math.sin(a), k * math.cos(a)))
    return out


def sun(p):
    g, l, w = glass(TEAL, 1.7, 0.14), glow(TEAL, 6), glow(ICE, 8, 0.7)
    p.ball(0.50, (0, 0, 0), g, 36, 24, (1, 0.72, 1))
    p.ball(0.20, (0, 0, 0), w, 20, 14)
    ring(p, 0.50, 0.040, l, Matrix.Translation((0, -0.06, 0)))
    for i in range(8):
        a = (i + 0.0) / 8 * TAU
        r0, r1 = 0.68, 1.06 if i % 2 == 0 else 0.94
        q = [(r * math.sin(a), 0, r * math.cos(a)) for r in (r0, r1)]
        p.tube(q, 0.082, g, 14)
        p.tube(q, 0.036, l if i % 2 else w, 8)


def clock(p):
    g, l, w = glass(TEAL, 1.7, 0.10), glow(TEAL, 6), glow(ICE, 8, 0.7)
    ring(p, 0.92, 0.125, g)
    p.cyl(0.86, 0.05, (0, 0.03, 0), glass(TEAL, 0.5, 0.05), 48, 0.01, 1, (math.pi / 2, 0, 0))
    ring(p, 0.92, 0.040, l, Matrix.Translation((0, -0.115, 0)))
    for i in range(12):
        a = i / 12 * TAU
        r0 = 0.66 if i % 3 else 0.58
        p.tube([(r0 * math.sin(a), -0.03, r0 * math.cos(a)), (0.74 * math.sin(a), -0.03, 0.74 * math.cos(a))], 0.020 if i % 3 else 0.034, l, 7)
    p.tube([(0, -0.07, 0), (0, -0.07, 0.52)], 0.042, w, 9)
    p.tube([(0, -0.07, 0), (0.36, -0.07, -0.20)], 0.042, w, 9)
    p.ball(0.085, (0, -0.07, 0), w, 14, 10)


def report(p):
    g, l, w = glass(BLUE, 1.7, 0.12), glow(BLUE, 6), glow(ICE, 6, 0.6)
    soft(p, [(-0.74, -1.0), (0.74, -1.0), (0.74, 0.56), (0.32, 1.0), (-0.74, 1.0)], 0.15, g, 0.05)
    soft(p, [(0.34, 0.98), (0.34, 0.58), (0.72, 0.58)], 0.24, l, 0.02)
    for i, (z, x1) in enumerate(((0.42, 0.02), (0.10, 0.46), (-0.20, 0.46))):
        p.tube([(-0.48, -0.10, z), (x1, -0.10, z)], 0.050, w if i == 0 else l, 9)
    p.tube([(-0.36, -0.12, -0.60), (-0.12, -0.12, -0.80), (0.42, -0.12, -0.42)], 0.058, w, 10)


def ai(p):
    g, l, w = glass(VIOLET, 1.7, 0.16), glow(BLUE, 7), glow(ICE, 9, 0.8)
    soft(p, [(u - 0.12, v - 0.10) for u, v in star(1.10, 0.62)][::-1], 0.40, g, 0.07)
    p.ball(0.17, (-0.12, 0, -0.10), w, 18, 12)
    soft(p, [(u + 0.74, v + 0.72) for u, v in star(0.46, 0.62)][::-1], 0.18, l, 0.03)
    soft(p, [(u + 0.74, v - 0.80) for u, v in star(0.30, 0.62)][::-1], 0.11, w, 0.015)


def book(p):
    """An open Bible under a small cross: the sermon."""
    g, l, w = glass(ICE, 1.55, 0.09), glow(ICE, 5, 0.25), glow(ICE, 8, 0.8)
    for s in (-1, 1):
        rise = lambda x: 0.20 * x                                    # the pages go up to the outside
        soft(p, [(s * x, z + rise(x)) for x, z in ((0.03, -0.92), (1.02, -0.92), (1.02, 0.10), (0.03, 0.10))][::s], 0.20, g, 0.045)
        p.tube([(s * x, -0.115, z + rise(x)) for x, z in ((0.10, -0.85), (0.95, -0.85), (0.95, 0.03), (0.10, 0.03))], 0.020, l, 7, closed=True)
        for i, x1 in enumerate((0.80, 0.80, 0.56)):
            z = -0.20 - 0.23 * i
            p.tube([(s * 0.25, -0.125, z + rise(0.25)), (s * x1, -0.125, z + rise(x1))], 0.034, w if i == 0 else l, 8)
    for a, b in (((0, 0, 0.30), (0, 0, 1.08)), ((-0.27, 0, 0.80), (0.27, 0, 0.80))):
        p.tube([a, b], 0.088, g, 14)
        p.tube([a, b], 0.040, w, 9)


GOLD = (1.0, 0.56, 0.10)


def dj(p):
    """The sound person: big headphones, a visor that shows the music, two turntables."""
    g, l, w = glass(TEAL, 1.6, 0.10), glow(TEAL, 6), glow(ICE, 7, 0.75)
    p.ball(0.50, (0, 0.02, 0.36), g, 36, 24, (0.90, 0.84, 1.0))
    p.ball(0.60, (0, 0.10, -0.62), g, 32, 18, (1.22, 0.60, 0.62))
    at = Matrix.Translation((0, 0.02, 0.40))
    ring(p, 0.60, 0.085, g, at, 0.08, math.pi - 0.08, 40)
    ring(p, 0.60, 0.036, l, at, 0.08, math.pi - 0.08, 40)
    for s in (-1, 1):
        p.cyl(0.27, 0.20, (s * 0.585, 0.02, 0.36), g, 32, 0.05, 3, (0, math.pi / 2, 0))
        ring(p, 0.175, 0.036, l, Matrix.Translation((s * 0.70, 0.02, 0.36)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    soft(p, [(x, z + 0.42) for x, z in rounded(0.80, 0.30, 0.11)], 0.16, g, 0.04, -0.42)
    line(p, [(x, z + 0.42) for x, z in rounded(0.80, 0.30, 0.11)], -0.505, l, 0.020)
    for i, h in enumerate((0.09, 0.17, 0.11, 0.20, 0.13, 0.07)):
        p.tube([((i - 2.5) * 0.112, -0.52, 0.42 - h / 2), ((i - 2.5) * 0.112, -0.52, 0.42 + h / 2)], 0.030, w, 8)
    for s in (-1, 1):
        at = Matrix.Translation((s * 0.47, -0.46, -0.62))
        p.cyl(0.40, 0.07, (s * 0.47, -0.42, -0.62), g, 40, 0.02, 2, (math.pi / 2, 0, 0))
        ring(p, 0.40, 0.034, l, at)
        ring(p, 0.25, 0.016, l, at)
        p.ball(0.085, (s * 0.47, -0.47, -0.62), w, 16, 10, (1, 0.5, 1))
    p.tube([(-0.10, -0.50, -0.32), (-0.14, -0.50, -0.52), (-0.28, -0.50, -0.68)], 0.026, w, 8)
    p.tube([(0.84, -0.50, -0.32), (0.80, -0.50, -0.52), (0.66, -0.50, -0.68)], 0.026, w, 8)


def king(p):
    """The LCD person: the Monkey King of the old story, with his gold ring, two long feathers and the staff."""
    g, l, w = glass(BLUE, 1.7, 0.16), glow(BLUE, 6), glow(ICE, 7, 0.7)
    au, hot, fur = glow(GOLD, 6, 0.10), glow(GOLD, 9, 0.72), glass(GOLD, 1.2, 0.22)
    p.ball(0.52, (0, 0.02, 0.06), g, 36, 24, (0.98, 0.84, 0.98))
    p.ball(0.56, (0, 0.10, -0.74), g, 30, 16, (1.12, 0.60, 0.50))
    face = []                                                      # a heart, round at the chin
    for i in range(44):
        t = i / 44 * TAU
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        face.append((x * 0.0245, max(z, -13.2) * 0.0235 + 0.00))
    soft(p, face, 0.12, fur, 0.03, -0.40)
    line(p, face, -0.47, au, 0.020)
    for s in (-1, 1):
        p.ball(0.070, (s * 0.165, -0.50, 0.085), hot, 16, 10, (1.25, 0.6, 0.85))
        p.tube([(s * 0.06, -0.50, 0.165), (s * 0.18, -0.50, 0.215), (s * 0.29, -0.49, 0.235)], 0.026, au, 8)
        p.ball(0.19, (s * 0.60, 0.04, 0.02), g, 20, 14, (0.80, 0.45, 1.05))
        ring(p, 0.105, 0.022, l, Matrix.Translation((s * 0.61, -0.05, 0.02)))
        path = [(s * 0.13, 0.02, 0.50), (s * 0.20, 0.04, 0.72), (s * 0.33, 0.06, 0.90), (s * 0.52, 0.08, 1.02), (s * 0.74, 0.10, 1.05), (s * 0.94, 0.12, 0.97), (s * 1.08, 0.14, 0.80)]
        p.tube(path, [0.050, 0.056, 0.056, 0.052, 0.045, 0.034, 0.012], fur, 10)
        p.tube(path, [0.022, 0.024, 0.024, 0.022, 0.020, 0.016, 0.008], au, 8)
        for q in path[1:-1]:
            p.ball(0.036, q, hot, 10, 8)
    p.tube([(-0.09, -0.50, -0.165), (0, -0.51, -0.195), (0.09, -0.50, -0.165)], 0.020, hot, 8)
    p.tube([(0.505 * math.sin(a), 0.02 - 0.445 * math.cos(a), 0.315 + 0.03 * math.cos(a)) for a in [i / 48 * TAU for i in range(48)]], 0.046, au, 10, closed=True)
    ring(p, 0.075, 0.026, hot, Matrix.Translation((0, -0.45, 0.415)))
    a, b = Vector((-1.02, -0.30, -0.92)), Vector((1.02, -0.30, -0.56))
    p.tube([a, b], 0.070, g, 14)
    p.tube([a, b], 0.026, l, 8)
    for u, v in ((0.0, 0.13), (0.87, 1.0)):
        p.tube([a.lerp(b, u), a.lerp(b, v)], 0.092, au, 14)


def kelip(p):
    """The light person: Kelip, a firefly with flying goggles and a lamp in his tail."""
    g, l, w = glass(AMBER, 1.6, 0.12), glow(AMBER, 6), glow(AMBER, 13, 0.8)
    clear_ = glass(ICE, 1.1, 0.03)
    for s in (-1, 1):                                              # four wings
        for (cx, cz, a, b, turn) in ((0.66, 0.20, 0.50, 0.215, 24), (0.56, -0.20, 0.36, 0.155, -22)):
            t = math.radians(turn)
            out = [(s * (cx + a * math.cos(q) * math.cos(t) - b * math.sin(q) * math.sin(t)), cz + a * math.cos(q) * math.sin(t) + b * math.sin(q) * math.cos(t)) for q in [i / 40 * TAU for i in range(40)]][::s]
            soft(p, out, 0.030, clear_, 0.008, 0.16)
            line(p, out, 0.14, glow(ICE, 4, 0.3), 0.017)
    p.ball(0.40, (0, 0, 0.46), g, 32, 22, (1.04, 0.92, 0.94))
    p.ball(0.235, (0, 0.02, -0.02), g, 24, 16, (1, 0.9, 0.95))
    p.ball(0.40, (0, 0.03, -0.56), glass(AMBER, 1.3, 0.35), 32, 22, (0.90, 0.90, 1.12))
    p.ball(0.285, (0, 0.03, -0.58), w, 24, 16, (0.86, 0.86, 1.1))
    for z, r in ((-0.30, 0.285), (-0.46, 0.355)):
        p.tube([(r * math.cos(a), 0.03 + r * math.sin(a), z) for a in [i / 36 * TAU for i in range(36)]], 0.024, l, 8, closed=True)
    p.tube([(0.418 * math.cos(a), 0.368 * math.sin(a), 0.50) for a in [i / 44 * TAU for i in range(44)]], 0.040, g, 10, closed=True)
    for s in (-1, 1):                                              # goggles and feelers
        at = Matrix.Translation((s * 0.182, -0.36, 0.50))
        p.cyl(0.165, 0.10, (s * 0.182, -0.34, 0.50), g, 28, 0.02, 2, (math.pi / 2, 0, 0))
        ring(p, 0.160, 0.038, l, at)
        p.ball(0.098, (s * 0.182, -0.38, 0.50), glow(ICE, 9, 0.8), 18, 12, (1, 0.45, 1))
        path = [(s * 0.13, 0, 0.80), (s * 0.19, -0.02, 0.96), (s * 0.31, -0.04, 1.07), (s * 0.45, -0.06, 1.08)]
        p.tube(path, 0.026, l, 8)
        p.ball(0.075, path[-1], w, 16, 10)
    p.tube([(-0.09, -0.355, 0.265), (0, -0.375, 0.235), (0.09, -0.355, 0.265)], 0.020, w, 8)


def logo(p, extra):
    """Four rings, one for each job, turning around one light."""
    p.ball(0.20, (0, 0, 0), glow(ICE, 9, 0.85), 24, 16)
    p.ball(0.40, (0, 0, 0), glass(ICE, 1.0, 0.03), 32, 20)
    for i, (rgb, r) in enumerate(((TEAL, 1.00), (AMBER, 0.86), (BLUE, 0.72), (VIOLET, 0.585))):
        q = Part('ring')
        ring(q, r, 0.052, glass(rgb, 0.9, 0.10), None, 0.35, TAU - 0.35, 60)
        ring(q, r, 0.030, glow(rgb, 4.0, 0.04), None, 0.35, TAU - 0.35, 60)
        for a in (0.35, TAU - 0.35):
            q.ball(0.085, (r * math.cos(a), 0, r * math.sin(a)), glow(rgb, 5, 0.3), 14, 10)
        extra.append((q, Matrix.Identity(4), i))


ICONS = dict(song=note, lcd=lcd, light=light, sound=sound, setup=plug, pack=case, home=sun, times=clock, report=report, ai=ai, talk=book, dj=dj, king=king, kelip=kelip, logo=logo)


def scene():
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces, s.cycles.transmission_bounces, s.cycles.transparent_max_bounces = 40, True, 10, 9, 12
    s.render.use_persistent_data = True
    s.render.film_transparent, s.cycles.film_transparent_glass = True, True
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format, s.render.image_settings.color_mode, s.render.image_settings.color_depth = 'PNG', 'RGBA', '16'
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    bg = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.03, 0.10, 0.13, 1), 0.35
    for loc, power, size, rgb in (((-3.2, -3.4, 3.8), 420, 2.4, (1, 1, 1)), ((3.8, -1.0, 1.4), 260, 1.6, (0.6, 0.95, 1)), ((0.5, 3.4, 2.6), 380, 3.0, (0.7, 0.9, 1)), ((0, -2.0, -3.6), 90, 2.4, (0.5, 0.9, 1))):
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size, l.color = power, size, rgb
        o = bpy.data.objects.new('l', l)
        s.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('cam')
    c.lens = 76
    o = bpy.data.objects.new('cam', c)
    s.collection.objects.link(o)
    o.location = (0, -5.65, 1.35)
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
    s.camera = o


def make(name):
    """Builds one icon under an empty that turns it."""
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    p, extra = Part(name + '_a'), []
    f = ICONS[name]
    f(p, extra) if f in (light, logo) else f(p)
    body = p.done(parent=root, smooth=40, weighted=False)
    if name == 'light':
        body.location = (-0.06, 0, 0.10)
    loose = []
    for q, at, *k in extra:
        o = q.done(parent=root, smooth=50, weighted=False)
        o.matrix_local = (Matrix.Translation((-0.06, 0, 0.10)) @ at) if name == 'light' else at
        loose.append((o, k[0] if k else None))
    return root, loose


def turn(name, root, loose, u):
    """Where everything is at moment u, 0 to 1: slow at both ends, faster in the middle."""
    a = u * math.pi
    side = -math.cos(a)
    if name == 'logo':
        axes = ((1, 0.25, 0), (0.2, 0.3, 1), (0.9, 0, 0.6), (0, 0.4, 1))
        for o, i in loose:
            s = 1 if i % 2 else -1
            o.matrix_local = Matrix.Rotation(0.42 * (i - 1.5) + 0.30 * s * side, 4, 'X') @ Matrix.Rotation(0.62 * s * side + (i - 1.5) * 0.35, 4, 'Z') @ Matrix.Rotation(s * 1.9 * side + i * 1.7, 4, 'Y')
        return
    root.matrix_world = Matrix.Rotation(math.radians(-8 + 30 * side), 4, 'Z') @ Matrix.Rotation(math.radians(3 * side), 4, 'X')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a in ICONS or a == 'test'] if '--' not in sys.argv else sys.argv[sys.argv.index('--') + 1:]
    names, test = [a for a in args if a in ICONS] or list(ICONS), 'test' in args
    tmp = os.path.join(HERE, 'out', 'icons')
    os.makedirs(tmp, exist_ok=True)
    clear()
    scene()
    s = bpy.context.scene
    s.render.resolution_x = s.render.resolution_y = 300 if test else SIZE
    for n in names:
        root, loose = make(n)
        for i in ([3] if test else range(FRAMES)):
            turn(n, root, loose, 0.36 if test else i / (FRAMES - 1))
            s.render.filepath = os.path.join(tmp, f'{n}-{"test" if test else format(i, "02d")}.png')
            bpy.ops.render.render(write_still=True)
        for o in [root] + list(root.children_recursive):
            bpy.data.objects.remove(o)
        print('icon', n, flush=True)
