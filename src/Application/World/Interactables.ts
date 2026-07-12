import * as THREE from 'three';
import Application from '../Application';
import Camera from '../Camera/Camera';

export interface Interactable {
    /** Meshes that answer to this hotspot. Several may map to one action. */
    objects: THREE.Object3D[];
    /**
     * Shown in the hover label. Keep it short — it sits under the cursor. A
     * function if it changes: the cart's says which cart you are on, and there is
     * no way to know that until you hover it.
     */
    label: string | (() => string);
    onClick: () => void;
    /** Meshes to tint on hover. Defaults to `objects`. */
    highlight?: THREE.Mesh[];
}

/** A click must land within this many pixels of where the pointer went down. */
const DRAG_SLOP_PX = 6;

// Electric cyan — the same tube the UI chrome uses. The old ember orange made
// sense against cream plaster; against the night bake it read as rust.
const HOVER_EMISSIVE = new THREE.Color(0x7fe7ff);

/**
 * Hover + click routing for the parlor's hotspots.
 *
 * Two things here are deliberately unlike the shop this scene is modelled on.
 *
 * It has hover state at all. That scene has none — no cursor change, no
 * highlight — and leans on a painted "click me" sign to teach you the room is
 * interactive. Cheaper to just light the prop up under the cursor.
 *
 * And a click is separated from an orbit-drag by pixel distance, not by
 * comparing the pointer's NDC magnitude within a ±10% band. The band is
 * multiplicative, so its width collapses to nothing near the middle of the
 * screen: clicks dead-centre are the hardest to land, which is exactly backwards.
 */
export default class Interactables {
    application: Application;
    scene: THREE.Scene;
    camera: Camera;
    raycaster: THREE.Raycaster;

    items: Interactable[];
    /** Occluders — hit these and the hotspot behind them does not fire. */
    blockers: THREE.Object3D[];

    hovered: Interactable | undefined;
    /** Original tint per mesh, so a highlight can be undone exactly. */
    saved: Map<THREE.Mesh, THREE.Color>;

    enabled: boolean;
    downAt: { x: number; y: number } | undefined;
    labelEl: HTMLDivElement;

    constructor() {
        this.application = new Application();
        this.scene = this.application.scene;
        this.camera = this.application.camera;
        this.raycaster = new THREE.Raycaster();

        this.items = [];
        this.blockers = [];
        this.saved = new Map();
        this.enabled = false;

        this.setLabel();
        this.setListeners();
    }

    register(item: Interactable) {
        // Blender hands every same-coloured prop the SAME material, so tinting one
        // steamer lid would light up every other prop sharing that colour. Give
        // each hotspot its own copy the moment it is registered.
        for (const mesh of this.highlightMeshes(item)) {
            mesh.material = (mesh.material as THREE.Material).clone();
        }
        this.items.push(item);
    }

    highlightMeshes(item: Interactable): THREE.Mesh[] {
        if (item.highlight) return item.highlight;
        const found: THREE.Mesh[] = [];
        for (const obj of item.objects) {
            obj.traverse((c) => {
                if (c instanceof THREE.Mesh) found.push(c);
            });
        }
        return found;
    }

    /** Walls, counter, floor — geometry that should swallow a click. */
    block(...objects: THREE.Object3D[]) {
        this.blockers.push(...objects.filter(Boolean));
    }

    setLabel() {
        this.labelEl = document.createElement('div');
        this.labelEl.className = 'hover-label';
        this.labelEl.style.display = 'none';
        document.body.appendChild(this.labelEl);
    }

