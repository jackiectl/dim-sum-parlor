import * as THREE from 'three';
import Application from '../Application';
import Sizes from '../Utils/Sizes';
import EventEmitter from '../Utils/EventEmitter';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import TWEEN from '@tweenjs/tween.js';
import Renderer from '../Renderer';
import Resources from '../Utils/Resources';
import UIEventBus from '../UI/EventBus';
import Time from '../Utils/Time';
import {
    CameraKeyframeInstance,
    LoadingKeyframe,
    StaticKeyframe,
    keys,
} from './CameraKeyframes';

/**
 * The zones of the parlor. Each is a parked camera the guest is flown to; the
 * hotspots in Interactables decide when. Adding a zone is one enum entry plus one
 * keyframe — no other file needs to know.
 */
export enum CameraKey {
    LOADING = 'loading',
    HALL = 'hall',
    TABLE = 'table',
    COUNTER = 'counter',
    CART = 'cart',
    MENU = 'menu',
    MAHJONG = 'mahjong',
    ORBIT_CONTROLS_START = 'orbitControlsStart',
}

/** The screen every keyframe in this room was framed on. */
const DESIGN_ASPECT = 16 / 9;
const DESIGN_FOV = 48;
/** Past this the lens stops being wide and starts being a fisheye. */
const MAX_FOV = 78;

/**
 * How far a zone lets you drag away from its parked shot.
 *
 * This is the shop-we-studied's camera model: OrbitControls is always live, and
 * each zone only decides HOW live. `az` and `pol` are ± radians around the parked
 * azimuth/polar angle; distances are absolute millimetres from the zone's focal
 * point. Out in the hall you can swing most of the way around the room; parked in
 * front of something you are meant to read, the leash is short so the text never
 * leaves the frame. There is no zone where dragging does nothing — a camera that
 * ignores the mouse reads as a broken page.
 */
type OrbitZone = { az: number; pol: number; minDist: number; maxDist: number };

const ORBIT: { [key in CameraKey]?: OrbitZone } = {
    hall: { az: 0.95, pol: 0.24, minDist: 1400, maxDist: 3000 },
    table: { az: 0.4, pol: 0.2, minDist: 900, maxDist: 2300 },
    counter: { az: 0.38, pol: 0.18, minDist: 1100, maxDist: 2700 },
    cart: { az: 0.24, pol: 0.16, minDist: 800, maxDist: 2000 },
    menu: { az: 0.2, pol: 0.15, minDist: 1300, maxDist: 2500 },
    mahjong: { az: 0.3, pol: 0.18, minDist: 900, maxDist: 2000 },
    orbitControlsStart: { az: Infinity, pol: 0.6, minDist: 1500, maxDist: 9000 },
};

/** Keep the camera off the floor and out of the ceiling in every zone. */
const POLAR_FLOOR = 0.55; // radians from straight up
const POLAR_CEIL = 1.72;

export default class Camera extends EventEmitter {
    application: Application;
    sizes: Sizes;
    scene: THREE.Scene;
    instance: THREE.PerspectiveCamera;
    renderer: Renderer;
    resources: Resources;
    time: Time;

    position: THREE.Vector3;
    focalPoint: THREE.Vector3;

    freeCam: boolean;
    orbitControls: OrbitControls;

    currentKeyframe: CameraKey | undefined;
    targetKeyframe: CameraKey | undefined;
    keyframes: { [key in CameraKey]: CameraKeyframeInstance };

    constructor() {
        super();
        this.application = new Application();
        this.sizes = this.application.sizes;
        this.scene = this.application.scene;
        this.renderer = this.application.renderer;
        this.resources = this.application.resources;
        this.time = this.application.time;

        this.position = new THREE.Vector3(0, 0, 0);
        this.focalPoint = new THREE.Vector3(0, 0, 0);

        this.freeCam = false;

        this.keyframes = {
            loading: new LoadingKeyframe(),
            hall: new StaticKeyframe(CameraKey.HALL),
            table: new StaticKeyframe(CameraKey.TABLE),
            counter: new StaticKeyframe(CameraKey.COUNTER),
            cart: new StaticKeyframe(CameraKey.CART),
            menu: new StaticKeyframe(CameraKey.MENU),
            mahjong: new StaticKeyframe(CameraKey.MAHJONG),
            orbitControlsStart: new StaticKeyframe(CameraKey.ORBIT_CONTROLS_START),
        };

        this.setPostLoadTransition();
        this.setInstance();
        this.setFreeCamListeners();
    }

