import * as THREE from 'three';
import Application from '../Application';
import Time from '../Utils/Time';
import Camera, { CameraKey } from '../Camera/Camera';
import UIEventBus from '../UI/EventBus';

/**
 * The little bao. 包仔.
 *
 * A third-person character in the parlor, driven with WASD / the arrow keys,
 * modelled on how messenger.abeto.co does it (studied from its shipped bundle,
 * reimplemented from scratch):
 *
 *  - the keys build an INTENT vector, normalised so diagonals are not faster;
 *  - intent is rotated into CAMERA space — "up" means "away from the camera",
 *    whatever the camera has been dragged to;
 *  - velocity chases intent with a frame-rate-independent lerp, and the body
 *    turns toward its velocity along the shortest angle, so releasing the keys
 *    never snaps the character around.
 *
 * The mascot itself is built from primitives right here — a steamed bao with
 * feet — because a baked scene has NO lights to shade a dynamic visitor. It
 * wears a MeshMatcapMaterial with a matcap painted on a canvas at startup:
 * matcaps carry their own lighting, which is the same trick the ramen shop
 * pulls for its spinning dish. A blob shadow underneath glues it to the floor.
 *
 * Millimetres, like everything in the parlor.
 */

const SPEED = 1550; // a brisk walk, mm/s
const ACCEL = 0.14; // how hard velocity chases intent, per 60fps frame
const TURN = 0.18; // how hard the body chases its heading
const RADIUS = 230; // collision circle

/** Roughly the bao's eye line — what the follow camera looks at. */
const HEAD_HEIGHT = 500;

/** Static furniture, as circles and boxes on the floor plan. Millimetres, three-space. */
const BOXES = [
    // The counter, and everything behind it — staff only.
    { x: 0, z: 2250, hx: 2350, hz: 700 },
    { x: 2150, z: 1500, hx: 540, hz: 540 }, // mahjong table
    { x: 3000, z: 500, hx: 320, hz: 320 }, // newspaper rack
    { x: -2000, z: -550, hx: 580, hz: 400 }, // the cart
];
const CIRCLES = [
    { x: 600, z: 0, r: 740 }, // the big tea table
    { x: 1950, z: -1650, r: 570 }, // the small one
];
/** The walls, minus the character's own radius. */
const ROOM = { x: 3050, zMin: -2540, zMax: 2560 };

export default class Character {
    application: Application;
    scene: THREE.Scene;
    time: Time;
    camera: Camera;

    group: THREE.Group;
    body: THREE.Group;
    footL: THREE.Mesh;
    footR: THREE.Mesh;

    velocity: THREE.Vector2;
    keys: [boolean, boolean, boolean, boolean]; // up, down, left, right
    heading: number;
    frozen: boolean;
    walkPhase: number;

    /** Waypoints the bao is walking on its own, front of array first. */
    autoPath: THREE.Vector2[] | null;
    onArrive: (() => void) | null;

    constructor() {
        this.application = new Application();
        this.scene = this.application.scene;
        this.time = this.application.time;
        this.camera = this.application.camera;

        this.velocity = new THREE.Vector2();
        this.keys = [false, false, false, false];
        this.heading = Math.PI; // facing the counter, like anyone walking in
        this.frozen = false;
        this.walkPhase = 0;
        this.autoPath = null;
        this.onArrive = null;

        this.group = new THREE.Group();
        this.body = new THREE.Group();
        this.group.add(this.body);
        this.buildMascot();

        // A few steps into the room, in the clear lane between the big table's
        // stools and the cart. The first spawn sat inside the table's collision
        // clearance and the solver shoved the bao sideways on frame one.
        this.group.position.set(-300, 0, -1100);
        this.group.rotation.y = this.heading;
        this.scene.add(this.group);

        this.setKeys();

        // Stand still while the project sheet is up — arrows scrolling the bao
        // around behind a modal reads as the page misbehaving.
        UIEventBus.on('projectDetail', () => (this.frozen = true));
        UIEventBus.on('projectDetailClosed', () => (this.frozen = false));
    }

    /** Where the follow camera looks. */
    head(): THREE.Vector3 {
        return new THREE.Vector3(
            this.group.position.x,
            HEAD_HEIGHT,
            this.group.position.z
        );
    }

    // ------------------------------------------------------------------
    // The mascot
    // ------------------------------------------------------------------

