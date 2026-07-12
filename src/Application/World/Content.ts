import * as THREE from 'three';
import TWEEN from '@tweenjs/tween.js';
import Application from '../Application';
import Parlor from './Parlor';
import { keys } from '../Camera/CameraKeyframes';
import profile from '../../data/profile.json';

/**
 * Everything the parlor says, drawn at runtime from data/profile.json.
 *
 * This is iron law B, enforced in code: there is no such thing as a project
 * texture. The shop this scene is modelled on ships eight files named
 * project1.ktx2 … project8.ktx2 and eight matching closures, so a ninth project
 * means a new asset, a new closure and a new hitbox. Here a ninth project means
 * one more object in the JSON. The cart holds three baskets because three fit on
 * a cart — the rest roll up on the next one.
 *
 * Text is painted onto planes created here rather than onto the Blender meshes.
 * A cylinder's cap UV is a disc, so type baked onto a steamer lid would arrive
 * smeared and rotated; a plane's UV is a clean [0,1] and the canvas lands square.
 */

/**
 * Millimetres. The parlor is modelled 1 unit = 1 mm.
 *
 * LID_LABEL.w must stay under the basket pitch in tools/blender/parlor.py (350mm)
 * or neighbouring cards overlap.
 */
const LID_LABEL = { w: 330, h: 200 };
const MENU_PANEL = { w: 2100, h: 1180 };
const SOUP_LABEL = { w: 620, h: 300 };
const CREDITS = { w: 900, h: 900 };

const INK = '#2b1d16';
const PAPER = '#f4e4c8';
const RED = '#c1443a';
const MUTED = '#8c7a6b';

type Card = { title: string; body: string; muted?: boolean };

export default class Content {
    application: Application;
    scene: THREE.Scene;
    parlor: Parlor;

    lidLabels: THREE.Mesh[];
    cartPage: number;
    pages: Card[][];
    rolling: boolean;

    teapotLid: THREE.Object3D | undefined;
    lidHome: number;

    constructor(parlor: Parlor) {
        this.application = new Application();
        this.scene = this.application.scene;
        this.parlor = parlor;

        this.cartPage = 0;
        this.lidLabels = [];

        this.setCart();
        this.setMenu();
        this.setSoup();
        this.setCredits();
        this.setTeapot();
    }

    // ----------------------------------------------------------------------
    // The cart — projects, paginated by however many baskets a cart holds
    // ----------------------------------------------------------------------

    setCart() {
        const baskets = this.parlor.getAll('cartBasketLid');
        if (!baskets.length) return;

        this.pages = this.paginate(this.cards(), baskets.length);

        // The cart sits on the left of the room and the camera looks at it from
        // the right, so the basket with the SMALLEST x lands on the RIGHT of the
        // screen. Sorted by name the cards would read right-to-left. Sort them by
        // where they actually appear instead.
        const camera = keys.cart.position;
        const right = new THREE.Vector3()
            .subVectors(keys.cart.focalPoint, camera)
            .normalize()
            .cross(new THREE.Vector3(0, 1, 0));

        const ordered = [...baskets].sort((a, b) => {
            const pa = new THREE.Vector3();
            const pb = new THREE.Vector3();
            a.getWorldPosition(pa);
            b.getWorldPosition(pb);
            return pa.dot(right) - pb.dot(right);
        });

        for (const basket of ordered) {
            const pos = new THREE.Vector3();
            basket.getWorldPosition(pos);

            const label = this.makePanel(LID_LABEL.w, LID_LABEL.h);
            // A price card stands just behind its steamer and only a little above
            // it — any higher and it reads as floating rather than propped up.
            label.position.set(pos.x, pos.y + 150, pos.z + 70);
            // All three cards face the door, staying coplanar. Turning each one to
            // face the camera instead fans them out, and from an angled view the
            // near card then clips the corner off the one behind it.
            label.rotation.y = Math.PI;
            this.scene.add(label);
            this.lidLabels.push(label);
        }

        this.paintCart();
    }