    /** Fly back out to the middle of the hall. Every zone's way out. */
    toHall() {
        this.transition(CameraKey.HALL, 1200);
    }

    transition(
        key: CameraKey,
        duration: number = 1000,
        easing?: any,
        callback?: () => void
    ) {
        if (this.currentKeyframe === key) return;

        if (this.targetKeyframe) TWEEN.removeAll();

        this.currentKeyframe = undefined;
        this.targetKeyframe = key;

        // The flight is hand-animated, so the controls let go of the camera. They
        // pick it up again at the far end, parked on the zone's keyframe.
        if (this.orbitControls) this.orbitControls.enabled = false;

        // The UI shows the way back out whenever we are anywhere but the hall.
        UIEventBus.dispatch('cameraZone', key);

        const keyframe = this.keyframes[key];

        const posTween = new TWEEN.Tween(this.position)
            .to(keyframe.position, duration)
            .easing(easing || TWEEN.Easing.Quintic.InOut)
            .onComplete(() => {
                this.targetKeyframe = undefined;
                this.park(key);
                if (callback) callback();
            });

        const focTween = new TWEEN.Tween(this.focalPoint)
            .to(keyframe.focalPoint, duration)
            .easing(easing || TWEEN.Easing.Quintic.InOut);

        posTween.start();
        focTween.start();
    }

    /**
     * Hand the parked camera to OrbitControls, on this zone's leash.
     *
     * The clamps are computed from wherever the shot actually parked, not from
     * constants: the azimuth window is ±zone.az around the parked azimuth, which
     * is what lets one table describe zones that face four different walls.
     * OrbitControls (r125+) accepts a window that crosses the ±π seam, which
     * matters because most of this room's shots look toward +Z — dead on it.
     */
    park(key: CameraKey) {
        this.currentKeyframe = key;
        if (key === CameraKey.LOADING || !this.orbitControls) return;

        const zone = ORBIT[key];
        if (!zone) return;

        const keyframe = this.keyframes[key];
        this.orbitControls.target.copy(keyframe.focalPoint);
        this.instance.position.copy(keyframe.position);

        const offset = new THREE.Vector3().subVectors(
            keyframe.position,
            keyframe.focalPoint
        );
        const spherical = new THREE.Spherical().setFromVector3(offset);

        this.orbitControls.minAzimuthAngle = isFinite(zone.az)
            ? spherical.theta - zone.az
            : -Infinity;
        this.orbitControls.maxAzimuthAngle = isFinite(zone.az)
            ? spherical.theta + zone.az
            : Infinity;
        this.orbitControls.minPolarAngle = Math.max(
            POLAR_FLOOR,
            spherical.phi - zone.pol
        );
        this.orbitControls.maxPolarAngle = Math.min(
            POLAR_CEIL,
            spherical.phi + zone.pol
        );
        this.orbitControls.minDistance = zone.minDist;
        this.orbitControls.maxDistance = zone.maxDist;

        this.orbitControls.enabled = true;
        this.orbitControls.update();
    }

    setInstance() {
        // 48°, not upstream's 35°. That was chosen for a bedroom you view from
        // across the room; the parlor is 5.6 m deep and the camera is already
        // against the front door, so there is nowhere left to back up to. A
        // narrow lens in a small room shows you a wall. This roughly matches the
        // 20 mm preview lens the Blender layout was judged with.
        this.instance = new THREE.PerspectiveCamera(
            DESIGN_FOV,
            this.sizes.width / this.sizes.height,
            10,
            900000
        );
        this.applyFov();
        this.currentKeyframe = CameraKey.LOADING;

        this.scene.add(this.instance);
    }