    /**
     * A matcap, painted rather than photographed: a sphere lit warm from the
     * upper left, with a faint pink bounce low on the right — the neon getting
     * into everything, including the visitor.
     */
    matcap(): THREE.CanvasTexture {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const ctx = c.getContext('2d')!;

        let g = ctx.createRadialGradient(96, 88, 20, 128, 128, 150);
        g.addColorStop(0, '#fffdf6');
        g.addColorStop(0.55, '#e2d8c8');
        g.addColorStop(0.85, '#9a8f84');
        g.addColorStop(1, '#6e655e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);

        g = ctx.createRadialGradient(190, 200, 5, 190, 200, 90);
        g.addColorStop(0, 'rgba(255, 130, 180, 0.35)');
        g.addColorStop(1, 'rgba(255, 130, 180, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);

        const texture = new THREE.CanvasTexture(c);
        texture.encoding = THREE.sRGBEncoding;
        return texture;
    }

    buildMascot() {
        const matcap = this.matcap();
        const skin = new THREE.MeshMatcapMaterial({
            matcap,
            color: new THREE.Color('#f6eede'),
        });
        const dark = new THREE.MeshMatcapMaterial({
            matcap,
            color: new THREE.Color('#3a3029'),
        });

        // The bun. Squashed, the way a good bao sits.
        const bun = new THREE.Mesh(
            new THREE.SphereGeometry(210, 24, 18),
            skin
        );
        bun.scale.y = 0.82;
        bun.position.y = 235;
        this.body.add(bun);

        // The pleat twist on top.
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(52, 78, 9), skin);
        tuft.position.y = 430;
        tuft.rotation.y = 0.4;
        this.body.add(tuft);

        // Face — on local +Z, which is the direction `heading` points. The
        // positions sit ON the squashed sphere's surface (z pushed out until
        // the ellipsoid equation says so): half-buried eyes read as nostrils.
        for (const side of [-1, 1]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(24, 10, 8), dark);
            eye.position.set(side * 70, 268, 196);
            this.body.add(eye);

            const blush = new THREE.Mesh(
                new THREE.CircleGeometry(20, 12),
                new THREE.MeshBasicMaterial({
                    color: '#ff8fb0',
                    transparent: true,
                    opacity: 0.75,
                })
            );
            blush.position.set(side * 118, 222, 176);
            blush.rotation.y = side * 0.55;
            this.body.add(blush);
        }

        // Feet. They alternate when walking.
        this.footL = new THREE.Mesh(
            new THREE.SphereGeometry(46, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            dark
        );
        this.footL.position.set(-85, 12, 30);
        this.footR = this.footL.clone();
        this.footR.position.x = 85;
        this.body.add(this.footL, this.footR);

        // The blob shadow — no lights means no shadow map, and a character
        // without a shadow floats. A soft dark disc is all it takes.
        const shadow = new THREE.Mesh(
            new THREE.CircleGeometry(250, 24),
            new THREE.MeshBasicMaterial({
                color: 0x000000,
                transparent: true,
                opacity: 0.34,
                depthWrite: false,
            })
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 6;
        this.group.add(shadow);
    }

    // ------------------------------------------------------------------
    // Input
    // ------------------------------------------------------------------

    setKeys() {
        const set = (code: string, down: boolean): boolean => {
            switch (code) {
                case 'KeyW': case 'ArrowUp': this.keys[0] = down; return true;
                case 'KeyS': case 'ArrowDown': this.keys[1] = down; return true;
                case 'KeyA': case 'ArrowLeft': this.keys[2] = down; return true;
                case 'KeyD': case 'ArrowRight': this.keys[3] = down; return true;
            }
            return false;
        };
        window.addEventListener('keydown', (e) => {
            // The arrows also scroll the page — not while they steer a bao.
            if (set(e.code, true)) e.preventDefault();
        });
        window.addEventListener('keyup', (e) => set(e.code, false));
        window.addEventListener('blur', () => this.keys.fill(false));
    }

    // ------------------------------------------------------------------
    // Pathfinding — the nav bar's "run there for me"
    // ------------------------------------------------------------------

    /**
     * Walk to a point on the floor by the shortest clear route.
     *
     * A* over a coarse grid of the floor plan, obstacles inflated by the bao's
     * own radius. The room is 6.6 x 5.6 m with six pieces of furniture — the
     * whole search space is ~700 cells, so there is nothing clever here, and
     * nothing clever is needed. Any manual key press cancels the errand.
     */
    walkTo(x: number, z: number, onArrive?: () => void) {
        const CELL = 220;
        const nx = Math.floor((ROOM.x * 2) / CELL);
        const nz = Math.floor((ROOM.zMax - ROOM.zMin) / CELL);
        const toWorld = (ix: number, iz: number) =>
            new THREE.Vector2(
                -ROOM.x + (ix + 0.5) * CELL,
                ROOM.zMin + (iz + 0.5) * CELL
            );
        const blocked = (ix: number, iz: number): boolean => {
            const p = toWorld(ix, iz);
            for (const b of BOXES) {
                if (
                    Math.abs(p.x - b.x) < b.hx + RADIUS &&
                    Math.abs(p.y - b.z) < b.hz + RADIUS
                )
                    return true;
            }
            for (const c of CIRCLES) {
                if (Math.hypot(p.x - c.x, p.y - c.z) < c.r + RADIUS) return true;
            }
            return false;
        };
        const cellOf = (wx: number, wz: number): [number, number] => [
            THREE.MathUtils.clamp(Math.floor((wx + ROOM.x) / CELL), 0, nx - 1),
            THREE.MathUtils.clamp(Math.floor((wz - ROOM.zMin) / CELL), 0, nz - 1),
        ];

        const start = cellOf(this.group.position.x, this.group.position.z);
        const goal = cellOf(x, z);

        // A*, 8-way, no cutting corners past a blocked cell.
        const key = (ix: number, iz: number) => iz * nx + ix;
        const open: [number, number, number][] = [[...start, 0]]; // ix, iz, g
        const came = new Map<number, number>();
        const gScore = new Map<number, number>([[key(...start), 0]]);
        const h = (ix: number, iz: number) =>
            Math.hypot(ix - goal[0], iz - goal[1]);

        let found = false;
        while (open.length) {
            let best = 0;
            for (let i = 1; i < open.length; i++) {
                const fa = open[i][2] + h(open[i][0], open[i][1]);
                const fb = open[best][2] + h(open[best][0], open[best][1]);
                if (fa < fb) best = i;
            }
            const [cx, cz, g] = open.splice(best, 1)[0];
            if (cx === goal[0] && cz === goal[1]) {
                found = true;
                break;
            }
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) {
                    if (!dx && !dz) continue;
                    const ix = cx + dx;
                    const iz = cz + dz;
                    if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
                    if (blocked(ix, iz)) continue;
                    // Diagonals may not squeeze between two blocked cells.
                    if (dx && dz && (blocked(cx + dx, cz) || blocked(cx, cz + dz)))
                        continue;
                    const ng = g + Math.hypot(dx, dz);
                    const k = key(ix, iz);
                    if (ng < (gScore.get(k) ?? Infinity)) {
                        gScore.set(k, ng);
                        came.set(k, key(cx, cz));
                        open.push([ix, iz, ng]);
                    }
                }
            }
        }
        if (!found) return; // goal buried in furniture — nav config error, not runtime

        // Rebuild, drop the start cell, and walk the exact target at the end.
        const cells: THREE.Vector2[] = [];
        let k = key(...goal);
        while (k !== key(...start)) {
            cells.unshift(toWorld(k % nx, Math.floor(k / nx)));
            k = came.get(k)!;
        }
        cells.push(new THREE.Vector2(x, z));

        this.autoPath = cells;
        this.onArrive = onArrive ?? null;
    }

