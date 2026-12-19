"""Render the data-centre kit (plinth, floors, roof) with Blender Cycles.

Every piece is shot with the same orthographic isometric camera, so a building is
made in the browser by stacking flat images FLOOR_PX apart. Floors have no ceiling:
the slab of the floor above covers them, and lifting it shows the server hall.

Usage: blender -b -P render.py -- OUT_DIR [--only NAME_PREFIX] [--samples N]
"""

import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

FRAME_W, FRAME_H = 800, 720
PX_PER_UNIT = 250
ORIGIN_DROP = 130
FLOOR_PX = 88
ELEVATION = math.radians(30)
FLOOR_H = FLOOR_PX / (PX_PER_UNIT * math.cos(ELEVATION))
W, D = 2.2, 1.6  # footprint
SLAB = 0.055
LEVELS = 4  # window brightness steps, from a quiet day to a busy one
VARIANTS = 2

STYLES = {
    # fin colour, metalness, window light, status light
    "devops": dict(fin=(0.42, 0.21, 0.10), metal=0.85, glow=(1.0, 0.62, 0.30), led=(1.0, 0.55, 0.18), fins=15),
    "cloud": dict(fin=(0.62, 0.68, 0.72), metal=0.7, glow=(0.62, 0.83, 1.0), led=(0.35, 0.75, 1.0), fins=8),
    "ai": dict(fin=(0.24, 0.30, 0.27), metal=0.6, glow=(0.66, 1.0, 0.78), led=(0.30, 1.0, 0.58), fins=15),
}


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=0.5, metal=0.0, emit=None, strength=0.0, noise=0.0, transmission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Transmission Weight"].default_value = transmission
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    if noise:
        # Two scales of grime plus a fine bump: what stops concrete looking like plastic.
        coord = nodes.new("ShaderNodeTexCoord")
        big = nodes.new("ShaderNodeTexNoise")
        big.inputs["Scale"].default_value = 4
        big.inputs["Detail"].default_value = 10
        fine = nodes.new("ShaderNodeTexNoise")
        fine.inputs["Scale"].default_value = 90
        fine.inputs["Detail"].default_value = 4
        ramp = nodes.new("ShaderNodeMapRange")
        ramp.inputs["From Min"].default_value = 0.3
        ramp.inputs["From Max"].default_value = 0.7
        ramp.inputs["To Min"].default_value = 1 - noise
        ramp.inputs["To Max"].default_value = 1 + noise * 0.4
        mul = nodes.new("ShaderNodeVectorMath")
        mul.operation = "SCALE"
        mul.inputs[0].default_value = color
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.25
        bump.inputs["Distance"].default_value = 0.01
        links.new(coord.outputs["Object"], big.inputs["Vector"])
        links.new(coord.outputs["Object"], fine.inputs["Vector"])
        links.new(big.outputs["Fac"], ramp.inputs["Value"])
        links.new(ramp.outputs["Result"], mul.inputs["Scale"])
        links.new(mul.outputs["Vector"], b.inputs["Base Color"])
        links.new(fine.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def lit_room(name, color, power, seed):
    """A window onto a lit room: brightest at the ceiling, uneven, never a flat sticker."""
    m = material(name, (0.03, 0.03, 0.03), 0.12, emit=color, strength=power)
    nodes, links = m.node_tree.nodes, m.node_tree.links

    def remap(lo, hi, to_lo, to_hi):
        n = nodes.new("ShaderNodeMapRange")
        for key, value in (("From Min", lo), ("From Max", hi), ("To Min", to_lo), ("To Max", to_hi)):
            n.inputs[key].default_value = value
        return n

    coord = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    rise = remap(SLAB, FLOOR_H, 0.10, 1.0)
    patch = nodes.new("ShaderNodeTexNoise")
    patch.noise_dimensions = "4D"
    patch.inputs["W"].default_value = seed
    patch.inputs["Scale"].default_value = 9
    spread = remap(0.35, 0.65, 0.35, 1.25)
    mix, gain = nodes.new("ShaderNodeMath"), nodes.new("ShaderNodeMath")
    mix.operation = gain.operation = "MULTIPLY"
    gain.inputs[1].default_value = power
    links.new(coord.outputs["Object"], sep.inputs["Vector"])
    links.new(coord.outputs["Object"], patch.inputs["Vector"])
    links.new(sep.outputs["Z"], rise.inputs["Value"])
    links.new(patch.outputs["Fac"], spread.inputs["Value"])
    links.new(rise.outputs["Result"], mix.inputs[0])
    links.new(spread.outputs["Result"], mix.inputs[1])
    links.new(mix.outputs["Value"], gain.inputs[0])
    links.new(gain.outputs["Value"], nodes["Principled BSDF"].inputs["Emission Strength"])
    return m


def box(x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    verts = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new("box")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    o = bpy.data.objects.new("box", mesh)
    o.data.materials.append(mat)
    bpy.context.collection.objects.link(o)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    return o


def cylinder(x, y, z0, z1, r, mat, verts=32):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2), vertices=verts)
    o = bpy.context.object
    o.data.materials.append(mat)
    return o


