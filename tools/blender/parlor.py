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
    # Open baskets on the counter, lids off, food showing. Every other steamer in
    # the room is a closed cylinder — without these there is not one piece of dim
    # sum in a dim sum parlor.
    "display": [
        {"pos": (-0.55, -2.25, 1.07), "kind": "har_gow", "n": 4},
        {"pos": (0.05, -2.25, 1.07), "kind": "siu_mai", "n": 4},
        {"pos": (0.65, -2.25, 1.07), "kind": "bao", "n": 3},
    ],
    "door": {"pos": (0.0, 2.8, 0.0), "w": 1.5, "h": 2.15},
    "lamps": [(-1.95, 0.4, 2.70), (0.6, -0.1, 2.70), (2.15, -1.4, 2.70)],
    "fan": {"pos": (0.0, 1.7, 3.05), "r": 0.62},
    # Neon. Back wall, dead centre, above the counter — this is the shop sign,
    # and it is the first thing you see through the door. The small line under it
    # is the punchline: a stack of steamers reduced along the last dimension.
    "neon": [
        # 點心 — the shop sign, and the first thing through the door.
        {"name": "neonDimSum", "pos": (0.0, -2.73, 2.74), "w": 1.4, "h": 0.40,
         "mat": "neonPink", "emit": 14.0},
        # .sum(dim=-1) — the punchline, in a cooler colour and deliberately dimmer,
        # so it reads as a footnote under the sign rather than competing with it.
        {"name": "neonSumDim", "pos": (0.0, -2.73, 2.40), "w": 1.1, "h": 0.14,
         "mat": "neonJade", "emit": 8.0},
        # 飲茶 — side wall.
        {"name": "neonYumCha", "pos": (3.26, 1.0, 2.20), "w": 0.85, "h": 0.28,
         "rot": (0, 0, math.radians(90)), "mat": "neonJade", "emit": 10.0},
        # 一盅兩件 — over the door, so turning back toward the exit is not a void.
        {"name": "neonYatJung", "pos": (0.0, 2.77, 2.55), "w": 1.5, "h": 0.22,
         "mat": "neonViolet", "emit": 8.0},
    ],
    # Bare tubes, no lettering. These are what turn "a room with signs in it" into
    # a neon interior: coloured light lands on the things you actually look at —
    # the counter front, the crockery — not just on the walls behind the signs.
    # No text quad in three; they render as flat colour there (see Parlor.ts).
    "strips": [
        # Cyan kick under the counter lip, the full width of the bar.
        {"name": "neonStripCounter", "pos": (0.0, -1.90, 0.99), "w": 4.4,
         "h": 0.02, "mat": "neonCyan", "emit": 8.0, "boost": 2.0},
        # A pink wash under each crockery shelf, lighting the cups from above.
        {"name": "neonStripShelf0", "pos": (0.0, -2.60, 1.29), "w": 4.3,
         "h": 0.012, "mat": "neonPink", "emit": 4.5, "boost": 2.0},
        {"name": "neonStripShelf1", "pos": (0.0, -2.60, 1.65), "w": 4.3,
         "h": 0.012, "mat": "neonPink", "emit": 4.5, "boost": 2.0},
    ],
}

# An old Hong Kong tea house, not a showroom. The greybox read as an IKEA display
# because everything was the same near-white at the same roughness — the room had
# no darks to push the neon against.
#
# Each entry is (base_colour, roughness, metallic). Rosewood is nearly black in
# shadow and that is the point: it is what makes the brass and the porcelain and
# the neon read at all.
PALETTE = {
    # Shell. Night mode: the walls went from nicotine cream to a dark green-grey
    # plaster, because neon only reads against dark — a pink wash on a cream wall
    # is a tint, on a near-black wall it is LIGHT. Kowloon at 1am, not a showroom.
    "wall": ((0.10, 0.12, 0.115), 0.85, 0.0),     # dark tenement plaster
    "ceiling": ((0.050, 0.055, 0.060), 0.95, 0.0),
    "floor": ((0.20, 0.23, 0.21), 0.30, 0.0),     # dark green terrazzo, mopped wet
    # Timber — the parlor's dominant material
    "wood": ((0.20, 0.09, 0.06), 0.60, 0.0),      # rosewood / 酸枝
    "woodLight": ((0.46, 0.28, 0.15), 0.70, 0.0), # cart, stools — a lighter teak
    "bamboo": ((0.74, 0.56, 0.30), 0.80, 0.0),    # steamer baskets
    # Surfaces and vessels
    "marble": ((0.83, 0.80, 0.74), 0.30, 0.0),    # counter and table tops
    "porcelain": ((0.93, 0.92, 0.88), 0.25, 0.0), # cups, bowls, teapot
    "brass": ((0.72, 0.54, 0.22), 0.30, 1.0),     # fittings, lamp shades
    "steel": ((0.55, 0.56, 0.58), 0.40, 1.0),     # cart frame, wheels
    # Accents
    "red": ((0.55, 0.10, 0.09), 0.65, 0.0),       # lacquer red
    "felt": ((0.09, 0.32, 0.20), 0.95, 0.0),      # the mahjong table
    "paper": ((0.90, 0.84, 0.70), 0.95, 0.0),     # the menu board's face
    # The dim sum itself. Translucency is faked with a low roughness — a har gow
    # wrapper is wet and thin, and reads as skin rather than plaster because it
    # catches a highlight.
    "wrapper": ((0.94, 0.91, 0.86), 0.28, 0.0),   # har gow / bao skin
    "shrimp": ((0.96, 0.58, 0.48), 0.35, 0.0),    # the filling showing through
    "pork": ((0.88, 0.74, 0.44), 0.55, 0.0),      # siu mai
    "roe": ((0.97, 0.55, 0.14), 0.30, 0.0),       # the crab roe on top
    # Neon. Emission is set per-sign at build time, not here.
    "neonPink": ((1.00, 0.28, 0.55), 0.50, 0.0),
    "neonJade": ((0.30, 1.00, 0.78), 0.50, 0.0),
    "neonCyan": ((0.20, 0.85, 1.00), 0.50, 0.0),
    "neonViolet": ((0.72, 0.40, 1.00), 0.50, 0.0),
}