    setListeners() {
        window.addEventListener('pointerdown', (e) => {
            this.downAt = { x: e.clientX, y: e.clientY };
        });

        window.addEventListener('pointerup', (e) => {
            if (!this.enabled || !this.downAt) return;
            const dx = e.clientX - this.downAt.x;
            const dy = e.clientY - this.downAt.y;
            this.downAt = undefined;
            if (Math.hypot(dx, dy) > DRAG_SLOP_PX) return; // an orbit drag, not a click

            const hit = this.pick(e.clientX, e.clientY);
            if (hit) {
                this.click();
                hit.onClick();
            }

            // A finger has no hover. It fires pointermove on the way down and then
            // never again, so without this the thing you tapped keeps its highlight
            // and its label for the rest of the session. Drop the hover with the
            // finger — a mouse, which really is still pointing at it, keeps it.
            if (e.pointerType !== 'mouse') this.setHovered(undefined);
        });

        window.addEventListener('pointermove', (e) => {
            if (!this.enabled) {
                this.setHovered(undefined);
                return;
            }
            this.setHovered(this.pick(e.clientX, e.clientY));
            this.labelEl.style.left = `${e.clientX}px`;
            this.labelEl.style.top = `${e.clientY}px`;
        });
    }

    /**
     * The sound of picking something up.
     *
     * Same click the monitor branch uses — the parlor is a different room, not a
     * different record. A touch of detune so a burst of clicks (paging through
     * carts) does not sound like a machine gun.
     */
    click() {
        const audio = this.application.world?.audioManager;
        if (!audio) return;
        audio.playAudio('mouseDown', { volume: 0.55, randDetuneScale: 0.08 });
    }

    /** The hotspot under the given screen point, if anything is in front of it. */
    pick(px: number, py: number): Interactable | undefined {
        const ndc = new THREE.Vector2(
            (px / window.innerWidth) * 2 - 1,
            -(py / window.innerHeight) * 2 + 1
        );
        this.raycaster.setFromCamera(ndc, this.camera.instance);

        const targets: THREE.Object3D[] = [];
        for (const item of this.items) targets.push(...item.objects);
        targets.push(...this.blockers);

        const hits = this.raycaster.intersectObjects(targets, true);
        if (!hits.length) return undefined;

        // Nearest hit wins. If that is a blocker, the hotspot is behind a wall.
        const first = hits[0].object;
        return this.items.find((item) =>
            item.objects.some((o) => o === first || this.isDescendant(first, o))
        );
    }

    isDescendant(child: THREE.Object3D, parent: THREE.Object3D): boolean {
        let p: THREE.Object3D | null = child.parent;
        while (p) {
            if (p === parent) return true;
            p = p.parent;
        }
        return false;
    }

    setHovered(item: Interactable | undefined) {
        if (item === this.hovered) return;

        if (this.hovered) this.paint(this.hovered, false);
        this.hovered = item;

        if (item) {
            this.paint(item, true);
            this.labelEl.textContent =
                typeof item.label === 'function' ? item.label() : item.label;
            this.labelEl.style.display = 'block';
            document.body.style.cursor = 'pointer';
        } else {
            this.labelEl.style.display = 'none';
            document.body.style.cursor = 'auto';
        }
    }

    /**
     * Tint a hotspot under the cursor.
     *
     * Two material types have to work here, and they highlight differently. Before
     * the bake the scene is MeshStandardMaterial, which has an `emissive` channel
     * to push. After the bake it is MeshBasicMaterial + a lightmap — and Basic has
     * NO emissive at all, so the old code silently did nothing and every hotspot
     * quietly stopped lighting up. Basic does have `color`, which multiplies the
     * map, so warming that up gives the same read.
     */
    paint(item: Interactable, on: boolean) {
        for (const mesh of this.highlightMeshes(item)) {
            const mat = mesh.material as THREE.MeshStandardMaterial &
                THREE.MeshBasicMaterial;
            if (!mat) continue;

            const channel: THREE.Color | undefined = mat.emissive ?? mat.color;
            if (!channel) continue;

            if (on) {
                if (!this.saved.has(mesh)) this.saved.set(mesh, channel.clone());
                if (mat.emissive) {
                    mat.emissive.copy(HOVER_EMISSIVE);
                    mat.emissiveIntensity = 0.35;
                } else {
                    // Basic: `color` multiplies the baked map, so lift it toward
                    // the highlight rather than replacing it — replacing would
                    // throw the bake away and the prop would go flat orange.
                    channel.copy(this.saved.get(mesh)!).lerp(HOVER_EMISSIVE, 0.45);
                }
            } else {
                const prev = this.saved.get(mesh);
                if (prev) channel.copy(prev);
                if (mat.emissive) mat.emissiveIntensity = 1;
            }
        }
    }
}
