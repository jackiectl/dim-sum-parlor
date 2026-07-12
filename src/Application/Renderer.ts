import * as THREE from 'three';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass';
import { GammaCorrectionShader } from 'three/examples/jsm/shaders/GammaCorrectionShader';
import Application from './Application';
import Sizes from './Utils/Sizes';
import Camera from './Camera/Camera';
import UIEventBus from './UI/EventBus';
// @ts-ignore
import screenVert from './Shaders/screen/vertex.glsl';
// @ts-ignore
import screenFrag from './Shaders/screen/fragment.glsl';
import Time from './Utils/Time';

/** Objects on this layer bloom. Everything else is masked out. */
export const BLOOM_LAYER = 1;

/**
 * Selective bloom.
 *
 * The glow the neon throws onto the wall is baked and cannot move — it is pixels
 * in a JPEG. But a real tube also blooms in the LENS, and that part has to happen
 * at render time or the sign stays flat no matter how close you walk to it.
 *
 * The scene cannot simply be run through a bloom pass, because bloom takes
 * everything bright, and after the bake the marble and the porcelain are bright.
 * The whole room would haze over. So the frame is drawn twice: once with
 * everything that is NOT neon painted black, which leaves only the tubes to bloom,
 * and once normally — then the two are added. Standard three practice, and the
 * reason the pass needs a layer rather than a threshold.
 */
const DARK = new THREE.MeshBasicMaterial({ color: 0x000000 });

export default class Renderer {
    application: Application;
    sizes: Sizes;
    scene: THREE.Scene;
    cssScene: THREE.Scene;
    time: Time;
    overlay: THREE.Mesh;
    overlayScene: THREE.Scene;
    camera: Camera;
    overlayInstance: THREE.WebGLRenderer;
    instance: THREE.WebGLRenderer;
    cssInstance: CSS3DRenderer;
    raiseExposure: boolean;
    uniforms: {
        [uniform: string]: THREE.IUniform<any>;
    };

    bloomLayer: THREE.Layers;
    bloomComposer: EffectComposer;
    finalComposer: EffectComposer;
    /** Materials parked while their mesh is blacked out for the bloom pass. */
    stashed: { [uuid: string]: THREE.Material | THREE.Material[] };
    /**
     * True while the bloom composer's RenderPass runs. The floor mirror reads
     * this to skip re-rendering its reflection for a pass that paints the whole
     * room black anyway — the frame renders the scene four times without it.
     */
    renderingBloom: boolean;

    constructor() {
        this.application = new Application();
        this.time = this.application.time;
        this.sizes = this.application.sizes;
        this.scene = this.application.scene;
        this.cssScene = this.application.cssScene;
        this.overlayScene = this.application.overlayScene;
        this.camera = this.application.camera;

        this.stashed = {};
        this.renderingBloom = false;
        this.bloomLayer = new THREE.Layers();
        this.bloomLayer.set(BLOOM_LAYER);

        this.setInstance();
        this.setComposers();
    }

    setComposers() {
        const { width, height } = this.sizes;

        // Pass one: neon only, on black.
        const bloom = new UnrealBloomPass(
            new THREE.Vector2(width, height),
            0.85, // strength — enough to haze, not enough to smear the letters
            0.6, // radius
            0.0 // threshold: 0, because the mask already decided what glows
        );
        this.bloomComposer = new EffectComposer(this.instance);
        this.bloomComposer.renderToScreen = false;
        this.bloomComposer.addPass(new RenderPass(this.scene, this.camera.instance));
        this.bloomComposer.addPass(bloom);

        // Pass two: the room, plus that.
        const combine = new ShaderPass(
            new THREE.ShaderMaterial({
                uniforms: {
                    baseTexture: { value: null },
                    bloomTexture: { value: this.bloomComposer.renderTarget2.texture },
                },
                vertexShader: `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `,
                fragmentShader: `
                    uniform sampler2D baseTexture;
                    uniform sampler2D bloomTexture;
                    varying vec2 vUv;
                    void main() {
                        // Additive: light adds to a scene, it does not replace it.
                        // The 1.12 is a third of a stop of exposure — the night
                        // bake is honest about how dark the room is, and screens
                        // are dimmer than Cycles thinks.
                        gl_FragColor = texture2D(baseTexture, vUv) * 1.12
                                     + texture2D(bloomTexture, vUv);
                    }
                `,
                defines: {},
            }),
            'baseTexture'
        );
        combine.needsSwap = true;

        this.finalComposer = new EffectComposer(this.instance);
        this.finalComposer.addPass(new RenderPass(this.scene, this.camera.instance));
        this.finalComposer.addPass(combine);

        // Put sRGB back on the end. A composer renders through LINEAR render
        // targets, and renderer.outputEncoding only ever applied to the direct
        // render it just replaced — so without this the linear buffer is handed to
        // the screen as if it were already sRGB, and the whole parlor comes out
        // muddy and about two stops dark. It is the standard tax on adding
        // post-processing to a scene that did not have any.
        this.finalComposer.addPass(new ShaderPass(GammaCorrectionShader));

        // SMAA last, in sRGB space. The composer path bypasses the canvas's own
        // MSAA — EffectComposer renders into plain (non-multisampled) targets, so
        // `antialias: true` on the WebGLRenderer does NOTHING once a composer is
        // in the chain and every neon tube grows staircase edges. Same fix the
        // shop we studied ships.
        this.finalComposer.addPass(new SMAAPass(width, height));
    }