# --------------------------------------------------------------------------
# Blender helpers
# --------------------------------------------------------------------------

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"

    # Blender's default world is a mid-grey dome that lights everything evenly from
    # all sides. That flat ambient is exactly what made the greybox read as a
    # showroom, and it leaves no darks for the neon to sit against. Nearly black —
    # every photon in this room comes from a lamp, a sign, or the open door.
    world = bpy.data.worlds.new("parlor")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.02, 0.025, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scene.world = world


def material(key, emit=0.0):
    """One Blender material per palette entry, reused across every prop."""
    name = f"m_{key}" + (f"_e{emit:g}" if emit else "")
    mat = bpy.data.materials.get(name)
    if mat:
        return mat

    rgb, rough, metal = PALETTE[key]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    elif key in SURFACES:
        # A neon tube is lit gas. It has no surface to weather — everything else does.
        SURFACES[key](nt, bsdf, rgb, rough)
    return mat


# --------------------------------------------------------------------------
# Surfaces — what stops the room reading as plastic
# --------------------------------------------------------------------------
#
# The PALETTE above is flat colour, and flat colour was the whole of the plastic
# look: nothing in a real parlor is the same value twice. Weathering it is very
# nearly free HERE, because bake() bakes COMBINED — base colour and lighting land
# in the same atlas. So a procedural texture costs some extra entropy in a JPEG we
# already ship and NOTHING at runtime: the browser still reads one
# MeshBasicMaterial off one lightmap. Detail that would need a normal map, a
# roughness map and a second UV set in a lit renderer is, in a baked one, just
# more interesting pixels in a file that was going over the wire anyway.
#
# Every one of these is driven from WORLD POSITION, never UV. Both alternatives
# fail quietly rather than loudly, which is why this is worth writing down:
#
#   - UV is wrong because bake() re-lays every UV with smart_project. A UV-driven
#     procedural would be diced up and scattered across the atlas islands.
#   - Generated and Object are wrong because every prop here is a unit primitive
#     carrying its real size in the object SCALE (see box()). Both spaces
#     normalise that away, so a teacup and a six-metre wall would get the same
#     number of noise cells.
#
# World position is the only space in which "a 4cm terrazzo chip" means 4cm on
# every object in the room.


def _plug(nt, socket, val):
    """Accept a socket, an rgb tuple, or a scalar for any node input."""
    if isinstance(val, bpy.types.NodeSocket):
        nt.links.new(val, socket)
    elif isinstance(val, (tuple, list)):
        socket.default_value = (*val, 1.0) if len(val) == 3 else tuple(val)
    else:
        socket.default_value = val


def coords(nt, scale=(1.0, 1.0, 1.0)):
    """World position, optionally stretched.

    The stretch is the whole trick behind grain: scale the coordinate DOWN on one
    axis and the noise varies slowly along it, which smears the pattern into
    streaks running that way. Isotropic noise on timber reads as marble.
    """
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    m = nt.nodes.new("ShaderNodeMapping")
    m.inputs["Scale"].default_value = scale
    nt.links.new(geo.outputs["Position"], m.inputs["Vector"])
    return m.outputs["Vector"]


def height(nt):
    """Metres above the floor — for anything gravity decides."""
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Position"], sep.inputs["Vector"])
    div = nt.nodes.new("ShaderNodeMath")
    div.operation = "DIVIDE"
    div.inputs[1].default_value = LAYOUT["room"]["h"]  # normalise to ceiling = 1.0
    nt.links.new(sep.outputs["Z"], div.inputs[0])
    return div.outputs["Value"]


def noise(nt, vec, scale, detail=6.0, rough=0.55, distortion=0.0):
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = scale
    n.inputs["Detail"].default_value = detail
    n.inputs["Roughness"].default_value = rough
    n.inputs["Distortion"].default_value = distortion
    nt.links.new(vec, n.inputs["Vector"])
    return n.outputs["Fac"]


def voronoi(nt, vec, scale, feature="F1", randomness=1.0):
    v = nt.nodes.new("ShaderNodeTexVoronoi")
    v.feature = feature
    v.voronoi_dimensions = "3D"
    v.inputs["Scale"].default_value = scale
    v.inputs["Randomness"].default_value = randomness
    nt.links.new(vec, v.inputs["Vector"])
    return v


def wave(nt, vec, scale, distortion, detail=3.0, direction="DIAGONAL"):
    w = nt.nodes.new("ShaderNodeTexWave")
    w.wave_type = "BANDS"
    w.bands_direction = direction
    w.inputs["Scale"].default_value = scale
    w.inputs["Distortion"].default_value = distortion
    w.inputs["Detail"].default_value = detail
    nt.links.new(vec, w.inputs["Vector"])
    return w.outputs["Fac"]


def ramp(nt, fac, stops):
    """A ColorRamp straight from a scalar to real colours — no Mix node needed."""
    r = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(fac, r.inputs["Fac"])
    el = r.color_ramp.elements
    for e in list(el)[1:]:
        el.remove(e)
    el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1.0)
    for pos, rgb in stops[1:]:
        el.new(pos).color = (*rgb, 1.0)
    return r.outputs["Color"]


def mix(nt, a, b, fac=1.0, blend="MIX"):
    m = nt.nodes.new("ShaderNodeMixRGB")
    m.blend_type = blend
    _plug(nt, m.inputs["Fac"], fac)
    _plug(nt, m.inputs["Color1"], a)
    _plug(nt, m.inputs["Color2"], b)
    return m.outputs["Color"]


