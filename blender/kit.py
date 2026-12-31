"""Small helpers for building the 3D parts from code. Used by make_models.py.
Real sizes in metres (the DNA is in nanometres). Works in Blender 5 or with the bpy module."""
import bpy, bmesh, math
from mathutils import Vector, Matrix

TAU = math.tau


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def mat(name, rgb, rough=0.6, metal=0.0, glow=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = (*rgb, 1)
        b.inputs['Emission Strength'].default_value = glow
    m.diffuse_color = (*rgb, 1)
    return m


class Part:
    """One mesh object made of many small pieces. Each piece has its own material."""

    def __init__(self, name):
        self.name, self.bm, self.mats = name, bmesh.new(), []

    def _slot(self, material):
        if material not in self.mats:
            self.mats.append(material)
        return self.mats.index(material)

    def _add(self, bm, material, at=None):
        if at is not None:
            bmesh.ops.transform(bm, matrix=at, verts=bm.verts)
        k = self._slot(material)
        tmp = bpy.data.meshes.new('tmp')
        for f in bm.faces:
            f.material_index = k
        bm.to_mesh(tmp)
        bm.free()
        n = len(self.bm.faces)
        self.bm.from_mesh(tmp)
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[n:]:
            f.material_index = k
        bpy.data.meshes.remove(tmp)
        return self

    def box(self, size, loc, material, bevel=0.0, seg=2, rot=(0, 0, 0), taper=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper:
                taper(v.co)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        return self._add(bm, material, Matrix.LocRotScale(Vector(loc), _euler(rot), None))

    def cyl(self, r, h, loc, material, sides=24, bevel=0.0, seg=2, rot=(0, 0, 0), r2=None, caps=True):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=caps, segments=sides, radius1=r, radius2=r if r2 is None else r2, depth=h)
        if bevel:
            rim = [e for e in bm.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)]
            bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        return self._add(bm, material, Matrix.LocRotScale(Vector(loc), _euler(rot), None))

    def ball(self, r, loc, material, u=14, v=9, scale=(1, 1, 1), rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
        return self._add(bm, material, Matrix.LocRotScale(Vector(loc), _euler(rot), Vector(scale)))

    def lathe(self, points, loc, material, sides=32, rot=(0, 0, 0)):
        """points = [(radius, z), ...] turned round the z axis."""
        bm = bmesh.new()
        rings = []
        for r, z in points:
            if r < 1e-6:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * math.cos(TAU * i / sides), r * math.sin(TAU * i / sides), z)) for i in range(sides)])
        for a, b in zip(rings, rings[1:]):
            for i in range(sides):
                j = (i + 1) % sides
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    bm.faces.new((a[0], b[i], b[j]))
                elif len(b) == 1:
                    bm.faces.new((a[i], a[j], b[0]))
                else:
                    bm.faces.new((a[i], a[j], b[j], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._add(bm, material, Matrix.LocRotScale(Vector(loc), _euler(rot), None))

    def tube(self, path, r, material, sides=8, closed=False, caps=True):
        """A round bar along a list of points. r may be one number or one per point."""
        pts = [Vector(p) for p in path]
        n = len(pts)
        rad = r if isinstance(r, (list, tuple)) else [r] * n
        bm = bmesh.new()
        rings = []
        up = None
        for i, p in enumerate(pts):
            if closed:
                d = (pts[(i + 1) % n] - pts[i - 1]).normalized()
            else:
                d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            if up is None:
                up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
            side = d.cross(up).normalized()
            up = side.cross(d).normalized()
            rings.append([bm.verts.new(p + (side * math.cos(TAU * k / sides) + up * math.sin(TAU * k / sides)) * rad[i]) for k in range(sides)])
        for a, b in list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else []):
            for k in range(sides):
                j = (k + 1) % sides
                bm.faces.new((a[k], a[j], b[j], b[k]))
        if caps and not closed:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._add(bm, material)

    def plate(self, outline, thick, material, core=None, bevel=0.0, inset=0.0, sink=0.0, at=None):
        """A flat piece cut from an outline in x and y. `core` colours a sunken middle."""
        bm = bmesh.new()
        lo = [bm.verts.new((x, y, -thick / 2)) for x, y in outline]
        hi = [bm.verts.new((x, y, thick / 2)) for x, y in outline]
        n = len(outline)
        top, bot = bm.faces.new(hi), bm.faces.new(lo[::-1])
        for i in range(n):
            bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            rim = [e for e in bm.edges if top in e.link_faces or bot in e.link_faces]
            bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
        cores = []
        if core is not None and inset:
            for f in [f for f in bm.faces if abs(f.normal.z) > 0.99 and len(f.verts) >= n]:
                bmesh.ops.inset_region(bm, faces=[f], thickness=inset, depth=-sink, use_even_offset=True)
                cores.append(f.index if False else f)
        if cores:
            k, c = self._slot(material), self._slot(core)
            for f in bm.faces:
                f.material_index = k
            for f in cores:
                f.material_index = c
            if at is not None:
                bmesh.ops.transform(bm, matrix=at, verts=bm.verts)
            tmp = bpy.data.meshes.new('tmp')
            bm.to_mesh(tmp)
            bm.free()
            self.bm.from_mesh(tmp)
            bpy.data.meshes.remove(tmp)
            return self
        return self._add(bm, material, at)

    def grid(self, origin, u, v, nu, nv, material, shape=None):
        """A sheet from origin along u and v. `shape(s, t)` moves each point (used for curtains and floors)."""
        o, u, v = Vector(origin), Vector(u), Vector(v)
        bm = bmesh.new()
        q = [[bm.verts.new(o + u * (i / nu) + v * (j / nv) + (Vector(shape(i / nu, j / nv)) if shape else Vector())) for j in range(nv + 1)] for i in range(nu + 1)]
        for i in range(nu):
            for j in range(nv):
                bm.faces.new((q[i][j], q[i + 1][j], q[i + 1][j + 1], q[i][j + 1]))
        return self._add(bm, material)

    def done(self, parent=None, loc=(0, 0, 0), smooth=32, weighted=True):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-6)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = loc
        if parent:
            ob.parent = parent
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
            _sharp(me, math.radians(smooth))
            if weighted:
                w = ob.modifiers.new('bevel shading', 'WEIGHTED_NORMAL')
                w.keep_sharp = True
        return ob