    cancelWalk() {
        this.autoPath = null;
        this.onArrive = null;
    }

    // ------------------------------------------------------------------
    // Simulation
    // ------------------------------------------------------------------

    /**
     * Circle-against-the-furniture. Boxes push out along the axis of least
     * penetration; round tables push radially. Two passes settle the corners
     * well enough that nothing ever pops through a tabletop.
     */
    collide(p: THREE.Vector3) {
        for (let pass = 0; pass < 2; pass++) {
            p.x = THREE.MathUtils.clamp(p.x, -ROOM.x, ROOM.x);
            p.z = THREE.MathUtils.clamp(p.z, ROOM.zMin, ROOM.zMax);

            for (const b of BOXES) {
                const dx = p.x - b.x;
                const dz = p.z - b.z;
                const px = b.hx + RADIUS - Math.abs(dx);
                const pz = b.hz + RADIUS - Math.abs(dz);
                if (px <= 0 || pz <= 0) continue;
                if (px < pz) p.x += Math.sign(dx || 1) * px;
                else p.z += Math.sign(dz || 1) * pz;
            }

            for (const c of CIRCLES) {
                const dx = p.x - c.x;
                const dz = p.z - c.z;
                const d = Math.hypot(dx, dz);
                const min = c.r + RADIUS;
                if (d >= min || d === 0) continue;
                p.x = c.x + (dx / d) * min;
                p.z = c.z + (dz / d) * min;
            }
        }
    }

