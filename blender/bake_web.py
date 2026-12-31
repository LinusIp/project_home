"""Bakes Cycles light into the models the 3D explorer loads.

    blender -b blender/hovli.blend -P blender/bake_web.py -- cut_G [--size 4096] [--samples 384] [--out models]

Parts: cut_G cut_F cut_B (the floating cutaways) and ext_site ext_G ext_F (the closed house at dusk).
For each part it writes models/<part>.glb (Draco; one mesh per finish, named after it), models/<part>.webp and
<part>-s.webp (the light, half size for phones) and models/<part>.json (the range the light was stored with).
The light map holds light only, without the surface colour: the page multiplies it by its own sharp textures.
Leaves carry their finished colour per corner instead, since a leaf is smaller than a texel.
"""
import bpy, bmesh, json, math, os, sys, time
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index('--') + 1:]
def opt(name, default): return type(default)(argv[argv.index(name) + 1]) if name in argv else default
part, SIZE, SAMPLES = argv[0], opt('--size', 4096), opt('--samples', 384)
OUT = os.path.abspath(opt('--out', os.path.join(HERE, '..', 'models'))); os.makedirs(OUT, exist_ok=True)
ex = json.load(open(os.path.join(HERE, 'villa-extras.json'), encoding='utf-8'))
scene = bpy.context.scene; layer = bpy.context.view_layer
CUT = part.startswith('cut_')
ROOTS = {'ext_site': ('site', 'roof'), 'ext_G': ('full_G',), 'ext_F': ('full_F',)}.get(part, (part,))
GLOW = {'amber', 'holo', 'img_ui0', 'img_ui1', 'img_ui2', 'img_tag0', 'img_tag1', 'led', 'shade', 'bulb', 'fire', 'ledGreen', 'ledBlue', 'headlamp', 'taillamp', 'screen', 'img_film', 'img_flame'}   # shine by themselves
GLASS = {'glass', 'glassLit', 'gh'}
LIVE = {'road'}                                                                                    # lit by the page, like the land around it
LEAVES = {'olea', 'leafA', 'leafB', 'fir'}
SKIP = {'water'}                                                                                  # the page draws this itself
t0 = time.time()
def log(*a): print('[bake %s %4ds]' % (part, time.time() - t0), *a, flush=True)
def V(x, y, h=0.0): return Vector((x - 25.0, 28.0 - y, h))
def fin(o): return o.material_slots[0].material.name.split('.')[0] if o.material_slots and o.material_slots[0].material else ''

# ---------------------------------------------------------------- what is in the picture
for lc in layer.layer_collection.children:
    lc.exclude = lc.name in ({'Studio', 'Cutaway'} if not CUT else {'Site', 'House', 'Basement', 'Landscape', 'Lights_House', 'Lights_Basement', 'Lights_Site', 'Studio'})
targets = []
for r in ROOTS:
    root = bpy.data.objects[r]
    if CUT: root.location = (0, 0, 0)                                                              # back from the exploded view
    targets += [o for o in root.children_recursive if o.type == 'MESH']
layer.update()
if CUT:
    for o in bpy.data.collections['Cutaway'].objects:
        if o.type == 'MESH' and o not in targets: o.hide_render = True
for o in list(bpy.data.objects):
    if o.type == 'MESH' and fin(o) in GLASS: o.visible_shadow = False; o.visible_diffuse = False   # clear glass lets the light through
    if o.type == 'MESH' and fin(o) == 'water': o.hide_render = True
for m in bpy.data.materials:
    if m.name.split('.')[0] in LEAVES:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED' and 'Subsurface Weight' in n.inputs: n.inputs['Subsurface Weight'].default_value = 0

for m in bpy.data.materials:                                                                        # metal has no diffuse light to store, so it is baked as if painted
    for n in (m.node_tree.nodes if m.node_tree else ()):
        if n.type == 'BSDF_PRINCIPLED':
            s = n.inputs['Metallic']
            for l in list(s.links): m.node_tree.links.remove(l)
            s.default_value = 0
