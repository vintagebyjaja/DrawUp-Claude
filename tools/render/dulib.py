"""Small Blender helpers for DrawUp's original architectural renders (photoreal pass + hologram wire pass)."""
import bpy, math, random
from mathutils import Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.view_settings.view_transform = 'AgX'
    try: sc.view_settings.look = 'AgX - Punchy'
    except Exception: pass
    sc.view_settings.exposure = 0.0
    sc.cycles.max_bounces = 6
    sc.cycles.glossy_bounces = 3
    sc.cycles.transmission_bounces = 6
    return sc

def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, transmission=0.0, ior=1.45, emission=None, estrength=0.0, alpha=1.0, noise=None, bump=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Transmission Weight'].default_value = transmission
    b.inputs['IOR'].default_value = ior
    if coat: b.inputs['Coat Weight'].default_value = coat
    if emission:
        b.inputs['Emission Color'].default_value = (*emission, 1)
        b.inputs['Emission Strength'].default_value = estrength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    if noise:
        # subtle color variation + bump so surfaces don't read as CG-flat
        tex = nt.nodes.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value = noise[0]; tex.inputs['Detail'].default_value = 8
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        c2 = tuple(max(0, min(1, x * noise[1])) for x in color)
        ramp.color_ramp.elements[0].color = (*color, 1); ramp.color_ramp.elements[1].color = (*c2, 1)
        nt.links.new(tex.outputs['Fac'], ramp.inputs['Fac']); nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
        if bump:
            bn = nt.nodes.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = bump
            nt.links.new(tex.outputs['Fac'], bn.inputs['Height']); nt.links.new(bn.outputs['Normal'], b.inputs['Normal'])
    return m

def emit_mat(name, color, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*color, 1); e.inputs['Strength'].default_value = strength
    nt.links.new(e.outputs[0], o.inputs[0])
    return m

def box(name, x0, y0, z0, x1, y1, z1, material=None, bevel=0.0, coll=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object; o.name = name
    o.scale = (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0))
    o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new('bv', 'BEVEL'); mod.width = bevel; mod.segments = 2; mod.limit_method = 'ANGLE'
    if material: o.data.materials.append(material)
    if coll: move_to(o, coll)
    return o

def cyl(name, x, y, z0, z1, r, material=None, verts=24, coll=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    o = bpy.context.active_object; o.name = name
    if material: o.data.materials.append(material)
    if coll: move_to(o, coll)
    return o

def collection(name):
    c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c); return c

def move_to(o, c):
    for uc in list(o.users_collection): uc.objects.unlink(o)
    c.objects.link(o)

def tree(name, x, y, h, r, leaf, bark, seed=0, coll=None):
    random.seed(seed)
    t = cyl(name + '_trunk', x, y, 0, h * 0.55, r * 0.07, bark, 8, coll)
    parts = [t]
    for i in range(7):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=r * random.uniform(0.45, 0.7),
            location=(x + random.uniform(-r, r) * 0.5, y + random.uniform(-r, r) * 0.5, h * random.uniform(0.6, 0.95)))
        o = bpy.context.active_object; o.name = f'{name}_c{i}'
        d = o.modifiers.new('d', 'DISPLACE'); tex = bpy.data.textures.new(f'{name}_tx{i}', 'CLOUDS'); tex.noise_scale = 0.22; tex.noise_depth = 2
        d.texture = tex; d.strength = r * 0.45
        o.data.materials.append(leaf)
        bpy.ops.object.shade_smooth()
        if coll: move_to(o, coll)
        parts.append(o)
    return parts

def camera(loc, look, lens=35, shift_x=0.0, shift_y=0.0, dof=None):
    bpy.ops.object.camera_add(location=loc)
    cam = bpy.context.active_object
    d = Vector(look) - Vector(loc)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens; cam.data.shift_x = shift_x; cam.data.shift_y = shift_y
    if dof:
        cam.data.dof.use_dof = True; cam.data.dof.focus_distance = dof[0]; cam.data.dof.aperture_fstop = dof[1]
    bpy.context.scene.camera = cam
    return cam

def sky(sun_elev=10, sun_rot=40, strength=0.6, air=1.0, dust=1.0):
    w = bpy.data.worlds.new('W'); bpy.context.scene.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes['Background']
    s = nt.nodes.new('ShaderNodeTexSky')
    try: s.sky_type = 'NISHITA'
    except Exception: pass
    try:
        s.sun_elevation = math.radians(sun_elev); s.sun_rotation = math.radians(sun_rot)
        s.air_density = air; s.dust_density = dust
    except Exception: pass
    nt.links.new(s.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength
    return w

def sun(elev, rot, strength=3.0, color=(1.0, 0.82, 0.68), angle=1.5):
    bpy.ops.object.light_add(type='SUN')
    l = bpy.context.active_object
    l.rotation_euler = (math.radians(90 - elev), 0, math.radians(rot))
    l.data.energy = strength; l.data.color = color; l.data.angle = math.radians(angle)
    return l

def area(loc, rot, size, energy, color=(1, 0.75, 0.5), shape='RECTANGLE', size_y=None):
    bpy.ops.object.light_add(type='AREA', location=loc, rotation=rot)
    l = bpy.context.active_object; l.data.energy = energy; l.data.color = color
    l.data.shape = shape; l.data.size = size
    if size_y: l.data.size_y = size_y
    try: l.visible_camera = False; l.visible_glossy = False; l.visible_transmission = False
    except Exception: pass
    return l

def render(path, w, h, samples=96, transparent=False):
    sc = bpy.context.scene
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
    sc.cycles.samples = samples
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

def wire_pass(objs, color=(0.33, 0.85, 1.0), strength=6.0, thick=0.035):
    """Turn objects into glowing wireframes (for the hologram pass)."""
    em = emit_mat('holo_wire_%d' % random.randint(0, 99999), color, strength)
    for o in objs:
        if o.type != 'MESH': continue
        o.data.materials.clear(); o.data.materials.append(em)
        for m in list(o.modifiers):
            if m.type in ('BEVEL', 'DISPLACE'): o.modifiers.remove(m)
        wm = o.modifiers.new('wire', 'WIREFRAME'); wm.thickness = thick; wm.use_replace = True; wm.use_even_offset = True
    return em

def grid_lines(name, x0, x1, y0, y1, step, z=0.01, thick=0.02, mat_=None, coll=None):
    objs = []
    x = x0
    while x <= x1 + 1e-6:
        objs.append(box(f'{name}_x{x:.1f}', x - thick / 2, y0, z, x + thick / 2, y1, z + thick, mat_, coll=coll)); x += step
    y = y0
    while y <= y1 + 1e-6:
        objs.append(box(f'{name}_y{y:.1f}', x0, y - thick / 2, z, x1, y + thick / 2, z + thick, mat_, coll=coll)); y += step
    return objs
