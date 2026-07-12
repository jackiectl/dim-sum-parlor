import * as THREE from 'three';
import { CameraKey } from './Camera';
import Time from '../Utils/Time';
import Application from '../Application';
import Mouse from '../Utils/Mouse';
import Sizes from '../Utils/Sizes';

export class CameraKeyframeInstance {
    position: THREE.Vector3;
    focalPoint: THREE.Vector3;

    constructor(keyframe: CameraKeyframe) {
        // Clone, don't alias. A live keyframe mutates its position every frame
        // (parallax, tweens), and holding the Vector3 out of `keys` by reference
        // would quietly rewrite the constant table the scene is authored against.
        this.position = keyframe.position.clone();
        this.focalPoint = keyframe.focalPoint.clone();
    }

    update() {}
}

/**
 * Where the camera stands in the parlor.
 *
 * These are the preview cameras from tools/blender/parlor.py, converted from
 * Blender to three: (x, y, z) becomes (x, z, -y). Depth is negated, so the front
 * door is at -Z and the back counter is at +Z. Millimetres.
 *
 * Approve an angle in a Blender render and it ships — that is the point of
 * keeping both lists in the same coordinates.
 */
export const keys: { [key in CameraKey]: CameraKeyframe } = {
    // Outside, above the roof. Only ever seen behind the loading screen.
    loading: {
        position: new THREE.Vector3(0, 5200, -9000),
        focalPoint: new THREE.Vector3(0, 600, 0),
    },
    // Just inside the door. The default, and the shot that has to sell the place.
    hall: {
        position: new THREE.Vector3(0, 1700, -2400),
        focalPoint: new THREE.Vector3(0, 1450, 2000),
    },
    // Sat down at the tea table, teapot within reach.
    table: {
        position: new THREE.Vector3(600, 1250, -1600),
        focalPoint: new THREE.Vector3(600, 850, 0),
    },
    // At the counter, under the neon.
    counter: {
        position: new THREE.Vector3(0, 1600, -100),
        focalPoint: new THREE.Vector3(0, 1750, 2300),
    },
    // The cart has rolled up to you. Nearly square-on: the price cards are
    // coplanar, and a steep angle would squash the far one to nothing.
    cart: {
        position: new THREE.Vector3(-1750, 1300, -1750),
        focalPoint: new THREE.Vector3(-2000, 1050, -550),
    },
    // Facing the menu board on the side wall.
    menu: {
        position: new THREE.Vector3(-1150, 1600, 500),
        focalPoint: new THREE.Vector3(-3260, 1900, 500),
    },
    // Leaning over the mahjong table. Credits are read from above, the way you
    // read a hand of tiles.
    mahjong: {
        position: new THREE.Vector3(2000, 1560, 380),
        focalPoint: new THREE.Vector3(2150, 760, 1500),
    },
    orbitControlsStart: {
        position: new THREE.Vector3(0, 2500, -5000),
        focalPoint: new THREE.Vector3(0, 1000, 0),
    },
};

/**
 * A fixed camera that drifts a little with the pointer.
 *
 * Every parked angle uses this. A perfectly still camera reads as a screenshot;
 * a few centimetres of parallax is what makes the room feel inhabited. `sway`
 * scales the effect — small when you are close to a prop and reading it, larger
 * out in the room where there is space to move.
 */
export class ParallaxKeyframe extends CameraKeyframeInstance {
    application: Application;
    mouse: Mouse;
    sizes: Sizes;
    origin: THREE.Vector3;
    originFoc: THREE.Vector3;
    targetPos: THREE.Vector3;
    targetFoc: THREE.Vector3;
    sway: number;

    constructor(key: CameraKey, sway: number = 1) {
        const keyframe = keys[key];
        super(keyframe);
        this.application = new Application();
        this.mouse = this.application.mouse;
        this.sizes = this.application.sizes;
        this.sway = sway;

        this.origin = new THREE.Vector3().copy(keyframe.position);
        this.originFoc = new THREE.Vector3().copy(keyframe.focalPoint);
        this.targetPos = new THREE.Vector3().copy(keyframe.position);
        this.targetFoc = new THREE.Vector3().copy(keyframe.focalPoint);
    }

    update() {
        // Pointer offset from screen centre, as a fraction in roughly [-1, 1].
        const nx = (this.mouse.x - this.sizes.width / 2) / (this.sizes.width / 2);
        const ny = (this.mouse.y - this.sizes.height / 2) / (this.sizes.height / 2);

        const posAmt = 120 * this.sway;
        const focAmt = 260 * this.sway;

        this.targetPos.x += (this.origin.x + nx * posAmt - this.targetPos.x) * 0.04;
        this.targetPos.y += (this.origin.y - ny * posAmt - this.targetPos.y) * 0.04;
        this.targetFoc.x += (this.originFoc.x + nx * focAmt - this.targetFoc.x) * 0.04;
        this.targetFoc.y += (this.originFoc.y - ny * focAmt - this.targetFoc.y) * 0.04;

        this.position.copy(this.targetPos);
        this.focalPoint.copy(this.targetFoc);
    }
}

/** The pre-entry shot: drifts slowly outside, so the loading screen has motion. */
export class LoadingKeyframe extends CameraKeyframeInstance {
    time: Time;
    origin: THREE.Vector3;

    constructor() {
        const keyframe = keys.loading;
        super(keyframe);
        this.origin = new THREE.Vector3().copy(keyframe.position);
        this.time = new Time();
    }

    update() {
        this.position.x = this.origin.x + Math.sin(this.time.elapsed * 0.00007) * 1800;
        this.position.y = this.origin.y + Math.sin(this.time.elapsed * 0.00004) * 600;
    }
}

export class StaticKeyframe extends CameraKeyframeInstance {
    constructor(key: CameraKey) {
        super(keys[key]);
    }

    update() {}
}