def grey(nt, colour):
    n = nt.nodes.new("ShaderNodeRGBToBW")
    nt.links.new(colour, n.inputs["Color"])
    return n.outputs["Val"]


def bump(nt, bsdf, h, strength=0.2, distance=0.004):
    """Real relief, and in a baked scene it is REAL — a bump changes the shading
    normal, which changes how the lamps catch the surface, which is what Cycles
    writes into the atlas. This is the one lighting cue a flat colour can never
    fake."""
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = distance
    nt.links.new(h, b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])


def roughen(nt, bsdf, fac, lo, hi):
    """Roughness is the cheapest realism there is. A surface with one roughness
    everywhere is a surface nobody has ever touched."""
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = lo
    mr.inputs["To Max"].default_value = hi
    nt.links.new(fac, mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])


def surf_wall(nt, bsdf, rgb, rough):
    """Plaster, and forty years of steam and cigarettes.

    Three things at once, and it is the third that sells it: broad blotches where
    the damp got in, a grime line climbing out of the floor, and a fine tooth that
    catches the pendant lamps at a grazing angle.
    """
    # The stops scale off rgb rather than being absolute paint chips: absolute
    # stops tuned for a cream wall are four times brighter than a night wall's
    # base, and the blotches come out as camouflage instead of damp.
    blotch = noise(nt, coords(nt), scale=1.7, detail=8, rough=0.62)
    face = ramp(nt, blotch, [
        (0.28, tuple(c * 0.62 for c in rgb)),   # damp — darker
        (0.52, rgb),
        (0.76, tuple(min(1.0, c * 1.45) for c in rgb)),  # scrubbed back cleaner
    ])

    # Gravity and smoke. Dirt climbs off the floor and gives up by knee height;
    # the ceiling gets its own stain, from forty years of the kitchen.
    # Gentler than the daylight version: multiplying an already-dark wall by a
    # strong grime stop crushed knee height to pure black at night.
    dirt = ramp(nt, height(nt), [
        (0.000, (0.72, 0.70, 0.64)),
        (0.150, (1.00, 1.00, 1.00)),  # ~0.5m up, clean
        (0.820, (1.00, 1.00, 1.00)),
        (1.000, (0.84, 0.80, 0.72)),  # the ceiling line, smoked
    ])
    _plug(nt, bsdf.inputs["Base Color"], mix(nt, face, dirt, blend="MULTIPLY"))

    tooth = noise(nt, coords(nt), scale=55, detail=4)
    bump(nt, bsdf, tooth, strength=0.28, distance=0.003)
    roughen(nt, bsdf, blotch, rough - 0.06, rough + 0.04)


def surf_floor(nt, bsdf, rgb, rough):
    """水磨石 — terrazzo. Chips of marble and granite ground flat into cement: the
    floor of every old tea house, school and hospital in Guangzhou.

    Voronoi IS this material. A Voronoi cell is a random region of a random
    colour, which is precisely what a chip is — so the texture that everywhere
    else is a cheap trick is, here, a literal model of how the floor was made.
    """
    v = coords(nt)

    # ~3cm chips. Colour comes from the cell's random Color, flattened to a scalar
    # so a ramp can put it in OUR palette rather than Voronoi's rainbow.
    #
    # Kept DARK, and that is a design constraint rather than a taste call. The
    # PALETTE note above is explicit that the floor is near-black green so the room
    # has darks to push the neon against. The first pass ran the chips up to a near
    # white and threw in a red one, which is a real terrazzo and completely the
    # wrong room: the floor lit up, started competing with the sign, and undid the
    # thing the dark palette was for. A few pale chips, no saturated ones.
    chips = ramp(nt, grey(nt, voronoi(nt, v, scale=30).outputs["Color"]), [
        (0.12, (0.08, 0.11, 0.09)),   # dark serpentine
        (0.45, (0.19, 0.23, 0.20)),
        (0.72, (0.33, 0.36, 0.33)),   # grey granite
        (0.91, (0.55, 0.55, 0.51)),   # a pale one, now and then
    ])
    # A finer aggregate scattered through the cement between them.
    fines = ramp(nt, grey(nt, voronoi(nt, v, scale=110).outputs["Color"]), [
        (0.35, (0.13, 0.16, 0.14)),
        (0.72, (0.28, 0.30, 0.28)),
    ])
    # DISTANCE_TO_EDGE is the distance to the chip's border — which is exactly
    # where the cement shows. Nothing else in the node set knows that.
    #
    # `cement` is 1 ON the seam and 0 in the middle of a chip, so it is the Fac
    # that picks between them — chip inside, cement at the border, and NOT the
    # other way round, which paints the chips into the grout and is exactly as
    # wrong as it sounds.
    edge = voronoi(nt, v, scale=30, feature="DISTANCE_TO_EDGE").outputs["Distance"]
    cement = ramp(nt, edge, [(0.000, (1.0, 1.0, 1.0)), (0.022, (0.0, 0.0, 0.0))])

    _plug(nt, bsdf.inputs["Base Color"], mix(nt, chips, fines, fac=cement))

    # Ground flat and polished for decades, so barely any relief — but cement is
    # softer than stone and has worn a hair below it. Same reason the chips come
    # up glossy and the cement stays dull.
    bump(nt, bsdf, edge, strength=0.10, distance=0.0015)
    roughen(nt, bsdf, cement, rough - 0.25, rough + 0.20)