    /**
     * Hold the framing sideways.
     *
     * three's `fov` is the VERTICAL field of view, so a fixed 48° means the
     * HORIZONTAL view collapses as the window narrows — on a portrait phone
     * (aspect ~0.46) it comes to about 23°, which is a sliver of the counter with
     * the neon cropped off the sides. Every keyframe in this room was framed on a
     * wide screen, and none of them survive the rotation.
     *
     * So the vertical FOV is widened to keep the HORIZONTAL one at whatever it was
     * on a 16:9 screen. Uncapped that asks for 120° on a phone, which is a fisheye
     * — hence the ceiling. A phone cannot see a 6.6 m room from just inside its
     * door, and no projection maths fixes that; the cap just decides how gracefully
     * it fails, and leaves the rest to orbit.
     */
    applyFov() {
        const aspect = this.sizes.width / this.sizes.height;
        this.instance.aspect = aspect;

        if (aspect >= DESIGN_ASPECT) {
            this.instance.fov = DESIGN_FOV;
        } else {
            const half = THREE.MathUtils.degToRad(DESIGN_FOV) / 2;
            const wide = 2 * Math.atan((Math.tan(half) * DESIGN_ASPECT) / aspect);
            this.instance.fov = Math.min(
                MAX_FOV,
                THREE.MathUtils.radToDeg(wide)
            );
        }
        this.instance.updateProjectionMatrix();
    }

    /** Free cam is just the longest leash: the whole room, from outside it. */
    setFreeCamListeners() {
        UIEventBus.on('freeCamToggle', (toggle: boolean) => {
            if (toggle) {
                this.freeCam = true;
                this.transition(CameraKey.ORBIT_CONTROLS_START, 750);
            } else {
                this.freeCam = false;
                this.transition(
                    CameraKey.HALL,
                    2000,
                    TWEEN.Easing.Exponential.Out
                );
            }
        });
    }

    setPostLoadTransition() {
        UIEventBus.on('loadingScreenDone', () => {
            this.transition(CameraKey.HALL, 2500, TWEEN.Easing.Exponential.Out);
        });
    }

    resize() {
        this.applyFov();
    }

    createControls() {
        this.renderer = this.application.renderer;
        this.orbitControls = new OrbitControls(
            this.instance,
            this.renderer.instance.domElement
        );

        this.orbitControls.enablePan = false;
        this.orbitControls.enableDamping = true;
        this.orbitControls.dampingFactor = 0.06;
        // Slow hands. The room is 6.6 m wide and the leashes are short; at the
        // default speed a flick of the wrist uses the whole window and the motion
        // reads as nervous rather than deliberate.
        this.orbitControls.rotateSpeed = 0.45;
        this.orbitControls.zoomSpeed = 0.6;

        // Parked nowhere yet — the loading keyframe drives until entry.
        this.orbitControls.enabled = false;
    }

    update() {
        TWEEN.update();

        if (this.targetKeyframe) {
            // Mid-flight: the tweens own the camera.
            this.instance.position.copy(this.position);
            this.instance.lookAt(this.focalPoint);
            return;
        }

        if (this.currentKeyframe === CameraKey.LOADING) {
            const keyframe = this.keyframes.loading;
            keyframe.update();
            this.position.copy(keyframe.position);
            this.focalPoint.copy(keyframe.focalPoint);
            this.instance.position.copy(this.position);
            this.instance.lookAt(this.focalPoint);
            return;
        }

        if (this.orbitControls && this.orbitControls.enabled) {
            // Parked: the guest owns the camera, on this zone's leash. Keep
            // position/focalPoint synced so the next transition starts from
            // wherever they dragged to, not from the zone's official spot.
            this.orbitControls.update();
            this.position.copy(this.instance.position);
            this.focalPoint.copy(this.orbitControls.target);
        }
    }
}