def _euler(rot):
    from mathutils import Euler
    return Euler(rot).to_quaternion()


def _sharp(me, angle):
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > angle) and len(e.link_faces) == 2
    bm.to_mesh(me)
    bm.free()


def empty(name, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.empty_display_size = 0.1
    if parent:
        ob.parent = parent
    return ob


def tris(obs):
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in obs:
        if o.type == 'MESH':
            m = o.evaluated_get(dg).to_mesh()
            n += sum(len(p.vertices) - 2 for p in m.polygons)
    return n


def export(path, obs, fbx=None, **more):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_animations=False, export_cameras=False, export_lights=False, **more)
    if fbx:
        bpy.ops.export_scene.fbx(filepath=fbx, use_selection=True, use_mesh_modifiers=True, apply_unit_scale=True,
                                 apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_anim=False, mesh_smooth_type='OFF')


def export_json(path, obs, unit=10000, light=()):
    """The same shapes as plain numbers, for the web page. Positions are whole numbers of 1/unit metre, y is up.
    `light` = names of colour layers with baked light, saved as 0 to 255."""
    import json
    dg = bpy.context.evaluated_depsgraph_get()
    out = {'unit': unit, 'parts': {}}
    for o in obs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        nor = me.corner_normals
        layers = [me.color_attributes[n].data for n in light if n in me.color_attributes]
        seen, p, n, m, l, idx = {}, [], [], [], [], []
        for t in me.loop_triangles:
            for k in t.loops:
                v = me.vertices[me.loops[k].vertex_index].co
                q = nor[k].vector
                key = (round(v.x * unit), round(v.z * unit), round(-v.y * unit), round(q.x * 100), round(q.z * 100), round(-q.y * 100), t.material_index) + tuple(min(255, max(0, round(c * 255))) for d in layers for c in d[k].color[:3])
                if key not in seen:
                    seen[key] = len(seen)
                    p += key[:3]
                    n += key[3:6]
                    m.append(key[6])
                    l += key[7:]
                idx.append(seen[key])
        part = {'mats': [s.name for s in me.materials], 'p': p, 'n': n, 'i': idx}
        if len(part['mats']) > 1:
            part['m'] = m
        if layers:
            part['l'] = l
        out['parts'][o.name] = part
        ev.to_mesh_clear()
    with open(path, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    return {k: len(v['p']) // 3 for k, v in out['parts'].items()}


def studio(cam, look, lens=50, size=(960, 540), samples=48, world=(0.01, 0.03, 0.04), lights=()):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'AgX'
    if not s.world:
        s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    bg = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*world, 1)
    bg.inputs[1].default_value = 1
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    co = bpy.data.objects.new('cam', c)
    s.collection.objects.link(co)
    co.location = cam
    co.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    s.camera = co
    made = [co]
    for loc, power, size_, rgb in lights:
        l = bpy.data.lights.new('l', 'AREA')
        l.energy, l.size, l.color = power, size_, rgb
        lo = bpy.data.objects.new('l', l)
        s.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        made.append(lo)
    return made


def shoot(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