if not CUT:                                                                                        # a warm dusk: no violet or blue from the sky, and calmer pool lamps
    for n in scene.world.node_tree.nodes:
        if n.type == 'VALTORGB':
            for e in n.color_ramp.elements:
                r, g, b, a = e.color; k = .3 * r + .59 * g + .11 * b
                if b > .8 * r: e.color = (k * 1.12, k * .98, k * .86, 1)
                elif b > .4 * r: e.color = (r, g * 1.1, b * .8, 1)
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and o.name.startswith('pool light'): o.data.energy *= .38

# ---------------------------------------------------------------- light for a cutaway: no ceiling, so a dim warm dome, one soft key, and the room lights
def light(kind, loc, energy, color, radius=.05, spot=None):
    ld = bpy.data.lights.new('bake light', kind); ld.energy = energy; ld.color = color
    if kind != 'SUN': ld.shadow_soft_size = radius
    if spot: ld.spot_size, ld.spot_blend = spot
    ob = bpy.data.objects.new('bake light', ld); ob.location = loc; scene.collection.objects.link(ob); return ob
if CUT:
    lv = part[-1]; Z = {'G': 0.0, 'F': 3.5, 'B': 0.0}[lv]
    w = bpy.data.worlds.new('Bake dome'); nt = w.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (1.0, .90, .78, 1); bg.inputs['Strength'].default_value = .13; scene.world = w
    sun = light('SUN', V(0, 64, 75), .55, (1.0, .87, .72)); sun.data.angle = math.radians(16); sun.rotation_euler = (V(25, 28, 0) - sun.location).to_track_quat('-Z', 'Y').to_euler()
    for pl in ex['pools']:
        if pl['part'] != part: continue
        x, y, h = pl['p']; i = pl['c'][0]
        if h - Z < .2 and i <= .105: light('SPOT', V(x, y, Z + 2.75), 34.0 if i > .08 else 24.0, (1, .76, .52), .06, (math.radians(92), .85))
    for g in ex['glows']:
        if g['part'] == part: x, y, h = g['p']; light('POINT', V(x, y, h), 30.0 if g['s'] >= .6 else 13.0, (1, .68, .40), .05)
    if lv == 'G':
        for yy in range(24, 42, 3):
            for xx in (20.25, 29.75): light('POINT', V(xx, yy, -.55), 15.0, (.72, .95, 1.0), .06)

# ---------------------------------------------------------------- sort the meshes and get them ready
def only(objs, active=None):
    for o in layer.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    layer.objects.active = active or objs[0]
def flatten(objs):
    for o in objs: m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m
    for o in objs:
        if o.data.users > 1: o.data = o.data.copy()
        o.data.transform(o.matrix_world); o.matrix_world.identity()
targets = [o for o in targets if fin(o) not in SKIP]; flatten(targets)
opaque = [o for o in targets if fin(o) not in GLOW | GLASS | LEAVES | LIVE]
leaves = [o for o in targets if fin(o) in LEAVES]
rest = [o for o in targets if fin(o) in GLOW | GLASS | LIVE]
for o in opaque + rest:
    if not fin(o).startswith('img_'):
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    elif o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'
def tidy(o, cull=False):
    """One skin instead of loose triangles; hard edges kept by angle; undersides nobody sees removed."""
    only([o]); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0002)
    if cull:
        base = min(v.co.z for v in bm.verts)
        low = {'G': 0.0, 'F': 3.5, 'B': 0.0}[part[-1]] if CUT else None
        dead = [f for f in bm.faces if f.normal.z < -.92 and ((CUT and (f.calc_center_median().z < low + .13 or f.calc_center_median().z < base + .02)) or (part == 'ext_site' and f.calc_center_median().z < -.3))]
        bmesh.ops.delete(bm, geom=dead, context='FACES')
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.0001)
    bm.to_mesh(o.data); bm.free(); only([o]); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(33))
for o in rest: tidy(o)
only(opaque); bpy.ops.object.join(); skin = layer.objects.active; skin.name = 'skin'; tidy(skin, cull=True)
log('skin', len(skin.data.polygons), 'faces,', len(skin.material_slots), 'finishes; leaves', sum(len(o.data.polygons) for o in leaves))

