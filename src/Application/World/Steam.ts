import * as THREE from 'three';
import Application from '../Application';
import Time from '../Utils/Time';
import Camera from '../Camera/Camera';
import Parlor from './Parlor';

// @ts-ignore
import fragmentShader from '../Shaders/coffee/fragment.glsl';
// @ts-ignore
import vertexShader from '../Shaders/coffee/vertex.glsl';

/**
 * Steam. The one thing in a parlor that is never still.
 *
 * The shader is upstream's, off the coffee cup in the bedroom — a scrolling noise
 * field faded out at the edges. It was a single plane bolted to one hardcoded
 * position; here it reads the props out of the scene, so a steam source is a mesh
 * name rather than a set of coordinates.
 *
 * The planes billboard around Y only. A full lookAt would tip them toward the
 * floor when the camera is high — and steam does not lean, it rises.
 */

type Source = {
    /** The mesh it rises from. */
    mesh: string;
    /** Millimetres above that mesh's top. */
    lift: number;
    w: number;
    h: number;
    opacity: number;
};

// `lift` is small on purpose. Steam leaves the lid — a plume that starts 400mm
// above its basket is not steam, it is a smudge hanging on the back wall, which
// is exactly what the first pass looked like. Narrow and faint beats big and
// opaque: this is a tea house, not a smoke machine.
// Opacities re-tuned for the night bake: against cream walls 0.2-0.3 read as
// haze, against near-black they read as white paint. Steam in a dark room is
// something you notice moving, not something you see.
const SOURCES: Source[] = [
    // The steamer stack. The tallest plume in the room, and the one the joke is
    // about — it should be the first thing that moves when you walk in.
    { mesh: 'steamerLid', lift: 30, w: 300, h: 820, opacity: 0.16 },
    // The soup. Publications is empty, but the pot is still on.
    { mesh: 'soupPotLid', lift: 20, w: 280, h: 620, opacity: 0.13 },
    // The baskets on the cart, just carried over from the kitchen.
    { mesh: 'cartBasketLid0', lift: 10, w: 190, h: 340, opacity: 0.10 },
    { mesh: 'cartBasketLid1', lift: 10, w: 190, h: 340, opacity: 0.10 },
    { mesh: 'cartBasketLid2', lift: 10, w: 190, h: 340, opacity: 0.10 },
];

export default class Steam {
    application: Application;
    scene: THREE.Scene;
    time: Time;
    camera: Camera;
    parlor: Parlor;

    plumes: THREE.Mesh[];
    materials: THREE.ShaderMaterial[];

    constructor(parlor: Parlor) {
        this.application = new Application();
        this.scene = this.application.scene;
        this.time = this.application.time;
        this.camera = this.application.camera;
        this.parlor = parlor;

        this.plumes = [];
        this.materials = [];

        this.setPlumes();
    }

    setPlumes() {
        for (const src of SOURCES) {
            const mesh = this.parlor.get(src.mesh);
            if (!mesh) continue;

            const pos = new THREE.Vector3();
            mesh.getWorldPosition(pos);

            const material = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                vertexShader,
                fragmentShader,
                uniforms: {
                    uTime: { value: 0 },
                    // Slower than the coffee it came from. A steamer breathes; an
                    // espresso is in a hurry.
                    uTimeFrequency: { value: 0.0006 },
                    uUvFrequency: { value: new THREE.Vector2(3, 5) },
                    // Cool grey, not warm white — at night steam is lit by the
                    // room, and this room's light is neon.
                    uColor: { value: new THREE.Color('#c4ccd6') },
                    uOpacity: { value: src.opacity },
                },
            });

            const plume = new THREE.Mesh(
                new THREE.PlaneGeometry(src.w, src.h),
                material
            );
            // The plane's origin is its middle, so lift by half its height to sit
            // the BOTTOM of the plume on the lid.
            plume.position.set(pos.x, pos.y + src.lift + src.h / 2, pos.z);

            this.scene.add(plume);
            this.plumes.push(plume);
            this.materials.push(material);
        }
    }

    update() {
        for (const material of this.materials) {
            material.uniforms.uTime.value = this.time.elapsed;
        }

        // Billboard around Y. Steam rises straight up no matter where you stand,
        // so only the heading turns to face the camera — never the pitch.
        const cam = this.camera.instance.position;
        for (const plume of this.plumes) {
            plume.rotation.y = Math.atan2(
                cam.x - plume.position.x,
                cam.z - plume.position.z
            );
        }
    }
}