def stage(samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.02
    s.cycles.use_denoising = False
    s.cycles.sample_clamp_indirect = 4
    s.cycles.max_bounces = 8
    s.cycles.seed = 7
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = FRAME_W, FRAME_H
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = 0.35

    world = bpy.data.worlds.new("dusk")
    s.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.20, 0.29, 0.42, 1)
    bg.inputs["Strength"].default_value = 0.55

    # The warm key comes from the upper left, where the black hole sits on the site.
    sun = bpy.data.lights.new("key", "SUN")
    sun.energy = 3.0
    sun.color = (1.0, 0.80, 0.60)
    sun.angle = math.radians(6)
    o = bpy.data.objects.new("key", sun)
    o.rotation_euler = Vector((0.25, 0.95, -0.75)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)

    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = FRAME_W / PX_PER_UNIT
    c = bpy.data.objects.new("cam", cam)
    direction = Vector((math.cos(math.radians(-45)) * math.cos(ELEVATION),
                        math.sin(math.radians(-45)) * math.cos(ELEVATION), math.sin(ELEVATION)))
    # The footprint centre at z=0 lands ORIGIN_DROP px below the frame centre.
    up = Vector((0, 0, 1)) - direction * direction.z
    up.normalize()
    c.location = direction * 20 + up * (ORIGIN_DROP / PX_PER_UNIT)
    c.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    bpy.context.collection.objects.link(c)
    s.camera = c


def common():
    return dict(
        concrete=material("concrete", (0.46, 0.45, 0.43), 0.85, noise=0.35),
        dark=material("dark", (0.035, 0.04, 0.045), 0.45, 0.3),
        steel=material("steel", (0.55, 0.56, 0.57), 0.32, 0.95, noise=0.15),
        floor=material("raised-floor", (0.20, 0.21, 0.22), 0.5, 0.1, noise=0.2),
        rack=material("rack", (0.028, 0.031, 0.035), 0.35, 0.6),
    )