def _timber(nt, bsdf, rgb, rough, dark, pale):
    """Grain, stretched along X.

    X is the long axis of the counter, the shelf boards and the table aprons — the
    pieces you stand next to. The same stretch runs the grain down the length of a
    table top, which is also where a board's grain belongs. The side walls are the
    one degenerate case (constant X, so they mottle instead of streak) and there is
    no timber on them.
    """
    g = noise(nt, coords(nt, scale=(0.28, 6.5, 6.5)), scale=3.2, detail=8,
              rough=0.62, distortion=1.4)
    face = ramp(nt, g, [(0.30, dark), (0.54, rgb), (0.80, pale)])

    # Pores: a second, much finer streak multiplied down over the first.
    pore = noise(nt, coords(nt, scale=(0.10, 8.0, 8.0)), scale=16, detail=6)
    face = mix(nt, face, ramp(nt, pore, [(0.38, (0.62, 0.58, 0.56)), (0.66, (1, 1, 1))]),
               blend="MULTIPLY")
    _plug(nt, bsdf.inputs["Base Color"], face)

    bump(nt, bsdf, pore, strength=0.18, distance=0.0012)
    roughen(nt, bsdf, g, rough + 0.10, rough - 0.10)


def surf_wood(nt, bsdf, rgb, rough):
    _timber(nt, bsdf, rgb, rough, (0.10, 0.04, 0.03), (0.34, 0.16, 0.10))


def surf_wood_light(nt, bsdf, rgb, rough):
    _timber(nt, bsdf, rgb, rough, (0.30, 0.17, 0.08), (0.62, 0.42, 0.24))


def surf_bamboo(nt, bsdf, rgb, rough):
    """The steamers are cylinders and the strips are wound AROUND them — so the
    texture has to change fast with height and slowly around the circumference.
    That is the ×26 on Z and nothing on X and Y."""
    strips = noise(nt, coords(nt, scale=(1.0, 1.0, 26.0)), scale=2.6, detail=6,
                   distortion=0.5)
    _plug(nt, bsdf.inputs["Base Color"], ramp(nt, strips, [
        (0.32, (0.52, 0.36, 0.17)),   # a scorched strip — they sit over steam all day
        (0.52, rgb),
        (0.78, (0.86, 0.71, 0.44)),
    ]))
    bump(nt, bsdf, strips, strength=0.42, distance=0.0022)
    roughen(nt, bsdf, strips, rough + 0.08, rough - 0.06)


def surf_marble(nt, bsdf, rgb, rough):
    """Veining, softly.

    A Wave with its distortion cranked is the oldest trick in procedural texturing,
    and the first pass here proved you can still get it wrong: distortion at 13 and
    the ramp pinched into a 0.04-wide band gave hairlines wandering over a white
    slab — a contour map, not a stone. A vein is a WIDE, soft bloom of
    slightly-different rock, and it is the width that does all the work. Less
    distortion, a ramp band four times wider, and a vein only a shade off the body
    colour. Everything separating marble from cracked plaster is in those numbers.
    """
    v = coords(nt)
    veins = ramp(nt, wave(nt, v, scale=1.1, distortion=6.0, detail=4), [
        (0.34, rgb),
        (0.50, (0.70, 0.68, 0.64)),
        (0.66, rgb),
    ])
    # Broad cloudiness under it, so the slab is never the same white twice.
    cloud = ramp(nt, noise(nt, coords(nt), scale=2.2, detail=5), [
        (0.35, (0.88, 0.87, 0.84)), (0.72, (1.0, 1.0, 1.0))])
    _plug(nt, bsdf.inputs["Base Color"], mix(nt, veins, cloud, blend="MULTIPLY"))
    roughen(nt, bsdf, noise(nt, coords(nt), scale=40), rough - 0.06, rough + 0.06)


def surf_porcelain(nt, bsdf, rgb, rough):
    """開片 — crackle glaze. Marble's veins on white china would just read as
    grime, so the cups get the thing that actually happens to them: a fine web of
    crazing in the glaze, which is Voronoi's cell BORDERS and nothing else. Kept
    faint on purpose — at teacup size in the atlas, any more than this is noise."""
    web = voronoi(nt, coords(nt), scale=90, feature="DISTANCE_TO_EDGE")
    _plug(nt, bsdf.inputs["Base Color"], ramp(nt, web.outputs["Distance"], [
        (0.004, (0.78, 0.76, 0.72)), (0.030, rgb)]))


def surf_felt(nt, bsdf, rgb, rough):
    fuzz = noise(nt, coords(nt), scale=140, detail=3)
    _plug(nt, bsdf.inputs["Base Color"], ramp(nt, fuzz, [
        (0.36, (0.06, 0.24, 0.15)), (0.68, (0.13, 0.40, 0.26))]))
    bump(nt, bsdf, fuzz, strength=0.30, distance=0.0006)


def surf_paper(nt, bsdf, rgb, rough):
    mottle = noise(nt, coords(nt), scale=9, detail=6)
    _plug(nt, bsdf.inputs["Base Color"], ramp(nt, mottle, [
        (0.34, (0.80, 0.72, 0.55)), (0.70, rgb)]))
    bump(nt, bsdf, mottle, strength=0.12, distance=0.001)


def _tarnish(nt, bsdf, rgb, rough, spread):
    """Metal only ever fails one way in a room this dark: a perfectly uniform
    roughness turns the whole fitting into one mirror, and one mirror in a black
    room is a black fitting. Break the roughness and it catches the lamps."""
    n = noise(nt, coords(nt), scale=22, detail=6)
    roughen(nt, bsdf, n, rough - spread, rough + spread)
    _plug(nt, bsdf.inputs["Base Color"],
          ramp(nt, n, [(0.30, tuple(c * 0.72 for c in rgb)), (0.75, rgb)]))


def surf_brass(nt, bsdf, rgb, rough):
    _tarnish(nt, bsdf, rgb, rough, 0.18)


def surf_steel(nt, bsdf, rgb, rough):
    _tarnish(nt, bsdf, rgb, rough, 0.12)


def surf_red(nt, bsdf, rgb, rough):
    """Lacquer, brushed on by hand and chipped by a hundred thousand chair backs."""
    n = noise(nt, coords(nt), scale=6, detail=7)
    _plug(nt, bsdf.inputs["Base Color"], ramp(nt, n, [
        (0.30, (0.38, 0.06, 0.06)), (0.55, rgb), (0.82, (0.68, 0.16, 0.12))]))
    roughen(nt, bsdf, n, rough + 0.12, rough - 0.12)


