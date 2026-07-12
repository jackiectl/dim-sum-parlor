import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment';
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
 * The greybox ships with real materials and real lights. Once the scene is baked
 * this class swaps to a single MeshBasicMaterial + lightmap, the way the upstream
 * room works — the lights below are scaffolding, not the final look.
 */
export default class Parlor {
    application: Application;
    scene: THREE.Scene;
    resources: Resources;

    model: THREE.Group;
    /** Every named mesh in the glb, so props can be found without traversing. */
    meshes: { [name: string]: THREE.Mesh };
    fan: THREE.Object3D | undefined;

    constructor() {
        this.application = new Application();
        this.scene = this.application.scene;
        this.resources = this.application.resources;
        this.meshes = {};

        this.setModel();
        this.setEnvironment();
        this.setLights();
    }

    /**
     * Something for the metal to reflect.
     *
     * A metallic material has no diffuse colour — all it can show you is its
     * surroundings. With no environment map there is nothing to reflect, so every
     * metal renders BLACK: the brass lampshades came out as black discs and the
     * soup pot as a black tin, while Cycles showed them gold because a path tracer
     * has the actual room to bounce off. This is the single most common way a
     * model that looked right in Blender arrives broken in the browser.
     *
     * Dimmed hard — RoomEnvironment is a bright white studio, and at full strength
     * it floods the parlor with exactly the flat fill light the palette was
     * rebuilt to get rid of. It is here to feed the reflections, not to light the
     * room. All of this goes away once the scene is baked.
     */
    setEnvironment() {
        const pmrem = new THREE.PMREMGenerator(this.application.renderer.instance);
        const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environment = env;

        this.model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                const mat = child.material as THREE.MeshStandardMaterial;
                if (mat && 'envMapIntensity' in mat) mat.envMapIntensity = 0.25;
            }
        });

        pmrem.dispose();
    }

    setModel() {
        const loaded = this.resources.items.gltfModel.parlorModel;
        this.model = loaded.scene;

        this.model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                this.meshes[child.name] = child;
                child.castShadow = false;
                child.receiveShadow = false;
            }
        });

        this.fan = this.model.getObjectByName('ceilingFan');
        this.scene.add(this.model);
    }

    /**
     * Scaffolding light, matched to the Blender lighting the palette was judged
     * against — same lamp positions, same colours, same near-black ambient.
     *
     * The ambient is deliberately almost nothing. A generous ambient term is what
     * made the first pass look like a showroom: it fills the shadows, and with no
     * darks left the neon has nothing to burn against. Every useful photon in here
     * comes from a lamp, a sign, or the open door.
     *
     * This is temporary. Once the scene is baked these all go away and the room
     * becomes one MeshBasicMaterial + a lightmap, the way upstream works.
     */
    setLights() {
        this.scene.add(new THREE.AmbientLight(0xffe9d2, 0.14));

        // Blender (x, y, z) -> three (x, z, -y). Same three hanging lamps.
        const lamps: [number, number, number][] = [
            [-1950, 2700, -400],
            [600, 2700, 100],
            [2150, 2700, 1400],
        ];
        for (const [x, y, z] of lamps) {
            const bulb = new THREE.PointLight(0xffd0a0, 0.55, 7000, 2);
            bulb.position.set(x, y, z);
            this.scene.add(bulb);
        }

        // Daylight through the front door (-Z). The only cool light in the room,
        // and what stops the amber interior reading as a broken white balance.
        const door = new THREE.PointLight(0xb0cfff, 0.45, 9000, 2);
        door.position.set(0, 1100, -2700);
        this.scene.add(door);

        // The neon lights the wall it hangs on. Without this the signs are glowing
        // stickers — the giveaway that a scene has emission but no bounce.
        const neon: [number, number, number, number][] = [
            [0, 2740, 2730, 0xff479a],   // 點心, back wall
            [3260, 2200, -1000, 0x4dffc7], // 飲茶, side wall
        ];
        for (const [x, y, z, colour] of neon) {
            const glow = new THREE.PointLight(colour, 0.5, 4500, 2);
            glow.position.set(x, y, z);
            this.scene.add(glow);
        }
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