def floor(style, level, variant):
    st, m = STYLES[style], common()
    rng = random.Random(f"{style}-{variant}")
    lit = [0.12, 0.38, 0.72, 1.0][level]
    fin = material("fin", st["fin"], 0.38, st["metal"], noise=0.2)
    x1, y1 = W / 2, D / 2
    top = FLOOR_H
    box(-x1, x1, -y1, y1, 0, SLAB, m["concrete"], 0.008)
    inset = 0.07
    ix, iy = x1 - inset, y1 - inset
    box(-ix, ix, -iy, iy, SLAB, SLAB + 0.006, m["floor"])
    # Far walls, only ever seen from inside when the floor is opened.
    box(-ix, -ix + 0.02, -iy, iy, SLAB, top, m["dark"])
    box(-ix, ix, iy - 0.02, iy, SLAB, top, m["dark"])

    # Two camera-facing facades: -Y (left on screen) and +X (right on screen).
    def facade(length, place):
        bays = 8 if length > 1.8 else 6
        step = length / bays
        for i in range(bays):
            a, b = -length / 2 + i * step, -length / 2 + (i + 1) * step
            on = rng.random() < 0.35 + 0.65 * lit
            power = (1.5 * lit + 0.12) * rng.uniform(0.55, 1.1) if on else 0.03
            louvre = rng.random() < 0.16
            if louvre:
                for k in range(7):
                    z = SLAB + 0.03 + k * (top - SLAB - 0.04) / 7
                    place(a + 0.012, b - 0.012, 0.0, 0.03, z, z + 0.022, m["steel"])
                place(a, b, 0.035, 0.045, SLAB, top, m["dark"])
                continue
            # Light sits behind a server silhouette, so windows read as rooms, not stickers.
            glow = lit_room("glow", st["glow"], power, rng.uniform(0, 50))
            glass = material("glass", (0.05, 0.07, 0.08), 0.08, 0.0, emit=st["glow"], strength=power * 0.06)
            place(a, b, 0.02, 0.026, SLAB, SLAB + 0.10, glass)
            place(a, b, 0.02, 0.026, SLAB + 0.10, top - 0.05, glow)
            place(a, b, 0.016, 0.03, top - 0.05, top, m["dark"])
            for _ in range(rng.randint(1, 3)):
                c = rng.uniform(a + 0.02, b - 0.06)
                h = rng.uniform(0.12, 0.24)
                place(c, c + rng.uniform(0.025, 0.05), 0.012, 0.02, SLAB, SLAB + h, m["rack"])
        for i in range(st["fins"] + 1):
            c = -length / 2 + i * length / st["fins"]
            place(c - 0.008, c + 0.008, -0.035, 0.02, SLAB, top, fin)
        place(-length / 2, length / 2, -0.012, 0.02, SLAB + 0.095, SLAB + 0.107, fin)

    facade(2 * ix, lambda a, b, o0, o1, z0, z1, mat: box(a, b, -iy + o0, -iy + o1, z0, z1, mat))
    facade(2 * iy, lambda a, b, o0, o1, z0, z1, mat: box(ix - o1, ix - o0, a, b, z0, z1, mat))
    for sx, sy in ((-ix, -iy), (ix, -iy), (ix, iy)):
        box(sx - 0.03, sx + 0.03, sy - 0.03, sy + 0.03, SLAB, top, m["concrete"], 0.005)

    # The server hall.
    led = material("led", (0.01, 0.01, 0.01), 0.3, emit=st["led"], strength=5 * (0.25 + lit))
    blue = material("led2", (0.01, 0.01, 0.01), 0.3, emit=(0.7, 0.85, 1.0), strength=4 * (0.2 + lit))
    strip = material("strip", (0.8, 0.8, 0.8), 0.5, emit=st["glow"], strength=2.5 * (0.15 + lit))
    for row in range(3):
        y = -0.46 + row * 0.42
        for i in range(9):
            x = -0.86 + i * 0.185
            if rng.random() < 0.08:
                continue
            h = SLAB + 0.27
            box(x, x + 0.165, y, y + 0.17, SLAB, h, m["rack"], 0.004)
            for k in range(9):
                z = SLAB + 0.035 + k * 0.025
                if rng.random() < 0.3 + 0.6 * lit:
                    lx = x + rng.uniform(0.015, 0.09)
                    box(lx, lx + rng.uniform(0.02, 0.05), y - 0.003, y, z, z + 0.007, led if rng.random() < 0.75 else blue)
            box(x + 0.02, x + 0.145, y + 0.03, y + 0.045, h, h + 0.004, strip)
        box(-0.88, 0.82, y + 0.09, y + 0.12, SLAB + 0.285, SLAB + 0.30, m["steel"])

    # Stands in for the floor above: shades the facade, unseen by the camera.
    lid = box(-x1, x1, -y1, y1, top + 0.10, top + 0.12, m["concrete"])
    lid.visible_camera = False