    /**
     * Research first, then whatever is still coming. The "to be continued" cards
     * are not filler — iron law B wants the headroom to be visible, so an empty
     * basket says so out loud instead of quietly not existing.
     */
    cards(): Card[] {
        const cards: Card[] = profile.research.map((r: any) => ({
            title: r.title,
            body: r.hook,
        }));

        for (const soon of profile.coming_soon as any[]) {
            cards.push({ title: soon.label, body: soon.what, muted: true });
        }
        return cards;
    }

    paginate(cards: Card[], per: number): Card[][] {
        const pages: Card[][] = [];
        for (let i = 0; i < cards.length; i += per) {
            pages.push(cards.slice(i, i + per));
        }
        return pages.length ? pages : [[]];
    }

    paintCart() {
        const page = this.pages[this.cartPage] ?? [];
        this.lidLabels.forEach((label, i) => {
            const card = page[i];
            const canvas = this.canvas(LID_LABEL.w, LID_LABEL.h);
            const ctx = canvas.getContext('2d')!;

            this.paper(ctx, canvas.width, canvas.height);

            if (!card) {
                // An empty basket on the last cart. Say so.
                this.text(ctx, profile.labels.research_more, {
                    x: canvas.width / 2,
                    y: canvas.height / 2,
                    size: 26,
                    colour: MUTED,
                    align: 'center',
                    maxWidth: canvas.width - 80,
                });
            } else {
                this.text(ctx, card.title, {
                    x: 40,
                    y: 74,
                    size: 38,
                    colour: card.muted ? MUTED : INK,
                    weight: '600',
                    maxWidth: canvas.width - 80,
                    lineHeight: 46,
                });
                this.text(ctx, card.body, {
                    x: 40,
                    y: 190,
                    size: 24,
                    colour: card.muted ? MUTED : RED,
                    maxWidth: canvas.width - 80,
                    lineHeight: 32,
                    maxLines: 4,
                });
            }

            this.apply(label, canvas);
        });
    }

    /**
     * Roll this cart away and bring the next one up.
     *
     * There is only ever one cart. It leaves frame, gets re-dressed from the JSON
     * while nobody can see it, and rolls back in — so paging costs one texture
     * swap and zero geometry, however many projects there turn out to be. Which is
     * also just what a parlor does: the carts keep coming, and it is the same cart.
     */
    nextCart() {
        if (this.rolling || this.pages.length < 2) return;
        this.rolling = true;

        // The cart leaving, and the next one being set down in front of you.
        const audio = this.application.world?.audioManager;
        audio?.playAudio('mouseUp', { volume: 0.4, randDetuneScale: 0.1 });
        window.setTimeout(
            () => audio?.playAudio('mouseDown', { volume: 0.35, randDetuneScale: 0.1 }),
            980
        );

        const cart = this.parlor.model.getObjectByName('cart');
        const movers = [cart, ...this.lidLabels].filter(Boolean) as THREE.Object3D[];
        const homes = movers.map((m) => m.position.x);
        const OUT = 1800; // far enough to clear the doorway of the shot

        movers.forEach((m, i) => {
            new TWEEN.Tween(m.position)
                .to({ x: homes[i] - OUT }, 420)
                .easing(TWEEN.Easing.Quadratic.In)
                .start();
        });

        window.setTimeout(() => {
            this.cartPage = (this.cartPage + 1) % this.pages.length;
            this.paintCart();

            movers.forEach((m, i) => {
                m.position.x = homes[i] + OUT; // reappear from the other side
                new TWEEN.Tween(m.position)
                    .to({ x: homes[i] }, 640)
                    .easing(TWEEN.Easing.Quadratic.Out)
                    .onComplete(() => {
                        if (i === 0) this.rolling = false;
                    })
                    .start();
            });
        }, 440);
    }