SURFACES = {
    "wall": surf_wall,
    "ceiling": surf_wall,
    "floor": surf_floor,
    "wood": surf_wood,
    "woodLight": surf_wood_light,
    "bamboo": surf_bamboo,
    "marble": surf_marble,
    "porcelain": surf_porcelain,
    "felt": surf_felt,
    "paper": surf_paper,
    "brass": surf_brass,
    "steel": surf_steel,
    "red": surf_red,
}


def paint(obj, key, emit=0.0):
    obj.data.materials.clear()
    obj.data.materials.append(material(key, emit))
    return obj


def box(name, center, size, key="wall", rot=None, parent=None, emit=0.0):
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


def cylinder(name, center, r, h, key="porcelain", verts=32, rot=None, parent=None, emit=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=center, vertices=verts)
    obj = bpy.context.active_object
    obj.name = name
    if rot:
        obj.rotation_euler = rot
    paint(obj, key, emit)
    if parent:
        set_parent(obj, parent)
    return obj


def sphere(name, center, r, key="porcelain", parent=None):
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
    box("floor", (0, 0, -t / 2), (w, d, t), "floor", parent=root)
    box("ceiling", (0, 0, h + t / 2), (w, d, t), "ceiling", parent=root)
    box("wallBack", (0, -d / 2 - t / 2, h / 2), (w, t, h), "wall", parent=root)
    box("wallLeft", (-w / 2 - t / 2, 0, h / 2), (t, d, h), "wall", parent=root)
    box("wallRight", (w / 2 + t / 2, 0, h / 2), (t, d, h), "wall", parent=root)

    # Front wall, split around the doorway so the guest has somewhere to enter.
    dw, dh = LAYOUT["door"]["w"], LAYOUT["door"]["h"]
    side = (w - dw) / 2
    for sign in (-1, 1):
        box(f"wallFront{'L' if sign < 0 else 'R'}",
            (sign * (dw / 2 + side / 2), d / 2 + t / 2, h / 2),
            (side, t, h), "wall", parent=root)
    box("wallFrontTop", (0, d / 2 + t / 2, dh + (h - dh) / 2),
        (dw, t, h - dh), "wall", parent=root)


def build_counter(root):
    c = LAYOUT["counter"]
    x, y, z = c["pos"]
    box("counter", (x, y, z + c["h"] / 2), (c["w"], c["d"], c["h"]), "wood", parent=root)
    # A marble slab on top. Counters in these places are always stone — it is what
    # survives thirty years of boiling water.
    box("counterTop", (x, y, z + c["h"] + 0.02),
        (c["w"] * 1.02, c["d"] * 1.06, 0.04), "marble", parent=root)

    # Steamer stack. A basket is a squat cylinder; the lid is one more on top.
    s = LAYOUT["steamers"]
    sx, sy, sz = s["pos"]
    stack = empty("steamerStack", (sx, sy, sz))
    set_parent(stack, root)
    for i in range(s["count"]):
        cylinder(f"steamer{i}", (sx, sy, sz + s["h"] * (i + 0.5)),
                 s["r"], s["h"] * 0.92, "bamboo", parent=stack)
    cylinder("steamerLid", (sx, sy, sz + s["h"] * s["count"] + 0.03),
             s["r"] * 1.04, 0.06, "bamboo", parent=stack)

    # Soup pot — Publications. Interactive, so it wears the hot colour.
    p = LAYOUT["soup"]
    px, py, pz = p["pos"]
    cylinder("soupPot", (px, py, pz + p["h"] / 2), p["r"], p["h"], "steel", parent=root)
    cylinder("soupPotLid", (px, py, pz + p["h"] + 0.02), p["r"] * 1.05, 0.04,
             "brass", parent=root)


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

    # The face is what actually takes the CanvasTexture at runtime. Felt, not
    # paper: at night the board is a dark panel that the runtime canvas glows
    # against, and a bright paper face would silhouette the text panel in front.
    box("menuFace", (x + off.x, y + off.y, z),
        (m["w"] * 0.94, 0.01, m["h"] * 0.9), "felt", rot=rot, parent=board)
    return board


def build_cart(root):
    """Dim sum cart — the projects. The cart IS the pager: one cartful per page."""
    c = LAYOUT["cart"]
    x, y, z = c["pos"]
    w, d, h = c["w"], c["d"], c["h"]
    cart = empty("cart", (x, y, z))
    set_parent(cart, root)

    box("cartBody", (x, y, z + h * 0.55), (w, d, h * 0.5), "woodLight", parent=cart)
    box("cartTop", (x, y, z + h + 0.02), (w * 1.05, d * 1.05, 0.04), "steel", parent=cart)
    box("cartShelf", (x, y, z + 0.22), (w * 0.9, d * 0.9, 0.03), "woodLight", parent=cart)

    for sx in (-1, 1):
        for sy in (-1, 1):
            cylinder(f"cartWheel{'L' if sx < 0 else 'R'}{'F' if sy > 0 else 'B'}",
                     (x + sx * w * 0.4, y + sy * d * 0.38, z + 0.07),
                     0.07, 0.04, "steel", verts=16,
                     rot=(0, math.radians(90), 0), parent=cart)

    # Push handle — the thing you grab to page to the next cart.
    box("cartHandle", (x, y + d * 0.6, z + h * 0.9), (w * 0.9, 0.04, 0.04),
        "brass", parent=cart)

    # Baskets on the cart. Each one is a project slot; the count here is just how
    # many fit on a cart, NOT how many projects exist — the cart re-dresses itself.
    #
    # The 0.35 spacing is set by the price card that stands behind each basket,
    # not by the basket: the cards are 330 mm wide and would overlap at a tighter
    # pitch. Change one and you must change the other (Content.ts, LID_LABEL).
    slots = [(-0.35, 0.0), (0.0, 0.0), (0.35, 0.0)]
    for i, (ox, oy) in enumerate(slots):
        bx, by, bz = x + ox, y + oy, z + h + 0.04
        cylinder(f"cartBasket{i}", (bx, by, bz + 0.05), 0.14, 0.10, "bamboo", parent=cart)
        # The lid is the hotspot — Interactables tints it on hover.
        cylinder(f"cartBasketLid{i}", (bx, by, bz + 0.11), 0.145, 0.02, "bamboo", parent=cart)
    return cart