def roof(style, _level, _variant):
    st, m = STYLES[style], common()
    fin = material("fin", st["fin"], 0.38, st["metal"], noise=0.2)
    gravel = material("gravel", (0.27, 0.27, 0.26), 0.95, noise=0.5)
    led = material("beacon", (0.1, 0, 0), 0.3, emit=(1.0, 0.22, 0.12), strength=14)
    x1, y1 = W / 2, D / 2
    box(-x1, x1, -y1, y1, 0, SLAB, m["concrete"], 0.008)
    box(-x1 + 0.05, x1 - 0.05, -y1 + 0.05, y1 - 0.05, SLAB, SLAB + 0.008, gravel)
    for a in ((-x1, x1, -y1, -y1 + 0.045), (-x1, x1, y1 - 0.045, y1), (-x1, -x1 + 0.045, -y1 + 0.045, y1 - 0.045), (x1 - 0.045, x1, -y1 + 0.045, y1 - 0.045)):
        box(*a, SLAB, SLAB + 0.07, m["concrete"])
    for i in range(4):  # chillers with fan grilles
        x = -0.86 + i * 0.36
        for y in (-0.52, -0.06):
            box(x, x + 0.28, y, y + 0.34, SLAB + 0.03, SLAB + 0.20, m["steel"], 0.01)
            for k in range(6):
                box(x - 0.002, x + 0.282, y - 0.004, y, SLAB + 0.05 + k * 0.023, SLAB + 0.06 + k * 0.023, m["dark"])
                box(x + 0.28, x + 0.284, y + 0.02, y + 0.32, SLAB + 0.05 + k * 0.023, SLAB + 0.06 + k * 0.023, m["dark"])
            for fy in (0.09, 0.25):
                cylinder(x + 0.14, y + fy, SLAB + 0.20, SLAB + 0.225, 0.075, m["dark"])
                cylinder(x + 0.14, y + fy, SLAB + 0.20, SLAB + 0.232, 0.018, m["steel"], 12)
                for b in range(5):
                    blade = box(-0.065, 0.065, -0.008, 0.008, 0, 0.003, m["steel"])
                    blade.location = (x + 0.14, y + fy, SLAB + 0.226)
                    blade.rotation_euler = (0, 0, b * math.pi / 5)
    box(-0.86, 0.30, 0.36, 0.64, SLAB, SLAB + 0.26, m["concrete"], 0.008)  # plant room
    box(-0.80, -0.62, 0.352, 0.36, SLAB, SLAB + 0.19, fin)
    for i in range(3):
        box(-0.45 + i * 0.22, -0.31 + i * 0.22, 0.352, 0.36, SLAB + 0.08, SLAB + 0.19, m["steel"])
    for px in (0.62, 0.72, 0.82):  # pipework
        cylinder(px, 0.1, SLAB, SLAB + 0.10, 0.022, m["steel"], 16)
        box(px - 0.016, px + 0.016, -0.5, 0.1, SLAB + 0.085, SLAB + 0.117, m["steel"], 0.01)
    cylinder(0.72, 0.55, SLAB, SLAB + 0.85, 0.012, m["steel"], 12)
    cylinder(0.72, 0.55, SLAB, SLAB + 0.45, 0.02, m["steel"], 12)
    for z in (0.5, 0.62, 0.74):
        box(0.64, 0.80, 0.545, 0.555, SLAB + z, SLAB + z + 0.01, m["steel"])
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.02, location=(0.72, 0.55, SLAB + 0.87))
    bpy.context.object.data.materials.append(led)


def plinth(style, _level, _variant):
    st, m = STYLES[style], common()
    paving = material("paving", (0.16, 0.17, 0.18), 0.9, noise=0.45)
    grass = material("grass", (0.055, 0.085, 0.05), 1.0, noise=0.6)
    leaf = material("leaf", (0.06, 0.12, 0.06), 0.9, noise=0.6)
    lamp = material("lamp", (1, 1, 1), 0.5, emit=(1.0, 0.78, 0.5), strength=18)
    gx, gy = W / 2 + 0.17, D / 2 + 0.17
    rng = random.Random(style)
    # Sits below z=0 so the first floor lands on it.
    box(-gx, gx, -gy, gy, -0.09, -0.03, m["concrete"], 0.015)
    box(-gx + 0.02, gx - 0.02, -gy + 0.02, gy - 0.02, -0.03, -0.015, paving)
    box(-W / 2 - 0.02, W / 2 + 0.02, -D / 2 - 0.02, D / 2 + 0.02, -0.015, 0.0, m["concrete"], 0.004)
    for x0 in (-1.0, 0.35):
        box(x0, x0 + 0.6, -gy + 0.035, -gy + 0.125, -0.015, 0.0, grass, 0.004)
        for _ in range(5):
            x, r = x0 + rng.uniform(0.05, 0.55), rng.uniform(0.03, 0.05)
            bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=3, location=(x, -gy + 0.08, r * 0.8))
            o = bpy.context.object
            o.data.materials.append(leaf)
            tex = bpy.data.textures.new("t", "CLOUDS")
            tex.noise_scale = 0.02
            d = o.modifiers.new("d", "DISPLACE")
            d.texture, d.strength = tex, 0.03
    for y in (-0.6, 0.0, 0.6):
        cylinder(gx - 0.08, y, -0.015, 0.10, 0.006, m["steel"], 10)
        box(gx - 0.095, gx - 0.065, y - 0.015, y + 0.015, 0.10, 0.108, lamp)


def jobs():
    for style in STYLES:
        yield f"{style}-plinth", plinth, (style, 0, 0)
        yield f"{style}-roof", roof, (style, 0, 0)
        for level in range(LEVELS):
            for variant in range(VARIANTS):
                yield f"{style}-floor-{level}{'ab'[variant]}", floor, (style, level, variant)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("out", type=Path)
    p.add_argument("--only", default="")
    p.add_argument("--samples", type=int, default=384)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:])
    a.out.mkdir(parents=True, exist_ok=True)
    for name, build, args in jobs():
        if not name.startswith(a.only):
            continue
        clear()
        stage(a.samples)
        build(*args)
        bpy.context.scene.render.filepath = str(a.out / f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print("rendered", name, flush=True)


main()
