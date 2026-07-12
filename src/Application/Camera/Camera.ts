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
import BezierEasing from 'bezier-easing';
import {
    CameraKeyframeInstance,
    ParallaxKeyframe,
    LoadingKeyframe,
    StaticKeyframe,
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

        // Out in the room the camera can sway freely; parked in front of something
        // you are meant to read, it holds nearly still.
        this.keyframes = {
            loading: new LoadingKeyframe(),
            hall: new ParallaxKeyframe(CameraKey.HALL, 1.0),
            table: new ParallaxKeyframe(CameraKey.TABLE, 0.7),
            counter: new ParallaxKeyframe(CameraKey.COUNTER, 0.5),
            cart: new ParallaxKeyframe(CameraKey.CART, 0.25),
            menu: new ParallaxKeyframe(CameraKey.MENU, 0.25),
            mahjong: new ParallaxKeyframe(CameraKey.MAHJONG, 0.3),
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

        const keyframe = this.keyframes[key];

        const posTween = new TWEEN.Tween(this.position)
            .to(keyframe.position, duration)
            .easing(easing || TWEEN.Easing.Quintic.InOut)
            .onComplete(() => {
                this.currentKeyframe = key;
                this.targetKeyframe = undefined;
                if (callback) callback();
            });

        const focTween = new TWEEN.Tween(this.focalPoint)
            .to(keyframe.focalPoint, duration)
            .easing(easing || TWEEN.Easing.Quintic.InOut);

        posTween.start();
        focTween.start();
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

    setFreeCamListeners() {
        UIEventBus.on('freeCamToggle', (toggle: boolean) => {
            // if (toggle === this.freeCam) return;
            if (toggle) {
                this.transition(
                    CameraKey.ORBIT_CONTROLS_START,
                    750,
                    BezierEasing(0.13, 0.99, 0, 1),
                    () => {
                        this.instance.position.copy(
                            this.keyframes.orbitControlsStart.position
                        );

                        this.orbitControls.update();
                        this.freeCam = true;
                    }
                );
                // @ts-ignore
                document.getElementById('webgl').style.pointerEvents = 'auto';
            } else {
                this.freeCam = false;
                this.transition(
                    CameraKey.HALL,
                    4000,
                    TWEEN.Easing.Exponential.Out
                );
                // @ts-ignore
                document.getElementById('webgl').style.pointerEvents = 'none';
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

        const { x, y, z } = this.keyframes.orbitControlsStart.focalPoint;
        this.orbitControls.target.set(x, y, z);

        this.orbitControls.enablePan = false;
        this.orbitControls.enableDamping = true;
        this.orbitControls.object.position.copy(
            this.keyframes.orbitControlsStart.position
        );
        this.orbitControls.dampingFactor = 0.05;
        this.orbitControls.maxPolarAngle = Math.PI / 2;
        // The parlor is 6.6 x 5.6 m. Upstream's limits were sized for a room an
        // order of magnitude bigger and would park free-cam outside the walls.
        this.orbitControls.minDistance = 1500;
        this.orbitControls.maxDistance = 9000;

        this.orbitControls.update();
    }

    update() {
        TWEEN.update();

        if (this.freeCam && this.orbitControls) {
            this.position.copy(this.orbitControls.object.position);
            this.focalPoint.copy(this.orbitControls.target);
            this.orbitControls.update();
            return;
        }

        for (const key in this.keyframes) {
            const _key = key as CameraKey;
            this.keyframes[_key].update();
        }

        if (this.currentKeyframe) {
            const keyframe = this.keyframes[this.currentKeyframe];
            this.position.copy(keyframe.position);
            this.focalPoint.copy(keyframe.focalPoint);
        }

        this.instance.position.copy(this.position);
        this.instance.lookAt(this.focalPoint);
    }
}