def build_tables(root):
    """Every tea table, plus the teapot on whichever one the guest sits at."""
    pot = None
    for ti, t in enumerate(LAYOUT["tables"]):
        x, y, z = t["pos"]
        r, h = t["r"], t["h"]
        cylinder(f"tableTop{ti}", (x, y, z + h), r, 0.05, "marble", parent=root)
        cylinder(f"tableLeg{ti}", (x, y, z + h / 2), 0.08, h, "brass", parent=root)
        cylinder(f"tableFoot{ti}", (x, y, z + 0.02), r * 0.42, 0.04, "brass", parent=root)

        n = t["stools"]
        for i in range(n):
            a = math.radians(45 + i * (360 / n))
            sx, sy = x + math.cos(a) * (r + 0.42), y + math.sin(a) * (r + 0.42)
            cylinder(f"stool{ti}_{i}", (sx, sy, 0.46), 0.17, 0.05, "woodLight", parent=root)
            cylinder(f"stoolLeg{ti}_{i}", (sx, sy, 0.22), 0.05, 0.44, "steel",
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
    sphere("teapotBody", (px, py, pz + r * 0.9), r, "porcelain", parent=pot)
    cylinder("teapotSpout", (px + r * 1.1, py, pz + r * 1.0), 0.025, r * 0.9, "porcelain",
             verts=12, rot=(0, math.radians(70), 0), parent=pot)
    bpy.ops.mesh.primitive_torus_add(
        location=(px - r * 1.05, py, pz + r * 1.0),
        major_radius=r * 0.5, minor_radius=0.018,
        rotation=(0, math.radians(90), 0))
    handle = bpy.context.active_object
    handle.name = "teapotHandle"
    paint(handle, "porcelain")
    set_parent(handle, pot)
    # Lid is a separate object on purpose — it has to animate open by itself.
    cylinder("teapotLid", (px, py, pz + r * 1.75), r * 0.45, 0.03, "porcelain", parent=pot)
    return pot


def har_gow(name, c, root, r=0.043):
    """Prawn dumpling. A squat translucent purse with pleats down one side, and
    enough pink showing through the wrapper to tell you what is in it."""
    body = sphere(f"{name}Body", (c[0], c[1], c[2] + r * 0.62), r, "wrapper", parent=root)
    body.scale = (1.0, 0.78, 0.62)
    # The filling, just under the skin. Slightly smaller and offset down.
    fill = sphere(f"{name}Fill", (c[0], c[1], c[2] + r * 0.52), r * 0.72, "shrimp", parent=root)
    fill.scale = (0.95, 0.72, 0.5)
    # The pleats — the thing that makes a har gow a har gow and not a ball.
    for i in range(5):
        a = math.radians(-52 + i * 26)
        cylinder(f"{name}Pleat{i}",
                 (c[0] + math.sin(a) * r * 0.52,
                  c[1] + math.cos(a) * r * 0.34,
                  c[2] + r * 0.80),
                 r * 0.16, r * 0.78, "wrapper", verts=6,
                 rot=(math.radians(72), 0, a), parent=root)


def siu_mai(name, c, root, r=0.038):
    """Pork dumpling. A siu mai is read by its silhouette: a straight yellow cup,
    the meat domed just over the rim, one orange bead dead centre. The first pass
    made the filling a full sphere at 0.92r, which swallowed the cup whole and left
    a plain ball in a basket — and buried the roe inside it."""
    cylinder(f"{name}Cup", (c[0], c[1], c[2] + r * 0.62), r, r * 1.24,
             "pork", verts=14, parent=root)
    fill = sphere(f"{name}Fill", (c[0], c[1], c[2] + r * 1.16), r * 0.88, "pork", parent=root)
    fill.scale = (1.0, 1.0, 0.52)  # a dome over the rim, not a ball on top of it
    # One bead of crab roe. The most saturated thing in the building.
    sphere(f"{name}Roe", (c[0], c[1], c[2] + r * 1.42), r * 0.28, "roe", parent=root)


def bao(name, c, root, r=0.048):
    """Char siu bun. A soft dome with the split across the top."""
    body = sphere(f"{name}Body", (c[0], c[1], c[2] + r * 0.72), r, "wrapper", parent=root)
    body.scale = (1.0, 1.0, 0.86)
    for i in range(2):
        box(f"{name}Split{i}",
            (c[0], c[1], c[2] + r * 1.42),
            (r * 0.9, r * 0.08, r * 0.10), "shrimp",
            rot=(0, 0, math.radians(60 + i * 60)), parent=root)


DIM_SUM = {"har_gow": har_gow, "siu_mai": siu_mai, "bao": bao}


def build_display(root):
    """The open baskets on the counter — the only place you actually see food.

    Every other steamer in the building is a closed cylinder, which is fine for a
    stack but leaves a dim sum parlor with no dim sum in it. These have their lids
    off. The pieces are arranged on a ring so a basket of four does not read as a
    grid, and the whole thing is parametric: change `n` and they re-space.
    """
    for di, d in enumerate(LAYOUT["display"]):
        x, y, z = d["pos"]
        r = 0.10

        # An open basket: a wall of bamboo with a floor, and no lid.
        cylinder(f"display{di}Wall", (x, y, z + 0.024), r, 0.048, "bamboo", parent=root)
        cylinder(f"display{di}Bore", (x, y, z + 0.030), r * 0.90, 0.040, "wood", parent=root)
        cylinder(f"display{di}Floor", (x, y, z + 0.012), r * 0.90, 0.012, "bamboo", parent=root)

        make = DIM_SUM[d["kind"]]
        n = d["n"]
        for i in range(n):
            a = math.radians(90 + i * (360 / n))
            make(f"display{di}Piece{i}",
                 (x + math.cos(a) * r * 0.40, y + math.sin(a) * r * 0.40, z + 0.018),
                 root)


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
                     "porcelain", verts=12, parent=root)