    update() {
        const dt = Math.min(this.time.delta, 66) / 1000; // clamp tab-switch spikes

        // Intent, in camera space. Only listened to out in the hall — parked in
        // front of the menu, the arrows belong to the page, not the bao.
        const intent = new THREE.Vector2();
        const listening =
            !this.frozen && this.camera.currentKeyframe === CameraKey.HALL;
        if (listening) {
            if (this.keys[0]) intent.y += 1;
            if (this.keys[1]) intent.y -= 1;
            if (this.keys[2]) intent.x -= 1;
            if (this.keys[3]) intent.x += 1;
            if (intent.lengthSq() > 0) {
                intent.normalize();
                // Hands on the wheel beat the chauffeur: a key press cancels
                // whatever errand the nav bar sent the bao on.
                this.cancelWalk();
            }
        }

        // Rotate intent by the camera's heading: forward is where you look.
        const cam = this.camera.instance;
        const fwd = new THREE.Vector3();
        cam.getWorldDirection(fwd);
        const yaw = Math.atan2(fwd.x, fwd.z);
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        const wish = new THREE.Vector2(
            (intent.x * cos + intent.y * sin) * SPEED,
            (intent.y * cos - intent.x * sin) * SPEED
        );

        // An errand overrides the (empty) manual intent: steer at the next
        // waypoint at full walk speed, in WORLD space — no camera involved.
        if (this.autoPath && !this.frozen) {
            const p = this.group.position;
            const next = this.autoPath[0];
            const dist = Math.hypot(next.x - p.x, next.y - p.z);
            const arriveRadius = this.autoPath.length > 1 ? 160 : 90;
            if (dist < arriveRadius) {
                this.autoPath.shift();
                if (!this.autoPath.length) {
                    const done = this.onArrive;
                    this.cancelWalk();
                    if (done) done();
                }
            } else {
                wish.set(
                    ((next.x - p.x) / dist) * SPEED,
                    ((next.y - p.z) / dist) * SPEED
                );
            }
        }

        // Frame-rate-independent chase (the abeto trick): same feel at any fps.
        const chase = 1 - Math.pow(1 - ACCEL, dt * 60);
        this.velocity.lerp(wish, chase);
        if (this.velocity.lengthSq() < 1) this.velocity.set(0, 0);

        const p = this.group.position;
        p.x += this.velocity.x * dt;
        p.z += this.velocity.y * dt;
        this.collide(p);

        // Turn toward travel, the short way round.
        const speed = this.velocity.length();
        if (speed > 40) {
            const goal = Math.atan2(this.velocity.x, this.velocity.y);
            let d = goal - this.heading;
            while (d > Math.PI) d -= Math.PI * 2;
            while (d < -Math.PI) d += Math.PI * 2;
            this.heading += d * (1 - Math.pow(1 - TURN, dt * 60));
            this.group.rotation.y = this.heading;
        }

        // The run cycle, all procedural: a hop, alternating feet, a lean.
        const ratio = Math.min(1, speed / SPEED);
        this.walkPhase += dt * (4 + 8 * ratio);
        const s = Math.sin(this.walkPhase * Math.PI);

        this.body.position.y = Math.abs(s) * 46 * ratio;
        this.body.rotation.x = 0.1 * ratio;
        this.footL.position.y = 12 + Math.max(0, s) * 60 * ratio;
        this.footR.position.y = 12 + Math.max(0, -s) * 60 * ratio;

        // Idle breathing — the parlor should never feel still, and neither
        // should its one customer.
        const breathe = 1 + Math.sin(this.time.elapsed * 0.002) * 0.012 * (1 - ratio);
        this.body.scale.set(breathe, 1 / breathe, breathe);
    }
}