    /** "1 / 3" — so it is obvious there are more carts behind this one. */
    cartLabel(): string {
        const of = this.pages.length;
        const n = this.cartPage + 1;
        return of > 1
            ? `Projects · 點心推車  ${n}/${of} — click for the next cart`
            : 'Projects · 點心推車';
    }

    // ----------------------------------------------------------------------
    // The menu board — about, skills, experience
    // ----------------------------------------------------------------------

    setMenu() {
        const face = this.parlor.get('menuFace');
        if (!face) return;

        const pos = new THREE.Vector3();
        face.getWorldPosition(pos);

        const panel = this.makePanel(MENU_PANEL.w, MENU_PANEL.h);
        // The board hangs on the -X wall, so its face looks toward +X.
        panel.position.set(pos.x + 30, pos.y, pos.z);
        panel.rotation.y = Math.PI / 2;
        this.scene.add(panel);

        const canvas = this.canvas(MENU_PANEL.w / 2, MENU_PANEL.h / 2);
        const ctx = canvas.getContext('2d')!;
        this.paper(ctx, canvas.width, canvas.height);

        const pad = 54;
        const colW = (canvas.width - pad * 3) / 2;

        this.text(ctx, profile.identity.display, {
            x: pad, y: 78, size: 48, colour: INK, weight: '700',
        });
        this.text(ctx, `${profile.identity.role} · ${profile.identity.affiliation}`, {
            x: pad, y: 118, size: 21, colour: RED, maxWidth: canvas.width - pad * 2,
        });
        this.text(ctx, profile.bio, {
            x: pad, y: 176, size: 21, colour: INK,
            maxWidth: canvas.width - pad * 2, lineHeight: 30, maxLines: 3,
        });

        // Two columns below the bio: skills on the left, the road so far on the
        // right. Both are loops over the JSON — neither knows how long it is.
        let y = 300;
        for (const group of profile.skills as any[]) {
            this.text(ctx, group.group, {
                x: pad, y, size: 19, colour: RED, weight: '600',
            });
            this.text(ctx, group.items.join(' · '), {
                x: pad, y: y + 26, size: 17, colour: INK,
                maxWidth: colW, lineHeight: 23, maxLines: 2,
            });
            y += 66;
        }

        const rx = pad * 2 + colW;
        let ry = 300;
        this.text(ctx, 'Experience', { x: rx, y: ry, size: 19, colour: RED, weight: '600' });
        ry += 30;
        for (const job of profile.experience as any[]) {
            this.text(ctx, `${job.role} — ${job.org}`, {
                x: rx, y: ry, size: 17, colour: INK, weight: '600',
                maxWidth: colW, lineHeight: 22, maxLines: 2,
            });
            this.text(ctx, job.when, { x: rx, y: ry + 42, size: 15, colour: MUTED });
            ry += 70;
        }
        this.text(ctx, profile.labels.experience_more, {
            x: rx, y: ry, size: 15, colour: MUTED, maxWidth: colW,
        });

        ry += 52;
        this.text(ctx, 'Timeline', { x: rx, y: ry, size: 19, colour: RED, weight: '600' });
        ry += 30;
        for (const t of (profile.timeline as any[]).slice(0, 5)) {
            this.text(ctx, `${t.when}  ${t.what}`, {
                x: rx, y: ry, size: 16, colour: INK, maxWidth: colW, lineHeight: 21, maxLines: 1,
            });
            ry += 26;
        }
        this.text(ctx, profile.labels.timeline_more, {
            x: rx, y: ry + 6, size: 15, colour: MUTED, maxWidth: colW,
        });

        this.apply(panel, canvas);
    }

    // ----------------------------------------------------------------------
    // The soup pot — publications. Empty, and it has to say why.
    // ----------------------------------------------------------------------