def build_fan(root):
    """Ceiling fan. Spins in the web app — the parlor should never feel still."""
    f = LAYOUT["fan"]
    x, y, z = f["pos"]
    fan = empty("ceilingFan", (x, y, z))
    set_parent(fan, root)
    cylinder("fanRod", (x, y, z + 0.16), 0.02, 0.30, "brass", verts=8, parent=fan)
    cylinder("fanHub", (x, y, z), 0.09, 0.07, "brass", parent=fan)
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
    box("rackPost", (x, y, z + r["h"] / 2), (0.06, 0.06, r["h"]), "brass", parent=root)
    for i in range(3):
        box(f"rackPaper{i}", (x, y, z + 0.55 + i * 0.28),
            (r["w"], 0.34, 0.02), "paper",
            rot=(math.radians(-12), 0, 0), parent=root)


def build_mahjong(root):
    m = LAYOUT["mahjong"]
    x, y, z = m["pos"]
    box("mahjongTop", (x, y, z + m["h"]), (m["w"], m["w"], 0.06), "felt", parent=root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f"mahjongLeg{sx}{sy}",
                (x + sx * m["w"] * 0.42, y + sy * m["w"] * 0.42, z + m["h"] / 2),
                (0.06, 0.06, m["h"]), "wood", parent=root)


def build_neon(root):
    for n in LAYOUT["neon"] + LAYOUT["strips"]:
        sign = box(n["name"], n["pos"], (n["w"], 0.03, n["h"]), n["mat"],
                   rot=n.get("rot"), parent=root, emit=n["emit"])
        # A neon tube lights the wall it hangs on. Without this the signs read as
        # glowing stickers — the giveaway that a scene has emission but no bounce.
        rgb = PALETTE[n["mat"]][0]
        bpy.ops.object.light_add(type="AREA", location=n["pos"])
        glow = bpy.context.active_object
        glow.name = n["name"] + "Glow"
        # Lettered signs get a stronger throw than bare strips: on the night
        # walls the wash IS the sign's presence, and 2x read as a sticker.
        glow.data.energy = n["emit"] * n.get("boost", 3.2)
        glow.data.color = rgb
        glow.data.size = n["w"]
        glow.data.size_y = n["h"]
        glow.data.shape = "RECTANGLE"
        # Point it away from the wall, into the room.
        inward = Vector((-n["pos"][0], -n["pos"][1], 0.0))
        inward.normalize()
        glow.rotation_euler = inward.to_track_quat("Z", "Y").to_euler()
        set_parent(glow, root)


def build_lamps(root):
    for i, (x, y, z) in enumerate(LAYOUT["lamps"]):
        cylinder(f"lampCord{i}", (x, y, z + 0.30), 0.008, 0.6, "steel", verts=8, parent=root)
        cylinder(f"lampShade{i}", (x, y, z), 0.20, 0.14, "brass", parent=root)
        # The bulb doubles as the room's practical light.
        bpy.ops.object.light_add(type="POINT", location=(x, y, z - 0.08))
        light = bpy.context.active_object
        light.name = f"lampBulb{i}"
        # Night mode: dimmed to an ember. The lamps are warmth, not illumination —
        # the neon does the lighting now, and tungsten at full blast would wash
        # the colour out of it.
        light.data.energy = 15
        light.data.color = (1.0, 0.62, 0.32)
        light.data.shadow_soft_size = 0.15
        set_parent(light, root)


def build_scene():
    root = empty("parlor")
    build_shell(root)
    build_counter(root)
    build_display(root)
    build_shelves(root)
    build_menu(root)
    build_cart(root)
    build_tables(root)
    build_rack(root)
    build_mahjong(root)
    build_fan(root)
    build_neon(root)
    build_lamps(root)

    # Night through the front door. It used to be daylight; now it is the cold
    # blue of a street after closing time — the one cool light in the room, and
    # what keeps the interior from reading as a single amber-pink soup.
    dw, dh = LAYOUT["door"]["w"], LAYOUT["door"]["h"]
    bpy.ops.object.light_add(
        type="AREA", location=(0, LAYOUT["room"]["d"] / 2 - 0.05, dh / 2))
    door = bpy.context.active_object
    door.name = "doorLight"
    door.data.energy = 26
    door.data.color = (0.42, 0.52, 1.0)
    door.data.shape = "RECTANGLE"
    door.data.size = dw
    door.data.size_y = dh
    door.rotation_euler = (math.radians(90), 0, 0)
    set_parent(door, root)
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
    # Close on the open baskets — the only shot that shows whether the food reads
    # as food. Judge the har gow pleats here, not from across the room.
    "food": {"loc": (0.05, -1.55, 1.30), "look": (0.05, -2.25, 1.11), "lens": 50},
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
    # AgX, not Filmic. Filmic desaturates as it rolls off, so a bright neon tube
    # goes white at the core and the sign loses the one thing it is for. AgX holds
    # the hue into the highlight.
    scene.view_settings.view_transform = "AgX"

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


