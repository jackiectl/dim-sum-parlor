import * as THREE from 'three';
import TWEEN from '@tweenjs/tween.js';
import Application from '../Application';
import Parlor from './Parlor';
import UIEventBus from '../UI/EventBus';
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

// Night palette. The cards used to be paper-and-ink — right for a daytime
// teahouse, dead wrong pinned to a wall of neon. Now they are the dark glass
// the rest of the room is made of: charcoal panel, cyan tube around the edge,
// pink where the old red was.
const INK = '#e9f4f0';    // light text on the dark panel
const PAPER = '#10161c';  // the panel itself (name kept — it is what paper() fills)
const RED = '#ff5ba6';    // accent — neon pink
const CYAN = '#39d6ff';   // the border tube and cool accents
const MUTED = '#71808c';

/** One list, so measuring a block and drawing it can never disagree about width. */
const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

/** Where a column starts: under the bio on board one, under a running head after. */
const MENU_TOP = 300;
const MENU_TOP_CONT = 120;

type Card = { title: string; body: string; detail?: string; muted?: boolean };

/** Anything the menu board can say. Every field is optional; most blocks use one. */
type MenuBlock = {
    head?: string;   // a red section heading
    title?: string;  // a bold ink line
    body?: string;   // an ink paragraph
    note?: string;   // a small muted line
};

export default class Content {
    application: Application;
    scene: THREE.Scene;
    parlor: Parlor;

    lidLabels: THREE.Mesh[];
    /** Baskets in on-screen order, left to right — parallel to lidLabels. */
    orderedBaskets: THREE.Mesh[];
    cartPage: number;
    pages: Card[][];
    rolling: boolean;

    menuPanel: THREE.Mesh | undefined;
    menuPage: number;
    menuPages: MenuBlock[][][];

    teapotLid: THREE.Object3D | undefined;
    lidHome: number;

    soupLid: THREE.Object3D | undefined;
    soupLidHome: number;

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
        this.orderedBaskets = ordered;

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
            detail: r.detail,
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

    /** The card sitting on basket `i` of the cart that is currently out. */
    cardAt(i: number): Card | undefined {
        return (this.pages[this.cartPage] ?? [])[i];
    }

    /** What the hover label says over basket `i`. */
    basketLabel(i: number): string {
        const card = this.cardAt(i);
        if (!card) return profile.labels.research_more;
        return card.muted ? card.title : `${card.title} — 開籠 · open`;
    }

    /**
     * Lift the lid on one basket: the project detail overlay.
     *
     * This is what is INSIDE the steamer. The card on the lid is the menu line;
     * the overlay is the dish — profile.json's `detail` field, which until now
     * was loaded and then shown to nobody.
     */
    openCard(i: number) {
        const card = this.cardAt(i);
        if (!card || card.muted || !card.detail) {
            UIEventBus.dispatch('toast', {
                text: '敬請期待 · To be continued',
            });
            return;
        }
        this.application.world?.audioManager?.playAudio('mouseDown', {
            volume: 0.5,
            randDetuneScale: 0.06,
        });
        UIEventBus.dispatch('projectDetail', {
            title: card.title,
            hook: card.body,
            detail: card.detail,
        });
    }

    // ----------------------------------------------------------------------
    // The menu board — about, skills, experience
    // ----------------------------------------------------------------------

    /**
     * The board hangs on the -X wall, so its face looks toward +X.
     *
     * The first version of this laid the sections out at hardcoded y offsets and
     * let the loops run — which quietly broke iron law B in two different ways.
     * The timeline was cut with `.slice(0, 5)`, so entries six and up simply did
     * not exist and nothing on screen admitted it; and the skills and experience
     * loops advanced y with no bound, so a long enough profile.json just walked
     * the text off the bottom edge of the canvas. Both failures are invisible:
     * the board looks fine, it is only WRONG.
     *
     * So the board now measures. Sections become blocks, blocks flow into columns,
     * columns overflow onto more boards — and a real 水牌 IS several boards hung in
     * a row, so paging is what the object does anyway. Nothing is capped and
     * nothing is dropped; add twenty jobs to the JSON and you get more boards.
     */
    setMenu() {
        const face = this.parlor.get('menuFace');
        if (!face) return;

        const pos = new THREE.Vector3();
        face.getWorldPosition(pos);

        this.menuPanel = this.makePanel(MENU_PANEL.w, MENU_PANEL.h);
        this.menuPanel.position.set(pos.x + 30, pos.y, pos.z);
        this.menuPanel.rotation.y = Math.PI / 2;
        this.scene.add(this.menuPanel);

        this.menuPage = 0;
        this.paintMenu();
    }