    setSoup() {
        const lid = this.parlor.get('soupPotLid');
        if (!lid) return;

        const pos = new THREE.Vector3();
        lid.getWorldPosition(pos);

        const label = this.makePanel(SOUP_LABEL.w, SOUP_LABEL.h);
        label.position.set(pos.x, pos.y + 300, pos.z - 40);
        label.rotation.y = Math.PI;
        this.scene.add(label);

        const canvas = this.canvas(SOUP_LABEL.w, SOUP_LABEL.h);
        const ctx = canvas.getContext('2d')!;
        this.paper(ctx, canvas.width, canvas.height);

        this.text(ctx, 'Publications · 靚湯', {
            x: canvas.width / 2, y: 100, size: 40, colour: INK,
            weight: '600', align: 'center',
        });
        // profile.publications is empty today. The board stays up regardless.
        const line = profile.publications.length
            ? `${profile.publications.length} papers`
            : profile.labels.publications_none;
        this.text(ctx, line, {
            x: canvas.width / 2, y: 180, size: 30, colour: MUTED, align: 'center',
        });

        this.apply(label, canvas);
    }

    // ----------------------------------------------------------------------
    // The mahjong table — credits
    // ----------------------------------------------------------------------

    /**
     * Credits, face up on the mahjong table.
     *
     * The MIT licence upstream ships under asks that its copyright notice travel
     * with the work. LICENSE.md carries it, which satisfies the letter — but a
     * file nobody opens is a poor way to thank someone whose engine this whole
     * room is standing on. So it is said out loud, in the building, where a
     * visitor will actually find it.
     */
    setCredits() {
        const table = this.parlor.get('mahjongTop');
        if (!table) return;

        const pos = new THREE.Vector3();
        table.getWorldPosition(pos);

        const panel = this.makePanel(CREDITS.w, CREDITS.h);
        panel.position.set(pos.x, pos.y + 40, pos.z);
        // Lie flat, facing the ceiling. The second turn is in-plane: without it the
        // texture's "up" points away from the door and the credits read upside down
        // to the only person who will ever stand here.
        panel.rotation.x = -Math.PI / 2;
        panel.rotation.z = Math.PI;
        this.scene.add(panel);

        // canvas() doubles for pixel density, so pass half the panel's size — the
        // layout below is in the canvas's own pixels.
        const canvas = this.canvas(CREDITS.w / 2, CREDITS.h / 2);
        const ctx = canvas.getContext('2d')!;
        this.paper(ctx, canvas.width, canvas.height);

        const pad = 56;
        this.text(ctx, 'Credits · 鳴謝', {
            x: pad, y: 84, size: 44, colour: INK, weight: '700',
        });

        const lines: [string, string][] = [
            ['Engine', 'henryjeff/portfolio-website — MIT. The camera rig, the loader and the render loop are his.'],
            ['Layout', 'Modelled after enderh3art/Ramen-Shop. Studied, never copied — its code is unlicensed.'],
            ['Built with', 'three.js · TypeScript · webpack · Blender (Cycles)'],
            ['The parlor', 'Scene, interactions and content by Tianlang (Jackie) Chen.'],
            ['Everything you read here', 'comes out of one profile.json. Adding a project does not touch the code.'],
        ];

        let y = 160;
        for (const [key, value] of lines) {
            this.text(ctx, key, { x: pad, y, size: 20, colour: RED, weight: '600' });
            this.text(ctx, value, {
                x: pad, y: y + 28, size: 18, colour: INK,
                maxWidth: canvas.width - pad * 2, lineHeight: 24, maxLines: 2,
            });
            y += 76;
        }

        this.text(ctx, 'x.sum(dim=-1) → Tianlang Chen', {
            x: canvas.width / 2, y: canvas.height - 46, size: 22,
            colour: MUTED, align: 'center',
        });

        this.apply(panel, canvas);
    }

    // ----------------------------------------------------------------------
    // The teapot — contact
    // ----------------------------------------------------------------------

