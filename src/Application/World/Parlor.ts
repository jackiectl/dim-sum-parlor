import * as THREE from 'three';
import Application from '../Application';
import Resources from '../Utils/Resources';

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
const NEON: { [name: string]: number } = {
    neonDimSum: 0xff479a,
    neonSumDim: 0x4dffc7,
    neonYumCha: 0x4dffc7,
};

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

        this.material = new THREE.MeshBasicMaterial({ map: texture });
        this.model = loaded.scene;

        this.model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                this.meshes[child.name] = child;
                const neon = NEON[child.name];
                child.material = neon
                    ? new THREE.MeshBasicMaterial({ color: neon })
                    : this.material;
            }
        });

        this.fan = this.model.getObjectByName('ceilingFan');
        this.scene.add(this.model);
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
