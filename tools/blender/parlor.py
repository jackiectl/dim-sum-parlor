"""Build the Dim Sum Parlor greybox and export it as glTF.

    module load blender/4.0.2
    blender --background --python tools/blender/parlor.py -- --render --export

Everything here is parametric: the parlor is described by LAYOUT below, and the
builders read from it. Nothing about the scene assumes how many projects exist —
the cart carries whatever profile.json holds, so geometry never grows with
content (see personal_website/CLAUDE.md, iron law B).

Units are metres while modelling, because lighting and Cycles both misbehave at
millimetre scale. The root is scaled by MM at export so the .glb lands in the
same unit system as the upstream room, whose camera keyframes are in mm.
"""

import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

MM = 1000.0  # metres -> millimetres, applied to the root on export

HERE = os.path.dirname(os.path.realpath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT_MODEL = os.path.join(REPO, "static", "models", "Parlor")
OUT_RENDER = os.path.join(REPO, "tools", "blender", "preview")


# --------------------------------------------------------------------------
# Layout
# --------------------------------------------------------------------------
# +X right, +Z up (Blender), -Y is deeper into the room, +Y toward the entrance.
# The guest stands near the door at +Y and looks toward the back counter at -Y.

# A real yum cha hall is crowded and loud, not a gallery. The room is kept tight
# on purpose — 6.6 x 5.6 m — so the props crowd the guest instead of floating in
# a void. If it ever feels roomy, it is wrong.
LAYOUT = {
    "room": {"w": 6.6, "d": 5.6, "h": 3.2},
    "counter": {"pos": (0.0, -2.25, 0.0), "w": 4.6, "d": 0.65, "h": 1.05},
    # The steamer stack is the .sum(dim=-1) joke made physical: a column of
    # baskets that reduces to one person. Height is a count, not a constant.
    "steamers": {"pos": (-1.45, -2.25, 1.05), "count": 7, "r": 0.22, "h": 0.10},
    # Crockery shelves behind the counter — pure scenery, but they stop the back
    # wall from reading as a blank gallery flat.
    "shelves": {"pos": (0.0, -2.72, 0.0), "w": 4.4, "rows": (1.32, 1.68),
                "cups": 14},
    # Menu board — About / Skills / Experience. On the LEFT wall, not the back
    # one: a real parlor chalks its menu on the side wall, and the back wall has
    # to stay clear for the neon and the crockery.
    "menu": {"pos": (-3.26, -0.5, 1.90), "w": 2.2, "h": 1.25,
             "rot": (0, 0, math.radians(90))},
    # Dim sum cart — the projects. Rolls in from the left; a new cart is a page.
    "cart": {"pos": (-2.0, 0.55, 0.0), "w": 1.0, "d": 0.62, "h": 0.85},
    # Tea tables. The first one is where the guest sits, and carries the teapot.
    "tables": [
        {"pos": (0.6, 0.0, 0.0), "r": 0.68, "h": 0.75, "stools": 4, "teapot": True},
        {"pos": (1.95, 1.65, 0.0), "r": 0.50, "h": 0.75, "stools": 3},
    ],
    "teapot": {"r": 0.13},
    # Newspaper rack — "一盅兩件睇報紙", links out to the 2D site.
    "rack": {"pos": (3.0, -0.5, 0.0), "w": 0.5, "h": 1.4},
    # Mahjong table — credits / easter egg.
    "mahjong": {"pos": (2.15, -1.5, 0.0), "w": 0.95, "h": 0.72},
    # Soup pot — Publications. Empty today, says "In preparation" (iron law B).
    "soup": {"pos": (1.65, -2.25, 1.05), "r": 0.26, "h": 0.28},
    "door": {"pos": (0.0, 2.8, 0.0), "w": 1.5, "h": 2.15},
    "lamps": [(-1.95, 0.4, 2.70), (0.6, -0.1, 2.70), (2.15, -1.4, 2.70)],
    "fan": {"pos": (0.0, 1.7, 3.05), "r": 0.62},
    # Neon. Back wall, dead centre, above the counter — this is the shop sign,
    # and it is the first thing you see through the door. The small line under it
    # is the punchline: a stack of steamers reduced along the last dimension.
    "neon": [
        {"name": "neonDimSum", "pos": (0.0, -2.73, 2.74), "w": 1.4, "h": 0.40},
        {"name": "neonSumDim", "pos": (0.0, -2.73, 2.40), "w": 1.1, "h": 0.14},
        {"name": "neonYumCha", "pos": (3.26, 1.0, 2.20), "w": 0.85, "h": 0.28,
         "rot": (0, 0, math.radians(90))},
    ],
}

# Greybox palette. Not final art — just enough contrast to read the blockout,
# and to tell interactive props from scenery at a glance.
PALETTE = {
    "shell": (0.62, 0.60, 0.57),      # floor, walls, ceiling
    "wood": (0.45, 0.30, 0.19),       # counter, table, rack
    "prop": (0.75, 0.72, 0.66),       # steamers, teapot, pot
    "hot": (0.85, 0.24, 0.20),        # interactive: cart, menu, teapot, rack
    "neon": (0.95, 0.35, 0.45),
    "metal": (0.30, 0.31, 0.33),
}


# --------------------------------------------------------------------------
# Blender helpers
# --------------------------------------------------------------------------

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"


def material(name, rgb, emit=0.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.75
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return mat


def paint(obj, key, emit=0.0):
    obj.data.materials.clear()
    obj.data.materials.append(material(f"m_{key}", PALETTE[key], emit))
    return obj


def box(name, center, size, key="shell", rot=None, parent=None, emit=0.0):
    """Axis-aligned box given its centre and full extents."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = Vector(size)
    if rot:
        obj.rotation_euler = rot
    paint(obj, key, emit)
    if parent:
        set_parent(obj, parent)
    return obj


def cylinder(name, center, r, h, key="prop", verts=32, rot=None, parent=None, emit=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=center, vertices=verts)
    obj = bpy.context.active_object
    obj.name = name
    if rot:
        obj.rotation_euler = rot
    paint(obj, key, emit)
    if parent:
        set_parent(obj, parent)
    return obj


def sphere(name, center, r, key="prop", parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=center, segments=24, ring_count=12)
    obj = bpy.context.active_object
    obj.name = name
    paint(obj, key)
    if parent:
        set_parent(obj, parent)
    return obj


def empty(name, location=(0, 0, 0)):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=location)
    obj = bpy.context.active_object
    obj.name = name
    return obj


def set_parent(child, parent):
    """Parent without moving the child.

    Blender treats a child's location as relative to its parent, so a bare
    `child.parent = p` silently adds the parent's offset on top — props authored
    in world space end up at double their coordinates. The inverse matrix cancels
    that out, which is what the Parent operator does under the hood.
    """
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


# --------------------------------------------------------------------------
# Builders — one per prop, each returns its root so the exporter can find it
# --------------------------------------------------------------------------

def build_shell(root):
    w, d, h = (LAYOUT["room"][k] for k in ("w", "d", "h"))
    t = 0.1  # wall thickness
    box("floor", (0, 0, -t / 2), (w, d, t), "shell", parent=root)
    box("ceiling", (0, 0, h + t / 2), (w, d, t), "shell", parent=root)
    box("wallBack", (0, -d / 2 - t / 2, h / 2), (w, t, h), "shell", parent=root)
    box("wallLeft", (-w / 2 - t / 2, 0, h / 2), (t, d, h), "shell", parent=root)
    box("wallRight", (w / 2 + t / 2, 0, h / 2), (t, d, h), "shell", parent=root)

    # Front wall, split around the doorway so the guest has somewhere to enter.
    dw, dh = LAYOUT["door"]["w"], LAYOUT["door"]["h"]
    side = (w - dw) / 2
    for sign in (-1, 1):
        box(f"wallFront{'L' if sign < 0 else 'R'}",
            (sign * (dw / 2 + side / 2), d / 2 + t / 2, h / 2),
            (side, t, h), "shell", parent=root)
    box("wallFrontTop", (0, d / 2 + t / 2, dh + (h - dh) / 2),
        (dw, t, h - dh), "shell", parent=root)


def build_counter(root):
    c = LAYOUT["counter"]
    x, y, z = c["pos"]
    box("counter", (x, y, z + c["h"] / 2), (c["w"], c["d"], c["h"]), "wood", parent=root)

    # Steamer stack. A basket is a squat cylinder; the lid is one more on top.
    s = LAYOUT["steamers"]
    sx, sy, sz = s["pos"]
    stack = empty("steamerStack", (sx, sy, sz))
    set_parent(stack, root)
    for i in range(s["count"]):
        cylinder(f"steamer{i}", (sx, sy, sz + s["h"] * (i + 0.5)),
                 s["r"], s["h"] * 0.92, "prop", parent=stack)
    cylinder("steamerLid", (sx, sy, sz + s["h"] * s["count"] + 0.03),
             s["r"] * 1.04, 0.06, "prop", parent=stack)

    # Soup pot — Publications. Interactive, so it wears the hot colour.
    p = LAYOUT["soup"]
    px, py, pz = p["pos"]
    cylinder("soupPot", (px, py, pz + p["h"] / 2), p["r"], p["h"], "metal", parent=root)
    cylinder("soupPotLid", (px, py, pz + p["h"] + 0.02), p["r"] * 1.05, 0.04,
             "hot", parent=root)


def build_menu(root):
    """Wall menu — About / Skills / Experience. One quad, texture swaps per page."""
    m = LAYOUT["menu"]
    x, y, z = m["pos"]
    rot = m.get("rot")
    board = box("menuBoard", (x, y, z), (m["w"], 0.06, m["h"]), "wood",
                rot=rot, parent=root)

    # Stand the face proud of the board, toward the middle of the room. Deriving
    # the offset from the room centre rather than hardcoding an axis means the
    # board can be re-hung on any wall by editing LAYOUT alone.
    inward = Vector((-x, -y, 0.0))
    inward.normalize()
    off = inward * 0.04

    # The face is what actually takes the CanvasTexture at runtime.
    box("menuFace", (x + off.x, y + off.y, z),
        (m["w"] * 0.94, 0.01, m["h"] * 0.9), "hot", rot=rot, parent=board)
    return board


def build_cart(root):
    """Dim sum cart — the projects. The cart IS the pager: one cartful per page."""
    c = LAYOUT["cart"]
    x, y, z = c["pos"]
    w, d, h = c["w"], c["d"], c["h"]
    cart = empty("cart", (x, y, z))
    set_parent(cart, root)

    box("cartBody", (x, y, z + h * 0.55), (w, d, h * 0.5), "wood", parent=cart)
    box("cartTop", (x, y, z + h + 0.02), (w * 1.05, d * 1.05, 0.04), "wood", parent=cart)
    box("cartShelf", (x, y, z + 0.22), (w * 0.9, d * 0.9, 0.03), "wood", parent=cart)

    for sx in (-1, 1):
        for sy in (-1, 1):
            cylinder(f"cartWheel{'L' if sx < 0 else 'R'}{'F' if sy > 0 else 'B'}",
                     (x + sx * w * 0.4, y + sy * d * 0.38, z + 0.07),
                     0.07, 0.04, "metal", verts=16,
                     rot=(0, math.radians(90), 0), parent=cart)

    # Push handle — the thing you grab to page to the next cart.
    box("cartHandle", (x, y + d * 0.6, z + h * 0.9), (w * 0.9, 0.04, 0.04),
        "metal", parent=cart)

    # Baskets on the cart. Each one is a project slot; the count here is just how
    # many fit on a cart, NOT how many projects exist — the cart re-dresses itself.
    #
    # The 0.35 spacing is set by the price card that stands behind each basket,
    # not by the basket: the cards are 330 mm wide and would overlap at a tighter
    # pitch. Change one and you must change the other (Content.ts, LID_LABEL).
    slots = [(-0.35, 0.0), (0.0, 0.0), (0.35, 0.0)]
    for i, (ox, oy) in enumerate(slots):
        bx, by, bz = x + ox, y + oy, z + h + 0.04
        cylinder(f"cartBasket{i}", (bx, by, bz + 0.05), 0.14, 0.10, "prop", parent=cart)
        # Lid face: this is the quad the project's CanvasTexture lands on.
        cylinder(f"cartBasketLid{i}", (bx, by, bz + 0.11), 0.145, 0.02, "hot", parent=cart)
    return cart


def build_tables(root):
    """Every tea table, plus the teapot on whichever one the guest sits at."""
    pot = None
    for ti, t in enumerate(LAYOUT["tables"]):
        x, y, z = t["pos"]
        r, h = t["r"], t["h"]
        cylinder(f"tableTop{ti}", (x, y, z + h), r, 0.05, "wood", parent=root)
        cylinder(f"tableLeg{ti}", (x, y, z + h / 2), 0.08, h, "metal", parent=root)
        cylinder(f"tableFoot{ti}", (x, y, z + 0.02), r * 0.42, 0.04, "metal", parent=root)

        n = t["stools"]
        for i in range(n):
            a = math.radians(45 + i * (360 / n))
            sx, sy = x + math.cos(a) * (r + 0.42), y + math.sin(a) * (r + 0.42)
            cylinder(f"stool{ti}_{i}", (sx, sy, 0.46), 0.17, 0.05, "wood", parent=root)
            cylinder(f"stoolLeg{ti}_{i}", (sx, sy, 0.22), 0.05, 0.44, "metal",
                     verts=12, parent=root)

        if t.get("teapot"):
            pot = build_teapot(root, (x, y, z + h))
    return pot


def build_teapot(root, base):
    """Teapot — Contact. Clicking lifts the lid; in a parlor a lifted lid means
    "refill this", which is exactly the gesture for "get in touch"."""
    px, py, pz = base
    r = LAYOUT["teapot"]["r"]
    pot = empty("teapot", (px, py, pz))
    set_parent(pot, root)
    sphere("teapotBody", (px, py, pz + r * 0.9), r, "hot", parent=pot)
    cylinder("teapotSpout", (px + r * 1.1, py, pz + r * 1.0), 0.025, r * 0.9, "hot",
             verts=12, rot=(0, math.radians(70), 0), parent=pot)
    bpy.ops.mesh.primitive_torus_add(
        location=(px - r * 1.05, py, pz + r * 1.0),
        major_radius=r * 0.5, minor_radius=0.018,
        rotation=(0, math.radians(90), 0))
    handle = bpy.context.active_object
    handle.name = "teapotHandle"
    paint(handle, "hot")
    set_parent(handle, pot)
    # Lid is a separate object on purpose — it has to animate open by itself.
    cylinder("teapotLid", (px, py, pz + r * 1.75), r * 0.45, 0.03, "hot", parent=pot)
    return pot


def build_shelves(root):
    """Crockery shelves behind the counter. Scenery only — they exist so the back
    wall reads as a working kitchen rather than a blank flat."""
    s = LAYOUT["shelves"]
    x, y, _ = s["pos"]
    w = s["w"]
    for ri, z in enumerate(s["rows"]):
        box(f"shelf{ri}", (x, y, z), (w, 0.26, 0.04), "wood", parent=root)
        # Stacked bowls and cups, spaced evenly along the plank.
        for i in range(s["cups"]):
            cx = x - w / 2 + w * (i + 0.5) / s["cups"]
            cylinder(f"shelfCup{ri}_{i}", (cx, y, z + 0.08), 0.055, 0.11,
                     "prop", verts=12, parent=root)


def build_fan(root):
    """Ceiling fan. Spins in the web app — the parlor should never feel still."""
    f = LAYOUT["fan"]
    x, y, z = f["pos"]
    fan = empty("ceilingFan", (x, y, z))
    set_parent(fan, root)
    cylinder("fanRod", (x, y, z + 0.16), 0.02, 0.30, "metal", verts=8, parent=fan)
    cylinder("fanHub", (x, y, z), 0.09, 0.07, "metal", parent=fan)
    for i in range(4):
        a = i * math.pi / 2
        box(f"fanBlade{i}",
            (x + math.cos(a) * f["r"] * 0.55, y + math.sin(a) * f["r"] * 0.55, z),
            (f["r"], 0.16, 0.015), "wood",
            rot=(0, math.radians(6), a), parent=fan)
    return fan


def build_rack(root):
    """Newspaper rack — the way out to the 2D site."""
    r = LAYOUT["rack"]
    x, y, z = r["pos"]
    box("rackPost", (x, y, z + r["h"] / 2), (0.06, 0.06, r["h"]), "metal", parent=root)
    for i in range(3):
        box(f"rackPaper{i}", (x, y, z + 0.55 + i * 0.28),
            (r["w"], 0.34, 0.02), "hot",
            rot=(math.radians(-12), 0, 0), parent=root)


def build_mahjong(root):
    m = LAYOUT["mahjong"]
    x, y, z = m["pos"]
    box("mahjongTop", (x, y, z + m["h"]), (m["w"], m["w"], 0.06), "hot", parent=root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f"mahjongLeg{sx}{sy}",
                (x + sx * m["w"] * 0.42, y + sy * m["w"] * 0.42, z + m["h"] / 2),
                (0.06, 0.06, m["h"]), "wood", parent=root)


def build_neon(root):
    for n in LAYOUT["neon"]:
        box(n["name"], n["pos"], (n["w"], 0.03, n["h"]), "neon",
            rot=n.get("rot"), parent=root, emit=4.0)


def build_lamps(root):
    for i, (x, y, z) in enumerate(LAYOUT["lamps"]):
        cylinder(f"lampCord{i}", (x, y, z + 0.30), 0.008, 0.6, "metal", verts=8, parent=root)
        cylinder(f"lampShade{i}", (x, y, z), 0.20, 0.14, "prop", parent=root)
        # The bulb doubles as the room's practical light.
        bpy.ops.object.light_add(type="POINT", location=(x, y, z - 0.08))
        light = bpy.context.active_object
        light.name = f"lampBulb{i}"
        light.data.energy = 120
        light.data.color = (1.0, 0.87, 0.72)
        light.data.shadow_soft_size = 0.15
        set_parent(light, root)


def build_scene():
    root = empty("parlor")
    build_shell(root)
    build_counter(root)
    build_shelves(root)
    build_menu(root)
    build_cart(root)
    build_tables(root)
    build_rack(root)
    build_mahjong(root)
    build_fan(root)
    build_neon(root)
    build_lamps(root)

    # Fill light so the greybox reads in renders; the shipped scene gets its
    # light baked in, so this is a preview device, not final lighting.
    bpy.ops.object.light_add(type="AREA", location=(0, 1.5, 3.0))
    key = bpy.context.active_object
    key.name = "fillLight"
    key.data.energy = 200
    key.data.size = 4.0
    set_parent(key, root)
    return root


# --------------------------------------------------------------------------
# Preview cameras — these double as the source of truth for the three.js
# keyframes, so the angles you approve here are the angles that ship.
# --------------------------------------------------------------------------

VIEWS = {
    # Standing just inside the door, looking at the back counter. This is the
    # shot that has to sell the place, so it is the one to judge first.
    "wide": {"loc": (0.0, 2.40, 1.70), "look": (0.0, -2.0, 1.45), "lens": 20},
    "counter": {"loc": (0.0, 0.1, 1.60), "look": (0.0, -2.3, 1.75), "lens": 28},
    "cart": {"loc": (-0.85, 1.45, 1.35), "look": (-2.0, 0.55, 0.90), "lens": 32},
    "table": {"loc": (0.6, 1.6, 1.25), "look": (0.6, 0.0, 0.85), "lens": 30},
    # The menu now hangs on the left wall, so it needs its own shot.
    "menu": {"loc": (-1.15, -0.5, 1.60), "look": (-3.26, -0.5, 1.90), "lens": 30},
    # Plan view — reads the blockout. Needs the ceiling and fan out of the way.
    "topdown": {"loc": (0.0, -0.2, 5.6), "look": (0.0, -0.2, 0.0), "lens": 18,
                "hide": ("ceiling", "fanBlade0", "fanBlade1", "fanBlade2", "fanBlade3")},
}


def look_at(cam, target):
    d = Vector(target) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def render_views(names, samples=48, res=(960, 540)):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Filmic"

    bpy.ops.object.camera_add(location=(0, 0, 0))
    cam = bpy.context.active_object
    cam.data.lens = 24
    scene.camera = cam

    os.makedirs(OUT_RENDER, exist_ok=True)
    for name in names:
        v = VIEWS[name]
        cam.location = Vector(v["loc"])
        cam.data.lens = v.get("lens", 24)
        look_at(cam, v["look"])

        hidden = [bpy.data.objects[n] for n in v.get("hide", ()) if n in bpy.data.objects]
        for obj in hidden:
            obj.hide_render = True

        scene.render.filepath = os.path.join(OUT_RENDER, f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"[parlor] rendered {name} -> {scene.render.filepath}")

        for obj in hidden:
            obj.hide_render = False


def export_glb(root):
    """Scale to millimetres and write the .glb the web app loads."""
    os.makedirs(OUT_MODEL, exist_ok=True)
    root.scale = (MM, MM, MM)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.type in {"MESH", "EMPTY"}:
            obj.select_set(True)

    path = os.path.join(OUT_MODEL, "parlor.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )
    root.scale = (1, 1, 1)
    print(f"[parlor] exported -> {path} ({os.path.getsize(path) / 1e6:.2f} MB)")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--render", action="store_true")
    ap.add_argument("--export", action="store_true")
    ap.add_argument("--views", default="wide,counter,cart,table,topdown")
    ap.add_argument("--samples", type=int, default=48)
    args = ap.parse_args(argv)

    reset_scene()
    root = build_scene()
    n_mesh = sum(1 for o in bpy.data.objects if o.type == "MESH")
    print(f"[parlor] built {n_mesh} meshes")

    if args.render:
        render_views(args.views.split(","), samples=args.samples)
    if args.export:
        export_glb(root)


if __name__ == "__main__":
    main()