    /** Black out everything that is not on the bloom layer. */
    darken = (obj: THREE.Object3D) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || this.bloomLayer.test(obj.layers)) return;
        this.stashed[obj.uuid] = mesh.material;
        mesh.material = DARK;
    };

    restore = (obj: THREE.Object3D) => {
        const parked = this.stashed[obj.uuid];
        if (!parked) return;
        (obj as THREE.Mesh).material = parked;
        delete this.stashed[obj.uuid];
    };

    setInstance() {
        this.instance = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
        });
        // Settings
        // this.instance.physicallyCorrectLights = true;
        this.instance.outputEncoding = THREE.sRGBEncoding;
        // this.instance.toneMapping = THREE.ACESFilmicToneMapping;
        // this.instance.toneMappingExposure = 0.9;
        this.instance.setSize(this.sizes.width, this.sizes.height);
        this.instance.setPixelRatio(Math.min(this.sizes.pixelRatio, 2));
        this.instance.setClearColor(0x000000, 0.0);

        // Style
        this.instance.domElement.style.position = 'absolute';
        this.instance.domElement.style.zIndex = '1px';
        this.instance.domElement.style.top = '0px';

        document.querySelector('#webgl')?.appendChild(this.instance.domElement);

        this.overlayInstance = new THREE.WebGLRenderer();
        this.overlayInstance.setSize(this.sizes.width, this.sizes.height);
        this.overlayInstance.domElement.style.position = 'absolute';
        this.overlayInstance.domElement.style.top = '0px';
        this.overlayInstance.domElement.style.mixBlendMode = 'soft-light';
        this.overlayInstance.domElement.style.opacity = '0.12';
        // this.overlayInstance.domElement.style.mixBlendMode = 'luminosity';
        // this.overlayInstance.domElement.style.opacity = '1';
        this.overlayInstance.domElement.style.pointerEvents = 'none';

        document
            .querySelector('#overlay')
            ?.appendChild(this.overlayInstance.domElement);

        this.cssInstance = new CSS3DRenderer();
        this.cssInstance.setSize(this.sizes.width, this.sizes.height);
        this.cssInstance.domElement.style.position = 'absolute';
        this.cssInstance.domElement.style.top = '0px';

        document
            .querySelector('#css')
            ?.appendChild(this.cssInstance.domElement);

        this.uniforms = {
            u_time: { value: 1 },
        };

        this.overlay = new THREE.Mesh(
            new THREE.PlaneGeometry(10000, 10000),
            new THREE.ShaderMaterial({
                vertexShader: screenVert,
                fragmentShader: screenFrag,
                uniforms: this.uniforms,
                depthTest: false,
                depthWrite: false,
            })
        );

        this.overlayScene.add(this.overlay);
    }

    resize() {
        this.instance.setSize(this.sizes.width, this.sizes.height);
        this.instance.setPixelRatio(Math.min(this.sizes.pixelRatio, 2));

        this.cssInstance.setSize(this.sizes.width, this.sizes.height);

        this.overlayInstance.setSize(this.sizes.width, this.sizes.height);
        this.overlayInstance.setPixelRatio(Math.min(this.sizes.pixelRatio, 2));

        if (this.bloomComposer) {
            this.bloomComposer.setSize(this.sizes.width, this.sizes.height);
            this.finalComposer.setSize(this.sizes.width, this.sizes.height);
        }
    }

    update() {
        this.application.camera.instance.updateProjectionMatrix();
        if (this.uniforms) {
            this.uniforms.u_time.value = Math.sin(this.time.current * 0.01);
        }

        // Neon on black, blurred...
        this.renderingBloom = true;
        this.scene.traverse(this.darken);
        this.bloomComposer.render();
        this.scene.traverse(this.restore);
        this.renderingBloom = false;

        // ...then the room, with that added back on top.
        this.finalComposer.render();

        this.cssInstance.render(this.cssScene, this.camera.instance);
        this.overlayInstance.render(this.overlayScene, this.camera.instance);
        this.overlay.position.copy(this.camera.instance.position);
    }
}