# ---------------------------------------------------------------- light-map layout: true to scale, less room for what is hardly seen
me = skin.data; uv = me.uv_layers.new(name='light'); me.uv_layers.active = uv
if 'UVMap' in me.uv_layers: me.uv_layers['UVMap'].active_render = True
only([skin]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
QUIET = {'plinth': .35, 'road': .15, 'grass': .5, 'court': .5, 'extConc': .75, 'roofing': .5, 'base': .3, 'concrete': .8, 'darkStone': .8, 'travertine': .8, 'tyre': .5, 'chest': .8, 'kraft': .7, 'blackMatte': .6}
bm = bmesh.new(); bm.from_mesh(me); lay = bm.loops.layers.uv['light']; names = [s.material.name.split('.')[0] for s in skin.material_slots]
for f in bm.faces:
    k = QUIET.get(names[f.material_index], 1.0)
    if k != 1.0:
        for l in f.loops: l[lay].uv *= k                                                           # the packer moves islands, so scaling about the origin is enough
bm.to_mesh(me); bm.free()
only([skin]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=3.0 / 4096, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')
co = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['light'].data.foreach_get('uv', co); co = co.reshape(-1, 2)
log('packed, uv range', co.min().round(3), co.max().round(3))

# ---------------------------------------------------------------- bake
scene.render.engine = 'CYCLES'; cy = scene.cycles
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    if '--gpu' in argv:
        prefs.compute_device_type = 'OPTIX'; prefs.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in prefs.devices]; cy.device = 'GPU'
    else: cy.device = 'CPU'
except Exception as e: log('device:', e)
cy.samples = SAMPLES; cy.use_adaptive_sampling = False; cy.max_bounces = 6; cy.diffuse_bounces = 4; cy.glossy_bounces = 2; cy.transmission_bounces = 6; cy.transparent_max_bounces = 12
cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 4.0; cy.sample_clamp_direct = 0.0
scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = True
img = bpy.data.images.new('light map', SIZE, SIZE, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
for s in skin.material_slots:
    nt = s.material.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img; n.name = 'bake'
    for q in nt.nodes: q.select = False
    n.select = True; nt.nodes.active = n
only([skin]); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND', use_clear=True, uv_layer='light', target='IMAGE_TEXTURES')
log('light baked')
for s in skin.material_slots: nt = s.material.node_tree; nt.nodes.remove(nt.nodes['bake'])
if leaves:
    for o in leaves:
        while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
        a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = a
    cy.samples = max(48, SAMPLES // 4); only(leaves)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'}, target='VERTEX_COLORS'); log('leaves baked')

px = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(SIZE, SIZE, 4)[..., :3].copy()

def denoise(a):
    """OpenImageDenoise through the compositor, in a scene of its own."""
    src = bpy.data.images.new('noisy', SIZE, SIZE, alpha=False, float_buffer=True); src.colorspace_settings.name = 'Non-Color'
    f = np.ones((SIZE, SIZE, 4), np.float32); f[..., :3] = a; src.pixels.foreach_set(f.ravel()); src.update(); tmp = os.path.join(OUT, part + '-noisy.exr')
    src.filepath_raw = tmp; src.file_format = 'OPEN_EXR'; src.save(); src = bpy.data.images.load(tmp, check_existing=False); src.colorspace_settings.name = 'Non-Color'
    sc = bpy.data.scenes.new('denoise'); sc.render.engine = 'CYCLES'; sc.cycles.samples = 1; sc.cycles.device = 'CPU'; sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.resolution_percentage = 100
    cam = bpy.data.objects.new('dn', bpy.data.cameras.new('dn')); sc.collection.objects.link(cam); sc.camera = cam
    tree = bpy.data.node_groups.new('denoise', 'CompositorNodeTree'); tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); sc.compositing_node_group = tree
    i, d, o = tree.nodes.new('CompositorNodeImage'), tree.nodes.new('CompositorNodeDenoise'), tree.nodes.new('NodeGroupOutput')
    i.image = src; tree.links.new(i.outputs['Image'], d.inputs['Image']); tree.links.new(d.outputs[0], o.inputs[0])
    sc.render.use_compositing = True; sc.view_settings.view_transform = 'Raw' if 'Raw' in [v.identifier for v in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else sc.view_settings.view_transform
    st = sc.render.image_settings; st.file_format = 'OPEN_EXR'; st.color_depth = '32'; st.color_mode = 'RGB'; res = os.path.join(OUT, part + '-clean.exr'); sc.render.filepath = res
    bpy.ops.render.render(write_still=True, scene=sc.name)
    c = bpy.data.images.load(res, check_existing=False); c.colorspace_settings.name = 'Non-Color'; q = np.empty(SIZE * SIZE * 4, np.float32); c.pixels.foreach_get(q)
    for t in (tmp, res): os.remove(t)
    return q.reshape(SIZE, SIZE, 4)[..., :3].copy()
used = px.max(axis=2) > 0
try:
    clean = denoise(px); assert abs(clean[used].mean() / px[used].mean() - 1) < .2, 'the denoiser changed the brightness'
    px = np.where(used[..., None], np.maximum(clean, 0), px); log('denoised')
except Exception as e: log('NOT denoised:', repr(e))

RANGE = float(np.clip(np.percentile(px[used].max(axis=1), 99.6), .8, 6.0))
def save(a, name, q):
    n = a.shape[0]; v = np.clip(a / RANGE, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-8), 1 / 2.4) - .055)
    f = np.ones((n, n, 4), np.float32); f[..., :3] = v; o = bpy.data.images.new(name, n, n, alpha=False); o.colorspace_settings.name = 'Non-Color'; o.pixels.foreach_set(f.ravel()); o.update()
    o.filepath_raw = os.path.join(OUT, name + '.webp'); o.file_format = 'WEBP'; o.save(quality=q)
save(px, part, 88)
half = px.reshape(SIZE // 2, 2, SIZE // 2, 2, 3); m = used.reshape(SIZE // 2, 2, SIZE // 2, 2)[..., None]; save((half * m).sum(axis=(1, 3)) / np.maximum(m.sum(axis=(1, 3)), 1), part + '-s', 84)
log('range', round(RANGE, 2), 'coverage', round(float(used.mean()), 3), 'mean', round(float(px[used].mean()), 3))

# ---------------------------------------------------------------- one mesh per finish, compressed
only([skin]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
skins = [o for o in layer.objects if o.select_get() and o.type == 'MESH']
plain = bpy.data.materials.new('plain'); out = []
for o in skins + rest + leaves:
    n = names[o.data.polygons[0].material_index] if o in skins and len(o.material_slots) > 1 else fin(o)
    if not len(o.data.polygons): continue
    if o in skins and not n.startswith('img_') and 'UVMap' in o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers['UVMap'])
    o.data.materials.clear(); o.data.materials.append(plain); o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32)); out.append((o, n.replace('img_', '')))
for i, (o, n) in enumerate(out): o.name = 'tmp%d' % i
seen = {}
for o, n in out: seen.setdefault(n, []).append(o)
final = []
for n, objs in seen.items():
    only(objs)
    if len(objs) > 1: bpy.ops.object.join()
    a = layer.objects.active; a.name = n; a.data.name = n; final.append(a)
only(final)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, part + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_materials='PLACEHOLDER', export_animations=False,
    export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=16, export_draco_normal_quantization=9, export_draco_texcoord_quantization=15, export_draco_color_quantization=9)
tris = sum(len(f.vertices) - 2 for o in final for f in o.data.polygons)
json.dump({'range': round(RANGE, 4), 'size': SIZE, 'tris': tris, 'finishes': sorted(seen)}, open(os.path.join(OUT, part + '.json'), 'w'))
log('done', tris, 'tris', {f: os.path.getsize(os.path.join(OUT, f)) // 1024 for f in sorted(os.listdir(OUT)) if f.startswith(part)}, 'KB')
