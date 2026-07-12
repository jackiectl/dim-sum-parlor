import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import Application from '../Application';
import Resources from '../Utils/Resources';
import { BLOOM_LAYER } from '../Renderer';

/**
 * The dim sum hall itself — geometry from tools/blender/parlor.py.
 *
 * Coordinates: the glTF exporter converts Blender's Z-up to glTF's Y-up, so a
 * point authored at Blender (x, y, z) lands in three at (x, z, -y). Depth is
 * NEGATED. In here the front door is at -Z and the back counter is at +Z, which
 * is the opposite of how the Blender layout reads. Everything is in millimetres,
 * matching the camera keyframes.
 *
 * The room is BAKED. There is not a single light in this scene, and there is not
 * a single lit material: every mesh is a MeshBasicMaterial reading one lightmap,
 * and the shadow under the counter, the pink wash where the neon meets the wall
 * and the warm pool under each lamp are all just pixels in that image. A path
 * tracer worked them out once on a GPU (tools/bake.sbatch); the browser only has
 * to look them up. It is how the upstream room and the shop this is modelled on
 * both work — cheaper AND better looking, which is a trade you rarely get.
 *
 * The corollary, which bites: nothing in here responds to light any more. Moving
 * a prop does not change how it is lit, and a new prop arrives unlit until the
 * scene is baked again.
 */
/**
 * The neon does NOT read the bake.
 *
 * It still lights the room in Blender — the pink wash across the ceiling is baked
 * bounce, and it has to be. But a tube bright enough to throw that light blows
 * straight through the top of an 8-bit JPEG, so in the atlas the sign itself is a
 * clipped white rectangle: the shop's name, rendered in the one colour a neon
 * sign cannot be. So the tubes get flat colour in the browser instead, and the
 * glow around them stays baked. Bounce from the bake, hue from here.
 */
const NEON: {
    [name: string]: { text: string; colour: string; fill: number };
} = {
    // The shop sign, and the first thing through the door.
    neonDimSum: { text: '點心', colour: '#ff5ba6', fill: 0.62 },
    // The punchline, under the sign. A stack of steamers reduced along its last
    // dimension is one Tianlang Chen — and the joke survives any number of them,
    // which is exactly why it beats "eight baskets" (iron law B).
    neonSumDim: { text: '.sum(dim=-1)', colour: '#5effcd', fill: 0.80 },
    neonYumCha: { text: '飲茶', colour: '#5effcd', fill: 0.60 },
    // Over the door, so turning back toward the exit is not a void.
    neonYatJung: { text: '一盅兩件', colour: '#b478ff', fill: 0.66 },
};

/**
 * Bare tubes — the counter kick and the shelf washes. No lettering, so no text
 * quad; but like the signs they CANNOT read the bake, because anything bright
 * enough to light a wall clips to a white rectangle in an 8-bit atlas. Flat
 * colour here, baked glow around them, and the lens halo from the bloom layer.
 */
const STRIPS: { [name: string]: string } = {
    neonStripCounter: '#39d6ff',
    neonStripShelf0: '#ff5ba6',
    neonStripShelf1: '#ff5ba6',
};

/** Unlit backing plate. A neon tube is glass on a dark board, not a glowing slab. */
const NEON_BOARD = 0x140f14;

export default class Parlor {
    application: Application;
    scene: THREE.Scene;
    resources: Resources;

    model: THREE.Group;
    /** The one material the whole parlor shares. */
    material: THREE.MeshBasicMaterial;
    /** Every named mesh in the glb, so props can be found without traversing. */
    meshes: { [name: string]: THREE.Mesh };
    fan: THREE.Object3D | undefined;

    constructor() {
        this.application = new Application();
        this.scene = this.application.scene;
        this.resources = this.application.resources;
        this.meshes = {};

        this.setModel();
    }