    /**
     * Everything the board has to say, in order, as measurable pieces.
     *
     * A block is deliberately dumb — a red heading, a bold line, a paragraph, a
     * muted note, any subset. That is the entire vocabulary of this board, and
     * keeping it that small is what lets the layout measure a block without
     * knowing whether it came from `skills` or `experience`.
     */
    menuBlocks(): { left: MenuBlock[]; right: MenuBlock[] } {
        const left: MenuBlock[] = [];
        for (const group of profile.skills as any[]) {
            left.push({ head: group.group, body: group.items.join(' · ') });
        }

        const right: MenuBlock[] = [{ head: 'Experience' }];
        for (const job of profile.experience as any[]) {
            right.push({ title: `${job.role} — ${job.org}`, note: job.when });
        }
        right.push({ note: profile.labels.experience_more });

        right.push({ head: 'Timeline' });
        for (const t of profile.timeline as any[]) {
            right.push({ body: `${t.when}  ${t.what}` });
        }
        right.push({ note: profile.labels.timeline_more });

        return { left, right };
    }

    /** How tall this block will be once drawn into a column `w` wide. */
    blockHeight(ctx: CanvasRenderingContext2D, b: MenuBlock, w: number): number {
        let h = 0;
        if (b.head) h += 30;
        if (b.title) h += this.lineCount(ctx, b.title, w, 17, '600') * 22 + 4;
        if (b.body) h += this.lineCount(ctx, b.body, w, 17) * 23;
        if (b.note) h += 22;
        return h + 14; // the gap that keeps two blocks from touching
    }

    lineCount(
        ctx: CanvasRenderingContext2D,
        s: string,
        w: number,
        size: number,
        weight = '400'
    ): number {
        ctx.font = `${weight} ${size}px ${FONT}`;
        return this.wrap(ctx, s, w).length;
    }

    drawBlock(
        ctx: CanvasRenderingContext2D,
        b: MenuBlock,
        x: number,
        y: number,
        w: number
    ): number {
        const start = y;
        if (b.head) {
            this.text(ctx, b.head, { x, y, size: 19, colour: RED, weight: '600' });
            y += 30;
        }
        if (b.title) {
            const n = this.lineCount(ctx, b.title, w, 17, '600');
            this.text(ctx, b.title, {
                x, y, size: 17, colour: INK, weight: '600',
                maxWidth: w, lineHeight: 22,
            });
            y += n * 22 + 4;
        }
        if (b.body) {
            const n = this.lineCount(ctx, b.body, w, 17);
            this.text(ctx, b.body, {
                x, y, size: 17, colour: INK, maxWidth: w, lineHeight: 23,
            });
            y += n * 23;
        }
        if (b.note) {
            this.text(ctx, b.note, { x, y, size: 15, colour: MUTED, maxWidth: w });
            y += 22;
        }
        return y - start + 14;
    }

    /**
     * Pour each column DOWN its own board, and overflow onto the next board.
     *
     * The two columns are streams, not one stream chopped in half — skills on the
     * left, the road so far on the right. That split is the whole legibility of
     * the board, and an earlier pass here lost it: flowing everything through one
     * generic stream packed the left column solid and then spilled the timeline
     * into the right, where it arrived with no heading over it and three quarters
     * of the column empty underneath. Mechanically correct, and a mess to read.
     *
     * So a column that runs out of room continues in the SAME column on the next
     * board, and the board count is however many the longer stream needs.
     */
    menuFlow(ctx: CanvasRenderingContext2D, colW: number, h: number): MenuBlock[][][] {
        const { left, right } = this.menuBlocks();
        const cols = [
            this.flowColumn(ctx, left, colW, h),
            this.flowColumn(ctx, right, colW, h),
        ];

        const boards = Math.max(cols[0].length, cols[1].length);
        const pages: MenuBlock[][][] = [];
        for (let p = 0; p < boards; p++) {
            pages.push([cols[0][p] ?? [], cols[1][p] ?? []]);
        }
        return pages;
    }

