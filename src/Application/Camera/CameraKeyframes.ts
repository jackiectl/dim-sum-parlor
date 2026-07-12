import * as THREE from 'three';
import { CameraKey } from './Camera';
import Time from '../Utils/Time';

export class CameraKeyframeInstance {
    position: THREE.Vector3;
    focalPoint: THREE.Vector3;

    constructor(keyframe: CameraKeyframe) {
        // Clone, don't alias. A live keyframe mutates its position every frame
        // (the loading drift), and holding the Vector3 out of `keys` by reference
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
 *
 * A keyframe is only where a shot STARTS: every parked zone hands the camera to
 * OrbitControls, so the guest can drag away from it (within that zone's clamps)
 * and the next transition picks them up from wherever they dragged to.
 */
export const keys: { [key in CameraKey]: CameraKeyframe } = {
    // Outside, above the roof. Only ever seen behind the loading screen.
    loading: {
        position: new THREE.Vector3(0, 5200, -9000),
        focalPoint: new THREE.Vector3(0, 600, 0),
    },
    // Just inside the door, pulled back and up over the bao's shoulder. The
    // shot that has to sell the place — wide enough (with the hall's 58° lens)
    // that the counter, the neon AND the cart all land in the first frame,
    // which the old close-up never managed. The focal point is the bao's head
    // at its spawn; the follow camera takes over from exactly here.
    // Height tuned by screenshot: 2000 was a god's-eye view of the tabletops;
    // 1350 puts the lens just over the bao's shoulder (~21° down), which is
    // the messenger-site angle, and low enough that the counter and the neon
    // fill the frame instead of the floor.
    hall: {
        position: new THREE.Vector3(-300, 1350, -2700),
        focalPoint: new THREE.Vector3(-300, 500, -1100),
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
