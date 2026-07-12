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
        this.setLights();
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
     * Scaffolding light. The parlor should feel warm and a bit dim — a tea house
     * at 3pm, not an operating theatre — so the lamps are amber and the ambient
     * is kept low enough that the neon actually reads as neon.
     */
    setLights() {
        this.scene.add(new THREE.AmbientLight(0xffe9d2, 0.55));

        const lamps: [number, number, number][] = [
            [-1950, 2700, -400],
            [600, 2700, 100],
            [2150, 2700, 1400],
        ];
        for (const [x, y, z] of lamps) {
            const bulb = new THREE.PointLight(0xffd9a8, 0.9, 6000, 2);
            bulb.position.set(x, y, z);
            this.scene.add(bulb);
        }

        // A cool bounce from the doorway, so the room is not lit from one side only.
        const door = new THREE.PointLight(0xbfd8ff, 0.35, 8000, 2);
        door.position.set(0, 2000, -2600);
        this.scene.add(door);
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