    setTeapot() {
        this.teapotLid = this.parlor.get('teapotLid');
        if (this.teapotLid) this.lidHome = this.teapotLid.position.y;
    }

    /**
     * Tip the lid up and leave it there.
     *
     * In a parlor a lid tilted off its pot is the signal for "refill this" — you
     * do not have to say anything or catch anyone's eye. It is the politest
     * possible ask, which makes it the right gesture for a contact button.
     */
    liftTeapotLid() {
        if (!this.teapotLid) return;
        const lid = this.teapotLid;

        new TWEEN.Tween(lid.position)
            .to({ y: this.lidHome + 55 }, 420)
            .easing(TWEEN.Easing.Back.Out)
            .start();
        new TWEEN.Tween(lid.rotation)
            .to({ z: -0.5 }, 420)
            .easing(TWEEN.Easing.Back.Out)
            .start();

        window.location.href = `mailto:${profile.identity.email}`;
    }

    // ----------------------------------------------------------------------
    // Canvas plumbing
    // ----------------------------------------------------------------------

    /** An unlit quad. Unlit because the text must stay legible in a dim room. */
    makePanel(w: number, h: number): THREE.Mesh {
        return new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({
                transparent: true,
                side: THREE.DoubleSide,
            })
        );
    }

    canvas(w: number, h: number): HTMLCanvasElement {
        const c = document.createElement('canvas');
        // Two device pixels per scene unit — enough for the cart camera, which is
        // the closest anything gets to a label.
        c.width = Math.round(w * 2);
        c.height = Math.round(h * 2);
        return c;
    }

    paper(ctx: CanvasRenderingContext2D, w: number, h: number) {
        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = RED;
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, w - 20, h - 20);
    }

    /** Word-wrapped text. Breaks on CJK per character, on spaces otherwise. */
    text(
        ctx: CanvasRenderingContext2D,
        content: string,
        o: {
            x: number;
            y: number;
            size: number;
            colour: string;
            weight?: string;
            align?: CanvasTextAlign;
            maxWidth?: number;
            lineHeight?: number;
            maxLines?: number;
        }
    ) {
        ctx.fillStyle = o.colour;
        ctx.textAlign = o.align ?? 'left';
        ctx.font = `${o.weight ?? '400'} ${o.size}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;

        if (!o.maxWidth) {
            ctx.fillText(content, o.x, o.y);
            return;
        }

        const lines = this.wrap(ctx, content, o.maxWidth);
        const lh = o.lineHeight ?? o.size * 1.35;
        const limit = o.maxLines ?? lines.length;

        lines.slice(0, limit).forEach((line, i) => {
            const last = i === limit - 1 && lines.length > limit;
            ctx.fillText(last ? line.replace(/\s+\S*$/, '') + '…' : line, o.x, o.y + i * lh);
        });
    }

    wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
        // CJK has no spaces, so a space-only splitter would return one giant token
        // and never wrap. Split into words AND single CJK characters.
        const tokens = text.match(/[一-鿿　-〿]|[^\s一-鿿]+|\s+/g) ?? [];
        const lines: string[] = [];
        let line = '';

        for (const tok of tokens) {
            const next = line + tok;
            if (ctx.measureText(next).width > maxWidth && line.trim()) {
                lines.push(line.trimEnd());
                line = tok.trimStart();
            } else {
                line = next;
            }
        }
        if (line.trim()) lines.push(line.trimEnd());
        return lines;
    }

    apply(mesh: THREE.Mesh, canvas: HTMLCanvasElement) {
        const texture = new THREE.CanvasTexture(canvas);
        texture.encoding = THREE.sRGBEncoding;
        texture.anisotropy = 4;
        texture.needsUpdate = true;

        const mat = mesh.material as THREE.MeshBasicMaterial;
        if (mat.map) mat.map.dispose();
        mat.map = texture;
        mat.needsUpdate = true;
    }

    update() {}
}