    setModel() {
        const loaded = this.resources.items.gltfModel.parlorModel;
        const texture = this.resources.items.texture.parlorTexture;

        // glTF stores UVs with the origin at the top; Blender writes them from the
        // bottom. Without flipY=false the entire bake lands upside down — and it
        // looks plausible enough at a glance to waste an hour on.
        texture.flipY = false;
        texture.encoding = THREE.sRGBEncoding;

        // Anisotropic filtering, and the floor is the whole reason.
        //
        // Default anisotropy is 1, which means a surface seen at a grazing angle
        // gets sampled from a mip level chosen for its WORST-compressed axis — so
        // the floor, which runs away from the camera and is squashed to almost
        // nothing vertically on screen, is read from a mip so small the terrazzo
        // averages into wet concrete. It baked correctly, it rendered correctly in
        // Cycles, and it still arrived as mush: the detail was lost in the SAMPLER,
        // not in the texture.
        //
        // This is the fix for it, it is one line, and it is nearly free on any GPU
        // made this decade. Nothing about a bigger atlas would have helped.
        texture.anisotropy =
            this.application.renderer.instance.capabilities.getMaxAnisotropy();

        this.material = new THREE.MeshBasicMaterial({ map: texture });
        this.model = loaded.scene;

        this.model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                this.meshes[child.name] = child;
                if (NEON[child.name]) {
                    child.material = new THREE.MeshBasicMaterial({
                        color: NEON_BOARD,
                    });
                } else if (STRIPS[child.name]) {
                    child.material = new THREE.MeshBasicMaterial({
                        color: new THREE.Color(STRIPS[child.name]),
                    });
                    child.layers.enable(BLOOM_LAYER);
                } else {
                    child.material = this.material;
                }
            }
        });

        this.fan = this.model.getObjectByName('ceilingFan');
        this.scene.add(this.model);
        this.setNeon();
        this.setFloorMirror();
    }

    /**
     * The mopped-terrazzo mirror. The single biggest thing the shop we studied
     * does that a bake cannot: its floor carries a live planar reflection, run
     * at 4% opacity over the baked terrazzo, and every neon tube in the room
     * arrives in it. It is what makes a night interior read WET — and at this
     * opacity nobody consciously sees it, they just feel the floor stop being
     * cardboard.
     */
    setFloorMirror() {
        const room = this.get('floor');
        if (!room) return;

        const mirror = new Reflector(new THREE.PlaneGeometry(6600, 5600), {
            clipBias: 0.003,
            // Half-res: at 7% opacity a soft reflection is a BETTER one — full
            // res just aliases, and it costs a whole extra scene render.
            textureWidth: Math.floor(window.innerWidth / 2),
            textureHeight: Math.floor(window.innerHeight / 2),
            color: 0x777777,
        });
        mirror.rotateX(-Math.PI / 2);
        // A hair above the baked floor, or they z-fight.
        mirror.position.y = 4;

        const mat = mirror.material as THREE.ShaderMaterial;
        mat.transparent = true;
        // 5%, down from 7%: at 7 the lamp shades' bright undersides read as
        // white ghosts on the terrazzo from a high camera. At 5 the neon still
        // arrives and the ghosts sink into the floor.
        mat.uniforms.opacity = { value: 0.05 };
        mat.fragmentShader = mat.fragmentShader
            .replace('uniform vec3 color;', 'uniform vec3 color;\nuniform float opacity;')
            .replace(
                'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',
                'gl_FragColor = vec4( blendOverlay( base.rgb, color ), opacity );'
            );

        // The reflection re-renders the whole room. Doing that for the bloom
        // pass too — which paints everything black — doubles the cost for
        // nothing, so it sits the bloom pass out.
        const renderer = this.application.renderer;
        const draw = mirror.onBeforeRender;
        mirror.onBeforeRender = (...args: any[]) => {
            if (renderer.renderingBloom) return;
            // @ts-ignore three's onBeforeRender signature is positional
            draw(...args);
        };

        this.scene.add(mirror);
    }

    /**
     * Bend the neon into words.
     *
     * The signs were flat rectangles of colour — the shop's name rendered as a
     * blank pink slab. The lettering cannot go on the sign mesh itself, because
     * the bake re-laid every UV in the building into one shared atlas, so a box
     * face no longer has a clean [0,1] to print on. So each sign gets a quad
     * standing a few millimetres proud of it, carrying the text on a transparent
     * canvas — and the mesh behind it goes dark, which is what a real tube sits
     * on anyway.
     *
     * The glow spilling across the ceiling is still baked, and still comes from
     * the tube's original emission. Bounce from the bake, letters from here.
     */
    setNeon() {
        for (const [name, sign] of Object.entries(NEON)) {
            const mesh = this.meshes[name];
            if (!mesh) continue;

            mesh.geometry.computeBoundingBox();
            const box = mesh.geometry.boundingBox!;

            // WORLD scale, not the mesh's own. glTF does not bake an object's
            // scale into its vertices — it ships it as the node's TRS — so the
            // geometry here is a unit cube and every real dimension lives in the
            // transform chain: the sign's own 1.4 x 0.4, times the 1000 on the
            // parlor root that puts the scene in millimetres. Reading mesh.scale
            // alone sized the sign at 1.4mm and its canvas at 2x0 pixels, which is
            // why the lettering was not faint or misplaced — there was nowhere to
            // draw it at all.
            const worldScale = new THREE.Vector3();
            mesh.getWorldScale(worldScale);

            const size = new THREE.Vector3();
            box.getSize(size).multiply(worldScale);

            // A sign is a thin slab: its shortest axis is the way it faces.
            const w = Math.max(size.x, size.z);
            const h = size.y;

            const pos = new THREE.Vector3();
            mesh.getWorldPosition(pos);

            const quad = new THREE.Mesh(
                new THREE.PlaneGeometry(w * 0.97, h * 0.97),
                new THREE.MeshBasicMaterial({
                    map: this.neonTexture(sign.text, sign.colour, w, h, sign.fill),
                    transparent: true,
                    depthWrite: false,
                })
            );

            // Stand it off the wall, toward the middle of the room. Deriving the
            // direction from the room centre means a sign can be re-hung on any
            // wall in LAYOUT without touching this.
            const inward = new THREE.Vector3(-pos.x, 0, -pos.z).normalize();
            quad.position.copy(pos).addScaledVector(inward, 25);
            quad.lookAt(pos.clone().addScaledVector(inward, 1000));

            // The lettering is the only thing in the building that blooms. The
            // wall glow is baked; this is the halo in the lens.
            quad.layers.enable(BLOOM_LAYER);

            this.scene.add(quad);
        }
    }

    /** Glowing letters on a transparent field. */
    neonTexture(
        text: string,
        colour: string,
        w: number,
        h: number,
        fill: number
    ): THREE.CanvasTexture {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * 1.2);
        canvas.height = Math.round(h * 1.2);

        const ctx = canvas.getContext('2d')!;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const face =
            '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Droid Sans Fallback", system-ui, sans-serif';

        // Size from the height, then shrink until it actually FITS the width.
        // Without the second half, `.sum(dim=-1)` — twelve characters sized as if
        // it were two — overran the canvas, and the 44px glow around the overrun
        // filled the whole sign with light. The punchline rendered as a white bar.
        let px = canvas.height * fill;
        ctx.font = `600 ${px}px ${face}`;
        const maxWidth = canvas.width * 0.88;
        while (ctx.measureText(text).width > maxWidth && px > 8) {
            px *= 0.94;
            ctx.font = `600 ${px}px ${face}`;
        }

        // Painted repeatedly through a blur: the halo builds up around the stroke
        // the way light does in a real tube, and the core lands hot and white.
        ctx.shadowColor = colour;
        ctx.fillStyle = colour;
        for (const blur of [44, 26, 14]) {
            ctx.shadowBlur = blur;
            ctx.fillText(text, canvas.width / 2, canvas.height / 2);
        }
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#fff4fb';
        ctx.fillText(text, canvas.width / 2, canvas.height / 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.anisotropy = 4;
        return texture;
    }

    /** Find a mesh by the name it carries in the glb. */
    get(name: string): THREE.Mesh | undefined {
        return this.meshes[name];
    }

    /** Every mesh whose name starts with the given prefix, in index order. */
    getAll(prefix: string): THREE.Mesh[] {
        return Object.keys(this.meshes)
            .filter((n) => n.startsWith(prefix))
            .sort()
            .map((n) => this.meshes[n]);
    }

    update() {
        // The parlor should never feel still.
        if (this.fan) this.fan.rotation.y += 0.012;
    }
}