    /** One column's worth of blocks, chopped into per-board runs. */
    flowColumn(
        ctx: CanvasRenderingContext2D,
        blocks: MenuBlock[],
        colW: number,
        h: number
    ): MenuBlock[][] {
        const top = (page: number) => (page === 0 ? MENU_TOP : MENU_TOP_CONT);
        const bottom = h - 64; // the board number lives down there

        const runs: MenuBlock[][] = [[]];
        let y = top(0);

        for (const b of blocks) {
            const bh = this.blockHeight(ctx, b, colW);
            // `y > top(...)` keeps a block that is simply taller than a whole
            // column from looping forever looking for a board it fits on.
            if (y + bh > bottom && y > top(runs.length - 1)) {
                runs.push([]);
                y = top(runs.length - 1);
            }
            runs[runs.length - 1].push(b);
            y += bh;
        }
        return runs;
    }

    paintMenu() {
        if (!this.menuPanel) return;

        const canvas = this.canvas(MENU_PANEL.w / 2, MENU_PANEL.h / 2);
        const ctx = canvas.getContext('2d')!;
        this.paper(ctx, canvas.width, canvas.height);

        const pad = 54;
        const colW = (canvas.width - pad * 3) / 2;

        this.menuPages = this.menuFlow(ctx, colW, canvas.height);
        const page = Math.min(this.menuPage, this.menuPages.length - 1);

        if (page === 0) {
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
        } else {
            this.text(ctx, profile.identity.display, {
                x: pad, y: 74, size: 24, colour: MUTED, weight: '600',
            });
        }

        this.menuPages[page].forEach((column, c) => {
            const x = pad + c * (colW + pad);
            let y = page === 0 ? MENU_TOP : MENU_TOP_CONT;
            for (const b of column) {
                y += this.drawBlock(ctx, b, x, y, colW);
            }
        });

        if (this.menuPages.length > 1) {
            this.text(ctx, `${page + 1} / ${this.menuPages.length}`, {
                x: canvas.width / 2, y: canvas.height - 30,
                size: 17, colour: MUTED, align: 'center',
            });
        }

        this.apply(this.menuPanel, canvas);
    }

    /** Next board along the wall. Same gesture as the next cart. */
    nextMenu() {
        if (!this.menuPages || this.menuPages.length < 2) return;
        this.menuPage = (this.menuPage + 1) % this.menuPages.length;
        this.application.world?.audioManager?.playAudio('mouseUp', {
            volume: 0.35,
            randDetuneScale: 0.1,
        });
        this.paintMenu();
    }

    menuLabel(): string {
        const of = this.menuPages?.length ?? 1;
        return of > 1
            ? `About · 水牌  ${this.menuPage + 1}/${of} — click to turn the board`
            : 'About · 水牌';
    }

    // ----------------------------------------------------------------------
    // The soup pot — publications. Empty, and it has to say why.
    // ----------------------------------------------------------------------

    setSoup() {
        const lid = this.parlor.get('soupPotLid');
        if (!lid) return;
        this.soupLid = lid;
        this.soupLidHome = lid.position.y;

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

    /**
     * Peek under the soup lid. There is nothing in the pot yet — that is the
     * joke, and the honest state of `publications` — but a lid that answers the
     * hand is the difference between a prop and a place.
     */
    peekSoup() {
        if (!this.soupLid) return;
        const lid = this.soupLid;

        new TWEEN.Tween(lid.position)
            .to({ y: this.soupLidHome + 60 }, 380)
            .easing(TWEEN.Easing.Back.Out)
            .chain(
                new TWEEN.Tween(lid.position)
                    .to({ y: this.soupLidHome }, 500)
                    .delay(650)
                    .easing(TWEEN.Easing.Bounce.Out)
            )
            .start();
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

    /**
     * An unlit quad. Unlit because the text must stay legible in a dim room —
     * and FRONT side only: with a free-orbiting camera a double-sided card
     * shows its text mirrored the moment you walk behind the cart, which reads
     * as a rendering bug. A blank back is what a real price card has anyway.
     */
    makePanel(w: number, h: number): THREE.Mesh {
        return new THREE.Mesh(
            new THREE.PlaneGeometry(w, h),
            new THREE.MeshBasicMaterial({
                transparent: true,
                side: THREE.FrontSide,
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
        // Dark glass, lit faintly from the top — a flat fill reads as a sticker.
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#151c24');
        g.addColorStop(1, PAPER);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // The border is a tube: a soft glow pass under a hot line, same way the
        // signs are painted. shadowBlur has to be reset or it bleeds into every
        // fillText that follows.
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 3;
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = 14;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(57, 214, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(14, 14, w - 28, h - 28);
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
        ctx.font = `${o.weight ?? '400'} ${o.size}px ${FONT}`;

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