def use_gpu():
    """Point Cycles at a GPU if this node has one.

    Baking is the one job here that genuinely wants a GPU. Note this is NOT the
    same question as "can we screenshot the 3D scene" — that one needs an X server
    and a GPU does not help. Cycles goes through CUDA/OptiX and needs no display
    at all, so it runs happily on a headless compute node.

    On CPU, 114 objects at 1024px / 16 spp took 40 minutes. That is both too slow
    to iterate on and rude to run on a login node.
    """
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
    except KeyError:
        return False

    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            found = [d for d in prefs.devices if d.type == backend]
            if not found:
                continue
            for d in prefs.devices:
                d.use = d.type == backend
            print(f"[parlor] cycles on {backend}: {', '.join(d.name for d in found)}")
            return True
        except Exception as exc:
            print(f"[parlor] {backend} unavailable ({exc})")

    print("[parlor] no GPU found — baking on CPU, this will be slow")
    return False


def bake(size=2048, samples=128):
    """Bake the Cycles lighting into one texture atlas.

    This is how the upstream room and the shop we are modelled on both work, and
    it is the single biggest thing between the parlor and looking real. Live
    lights in three give you flat shading and no bounce: no shadow under the
    counter, no pink wash where the neon meets the wall, no warm pool under each
    lamp. Bake it once here — with a path tracer that knows all of that — and the
    browser just reads the answer off a JPEG with a MeshBasicMaterial. Cheaper AND
    better looking, which is a trade you rarely get.

    The meshes are NOT joined. Joining is what upstream does (`ramenShopJoined`,
    one atlas, one draw call), but the parlor is found by name at runtime —
    `cartBasketLid0`, `teapotLid`, `soupPotLid` — and a join throws every name
    away. So all 114 objects survive and merely SHARE a UV layout, packed across
    objects in one multi-object unwrap. More draw calls than upstream, and worth
    it: nothing silently stops being clickable.
    """
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU" if use_gpu() else "CPU"
    scene.cycles.samples = samples

    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    print(f"[parlor] baking {len(meshes)} meshes at {size}px / {samples} spp")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]

    # APPLY SCALE FIRST, or the atlas is misallocated in the most expensive way
    # possible — and it looks fine, so nothing tells you.
    #
    # Every prop in this file is a UNIT primitive carrying its real size in the
    # object SCALE (see box()). smart_project unwraps mesh data in LOCAL space, and
    # in local space a 6.6 x 5.6 m floor and a 4 cm teacup are both exactly 1 x 1.
    # So the unwrapper handed them the SAME island size: the floor, the walls and
    # the ceiling — the three biggest surfaces in the room, and the ones you look at
    # longest — were each getting the texel budget of one of the 28 teacups.
    #
    # The symptom was the terrazzo. It baked right and it rendered right in Cycles,
    # and it still arrived in the browser as wet concrete, because its chips had
    # perhaps three texels each to live in. It reads as a resolution problem and it
    # is not one; a 4096 atlas spent this badly buys you nothing.
    #
    # This is the SAME trap the SURFACES comment warns about (unit primitive, size
    # in the scale) turning up in a second place. Once the scale is in the vertices,
    # smart_project packs by real area and the floor gets what the floor is worth.
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # One UV layout shared by everything. Every primitive comes out of Blender with
    # its own UVs filling [0,1], so without this every object would be stacked on
    # top of every other in the atlas and bake over each other.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")

    # AgX has to be on for the SAVE, below — the bake itself ignores it.
    scene.view_settings.view_transform = "AgX"

    # float_buffer is the whole ballgame, and its absence is subtle.
    #
    # Cycles bakes RAW LINEAR radiance and writes it straight into this buffer. It
    # does not pass through the view transform — so AgX's highlight rolloff, which
    # is exactly what keeps a bright specular from going white, does nothing here.
    # An 8-bit buffer clips every value over 1.0 on the way IN, and by the time
    # save_render() applies the tone map there is nothing left to roll off: the
    # marble tabletops and the steel cart top came out as dead white rectangles,
    # because they sit directly under a lamp and their highlight ran past 1.0.
    #
    # 32 bits per channel holds the overshoot, and save_render() then tone-maps it
    # down into the JPEG with the highlights intact.
    img = bpy.data.images.new("parlorBaked", size, size, float_buffer=True)
    targets = []
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        node = mat.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = img
        node.select = True
        mat.node_tree.nodes.active = node
        targets.append((mat, node))

    bpy.ops.object.bake(type="COMBINED")

    # JPEG, not PNG. A 2048 bake is ~4 MB as PNG and under 1 as JPEG, and this
    # ships in the git repo and over the wire to every visitor. There is no alpha
    # to lose, and lightmap gradients are exactly what JPEG is good at.
    os.makedirs(OUT_MODEL, exist_ok=True)
    path = os.path.join(OUT_MODEL, "baked_parlor.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    img.filepath_raw = path
    img.file_format = "JPEG"
    img.save_render(path)
    print(f"[parlor] baked -> {path} ({os.path.getsize(path) / 1e6:.2f} MB)")

    # Pull the image nodes back out before export. Leave them in and the glTF
    # exporter embeds the whole atlas INSIDE the .glb — the texture would ship
    # twice, once in the model and once as the file three actually loads.
    for mat, node in targets:
        mat.node_tree.nodes.remove(node)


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
    ap.add_argument("--bake", action="store_true")
    ap.add_argument("--views", default="wide,counter,cart,table,topdown")
    ap.add_argument("--samples", type=int, default=48)
    ap.add_argument("--bake-size", type=int, default=2048)
    ap.add_argument("--bake-samples", type=int, default=128)
    args = ap.parse_args(argv)

    reset_scene()
    root = build_scene()
    n_mesh = sum(1 for o in bpy.data.objects if o.type == "MESH")
    print(f"[parlor] built {n_mesh} meshes")

    if args.render:
        render_views(args.views.split(","), samples=args.samples)
    # Bake before export: it rewrites the UVs, and the .glb has to carry them.
    if args.bake:
        bake(size=args.bake_size, samples=args.bake_samples)
    if args.export:
        export_glb(root)


if __name__ == "__main__":
    main()
