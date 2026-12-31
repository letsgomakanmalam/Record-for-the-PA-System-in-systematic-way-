"""DNA in real proportions (1 unit = 1 nanometre): 10.5 base pairs a turn, 0.34 nm a step, a wide and a narrow groove.
The page repeats these five small pieces, so the helix can be any length."""
import math
from kit import Part, mat, export, export_json, tris, studio, shoot, clear, empty
from mathutils import Matrix, Vector

RISE, TWIST, GROOVE, R = 0.34, math.radians(360 / 10.5), math.radians(150), 1.0


def ring(n, side, cx, cy, turn=0.0):
    r = side / (2 * math.sin(math.pi / n))
    return [(cx + r * math.cos(turn + math.tau * i / n), cy + r * math.sin(turn + math.tau * i / n)) for i in range(n)]


def build():
    strand = mat('strand', (0.45, 0.92, 0.95), 0.25)
    joint = mat('joint', (0.80, 1.0, 1.0), 0.18)
    base = mat('base', (0.10, 0.62, 0.72), 0.3)
    core = mat('core', (0.75, 1.0, 1.0), 0.2, glow=1.2)
    out = []

    # one step of the backbone: the bent bar, the phosphate ball, the sugar ring and the arm to the base
    p = Part('dna_back')
    turn = [(R * math.cos(TWIST * k / 4), R * math.sin(TWIST * k / 4), RISE * k / 4) for k in range(5)]
    p.tube(turn, 0.055, strand, sides=10, caps=False)
    p.ball(0.098, (R, 0, 0), joint, 16, 10)
    a, z = TWIST * 0.42, 0.055
    sugar = Matrix.Translation((0.80 * math.cos(a), 0.80 * math.sin(a), z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(62), 4, 'Y')
    p.plate(ring(5, 0.14, 0, 0), 0.05, strand, core=core, bevel=0.012, inset=0.03, sink=0.01, at=sugar)
    p.tube([(R, 0, 0), (0.90 * math.cos(a * 0.7), 0.90 * math.sin(a * 0.7), z * 0.7), (0.80 * math.cos(a), 0.80 * math.sin(a), z)], 0.022, joint, sides=6)
    p.tube([(0.78 * math.cos(a), 0.78 * math.sin(a), z), (0.60, 0.02, 0)], 0.02, joint, sides=6)
    out.append(p.done(smooth=40))

    # the base pair lies on the line between the two strands, a little to one side of the middle
    r0 = 0.62
    p1, p2 = Vector((r0, 0, 0)), Vector((r0 * math.cos(GROOVE), r0 * math.sin(GROOVE), 0))
    along = (p2 - p1).normalized()
    length = (p2 - p1).length
    inward = Vector((-along.y, along.x, 0))
    if inward.dot(-(p1 + p2)) < 0:
        inward = -inward
    frame = Matrix((( along.x, inward.x, 0, p1.x), (along.y, inward.y, 0, p1.y), (0, 0, 1, 0), (0, 0, 0, 1)))
    if frame.determinant() < 0:
        frame = frame @ Matrix.Diagonal((1, 1, -1, 1))
    s = 0.176
    # big base: a five-sided and a six-sided ring joined together
    p = Part('dna_big')
    tip = Matrix.Rotation(math.radians(7), 4, 'X')
    p.plate(ring(5, s, 0.17, 0.05, math.radians(36)), 0.075, base, core=core, bevel=0.018, inset=0.042, sink=0.014, at=frame @ tip)
    p.plate(ring(6, s, 0.435, 0.05, math.radians(30)), 0.075, base, core=core, bevel=0.018, inset=0.046, sink=0.014, at=frame @ tip)
    out.append(p.done(smooth=40))
    # small base: one six-sided ring, from the other strand
    p = Part('dna_small')
    p.plate(ring(6, s, length - 0.185, 0.05, math.radians(30)), 0.075, base, core=core, bevel=0.018, inset=0.046, sink=0.014, at=frame @ tip.inverted())
    out.append(p.done(smooth=40))
    # the weak bonds in the middle: two or three short bars
    lo, hi = 0.435 + s * 0.8, length - 0.185 - s * 0.8
    for n in (2, 3):
        p = Part(f'dna_bond{n}')
        for i in range(n):
            y = 0.05 + (i - (n - 1) / 2) * 0.12
            q = [frame @ Vector((lo + (hi - lo) * k, y, 0)) for k in (0.14, 0.5, 0.86)]
            p.tube(q, [0.016, 0.034, 0.016], core, sides=6)
        out.append(p.done(smooth=60, weighted=False))
    return out


def picture(path, parts):
    """A still made with the same pieces, to check the shape."""
    import bpy
    back, big, small, b2, b3 = parts
    for o in parts:
        o.hide_render = True
    hold = empty('helix')
    dyad = Matrix.Rotation(math.pi, 4, Vector((math.cos(GROOVE / 2), math.sin(GROOVE / 2), 0)))
    n = 34
    for i in range(n):
        m = Matrix.Translation((0, 0, (i - n / 2) * RISE)) @ Matrix.Rotation(TWIST * i, 4, 'Z')
        flip = (i * 7 // 3) % 2
        for src, mm in ((back, m), (back, m @ dyad), (big, m @ dyad if flip else m), (small, m @ dyad if flip else m), (b3 if i % 3 else b2, m @ dyad if flip else m)):
            o = src.copy()
            o.hide_render = False
            bpy.context.scene.collection.objects.link(o)
            o.matrix_world = mm
            o.parent = hold
    hold.rotation_euler = (0, math.radians(90), math.radians(14))
    studio((0.4, -7.2, 1.1), (0, 0, 0), lens=48, size=(1200, 420), samples=40,
           lights=[((3, -5, 5), 420, 3, (0.7, 1, 1)), ((-5, 3, 2), 500, 3, (0.2, 0.6, 1)), ((2, -4, -5), 160, 3, (1, 0.7, 0.3))])
    shoot(path)


if __name__ == '__main__':
    import sys
    clear()
    parts = build()
    print('dna triangles', [(o.name, tris([o])) for o in parts])
    print('points', export_json(sys.argv[1], parts))
    export(sys.argv[2] + '.glb', parts, sys.argv[2] + '.fbx')
    if len(sys.argv) > 3:
        picture(sys.argv[3], parts)
