import * as THREE from 'three';
import TWEEN from '@tweenjs/tween.js';
import Application from '../Application';
import Resources from '../Utils/Resources';
import Camera, { CameraKey } from '../Camera/Camera';
import UIEventBus from '../UI/EventBus';
import AudioManager from '../Audio/AudioManager';
import Parlor from './Parlor';
import Interactables from './Interactables';
import Content from './Content';
import Steam from './Steam';
import Character from './Character';

/**
 * The parlor and everything you can do in it.
 *
 * A zone is a camera keyframe plus a hotspot that flies you there. That is the
 * whole navigation model — there is deliberately no mode enum. The shop this is
 * modelled on carries thirteen modes and guards every handler with
 * `if (mode === expected)`, which buys it exactly one thing: you cannot click the
 * vending machine while already at the vending machine. Re-parking the camera on
 * a second click is a fine answer to that, and it costs no state. Escape, or the
 * door, walks you back to the hall.
 */
export default class World {
    application: Application;
    scene: THREE.Scene;
    resources: Resources;
    camera: Camera;

    parlor: Parlor;
    interactables: Interactables;
    content: Content;
    steam: Steam;
    character: Character;
    audioManager: AudioManager;

    constructor() {
        this.application = new Application();
        this.scene = this.application.scene;
        this.resources = this.application.resources;
        this.camera = this.application.camera;

        this.resources.on('ready', () => {
            this.parlor = new Parlor();
            this.interactables = new Interactables();
            this.content = new Content(this.parlor);
            this.steam = new Steam(this.parlor);
            this.character = new Character();
            // The follow camera orbits the bao whenever we are in the hall.
            this.camera.followTarget = () => this.character.head();
            this.audioManager = new AudioManager();

            this.setHotspots();
            this.setEscape();
            this.interactables.enabled = true;
        });
    }

    setHotspots() {
        const p = this.parlor;
        const i = this.interactables;

        // Scenery that should swallow a click, so you cannot reach the cart
        // through the back of the building.
        i.block(
            ...p.getAll('wall'),
            ...p.getAll('floor'),
            ...p.getAll('ceiling'),
            ...p.getAll('counter')
        );

        // The baskets — one project each. Registered BEFORE the cart: the cart
        // hotspot matches every descendant of the cart empty, and the picker
        // returns the first registered item that claims a mesh, so the specific
        // hotspot has to outrank the general one.
        //
        // From across the room a basket behaves like the cart (walks you over).
        // Standing at the cart, a click lifts that basket's lid: the project
        // detail overlay, which is what is actually inside the steamer.
        (this.content.orderedBaskets ?? []).forEach((basket, idx) => {
            i.register({
                objects: [basket, this.content.lidLabels[idx]].filter(Boolean),
                label: () =>
                    this.camera.currentKeyframe === CameraKey.CART
                        ? this.content.basketLabel(idx)
                        : this.content.cartLabel(),
                onClick: () => {
                    if (this.camera.currentKeyframe === CameraKey.CART) {
                        this.content.openCard(idx);
                    } else {
                        this.camera.transition(CameraKey.CART, 1200);
                    }
                },
                highlight: [basket],
            });
        });

        // The cart — projects. First click brings the cart to you. Once you are
        // already at it, a click on the cart body sends it away and rolls the
        // next one up — which is how a parlor works, and means paging needs no
        // separate button to discover.
        const cart = p.model.getObjectByName('cart');
        if (cart) {
            i.register({
                objects: [cart],
                label: () => this.content.cartLabel(),
                onClick: () => {
                    if (this.camera.currentKeyframe === CameraKey.CART) {
                        this.content.nextCart();
                    } else {
                        this.camera.transition(CameraKey.CART, 1200);
                    }
                },
                highlight: p.getAll('cartBasketLid'),
            });
        }

        // The menu board — about, skills, experience. Same gesture as the cart:
        // the first click walks you over to it, and once you are standing there a
        // click turns to the next board. A 水牌 is several boards hung in a row, so
        // there is nothing to explain and no button to find.
        const menu = p.get('menuBoard');
        const menuFace = p.get('menuFace');
        if (menu && menuFace) {
            i.register({
                objects: [menu, menuFace],
                label: () => this.content.menuLabel(),
                onClick: () => {
                    if (this.camera.currentKeyframe === CameraKey.MENU) {
                        this.content.nextMenu();
                    } else {
                        this.camera.transition(CameraKey.MENU, 1200);
                    }
                },
                highlight: [menuFace],
            });
        }

        // The teapot — contact. Lifting the lid is how a parlor asks for a refill.
        const teapot = p.model.getObjectByName('teapot');
        if (teapot) {
            i.register({
                objects: [teapot],
                label: 'Contact · 茶壺',
                onClick: () => {
                    this.camera.transition(CameraKey.TABLE, 1200);
                    this.content.liftTeapotLid();
                },
            });
        }

        // The soup pot — publications. Empty today, and it says so; the lid
        // lifts to let you check, because a pot that ignores the hand is a prop.
        const soup = p.get('soupPotLid');
        if (soup) {
            i.register({
                objects: [soup],
                label: 'Publications · 靚湯',
                onClick: () => {
                    this.camera.transition(CameraKey.COUNTER, 1200);
                    this.content.peekSoup();
                },
            });
        }

        // The steamer stack — the joke, made clickable. `.sum(dim=-1)` reduces
        // the stack along its last dimension; clicking it performs the reduction.
        const stack = p.model.getObjectByName('steamerStack');
        const steamers = p.getAll('steamer');
        if (stack && steamers.length) {
            i.register({
                objects: steamers,
                label: '蒸籠 · .sum(dim=-1)',
                onClick: () => this.sumSteamers(stack),
            });
        }

        // The dim sum on the counter. They do nothing for the CV — they are here
        // because a visitor WILL poke the food, and the food should answer.
        const DIM_SUM: [string, string][] = [
            ['蝦餃 · Har Gow', 'display0'],
            ['燒賣 · Siu Mai', 'display1'],
            ['叉燒包 · Char Siu Bao', 'display2'],
        ];
        for (const [label, prefix] of DIM_SUM) {
            const parts = p.getAll(prefix);
            if (!parts.length) continue;
            const pieces = p.getAll(`${prefix}Piece`);
            i.register({
                objects: parts,
                label,
                onClick: () => this.hopDimSum(pieces),
                highlight: pieces,
            });
        }

        // The newspaper rack — the way out to the 2D site. Through the veil,
        // same tab: a portfolio is one place with two rooms, not two sites.
        const papers = p.getAll('rackPaper');
        if (papers.length) {
            i.register({
                objects: papers,
                label: 'Read more · 報紙架',
                onClick: () =>
                    UIEventBus.dispatch('leaveTo', {
                        href: 'https://jackiectl.github.io',
                    }),
            });
        }

        // The mahjong table — credits. It has its own angle: you lean over it and
        // read it from above, the way you read a hand of tiles.
        const mahjong = p.get('mahjongTop');
        if (mahjong) {
            i.register({
                objects: [mahjong],
                label: 'Credits · 麻雀檯',
                onClick: () => this.camera.transition(CameraKey.MAHJONG, 1200),
            });
        }
    }

    /** Escape always walks you back out into the hall. */
    setEscape() {
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.camera.toHall();

            // In a reading zone the arrows page — the cataloger's-desk gesture.
            // Out in the hall they still belong to the bao's feet, so there is
            // no zone where an arrow key does nothing.
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                if (this.camera.currentKeyframe === CameraKey.CART) {
                    e.preventDefault();
                    this.content.nextCart();
                } else if (this.camera.currentKeyframe === CameraKey.MENU) {
                    e.preventDefault();
                    this.content.nextMenu();
                }
            }
        });
        // The on-screen way out — same walk, for people who never touch Esc.
        UIEventBus.on('backToHall', () => this.camera.toHall());

        this.setNav();
    }

    /**
     * The § bar. Click a section and the bao RUNS there — A* through the
     * furniture — and the camera flies to the reading shot when it arrives.
     * The reference site teleports its lens between walls; we have a customer
     * on the floor, and a customer walks.
     */
    setNav() {
        // Where the bao stands for each section: clear floor, out of the shot.
        const STANDS: { [zone: string]: [number, number] } = {
            cart: [-1050, -1050],
            menu: [-2150, 500],
            counter: [900, 1250],
            table: [1650, -500],
            mahjong: [2150, 550],
        };

        UIEventBus.on('navSection', ({ zone }: { zone: string }) => {
            if (zone === 'hall') {
                this.character.cancelWalk();
                this.camera.toHall();
                return;
            }
            const stand = STANDS[zone];
            if (!stand) return;

            // Watch the walk from the follow camera, wherever we parked.
            if (this.camera.currentKeyframe !== CameraKey.HALL) {
                this.camera.transition(CameraKey.HALL, 800);
            }
            this.character.walkTo(stand[0], stand[1], () =>
                this.camera.transition(zone as CameraKey, 1100)
            );
        });
    }

    /**
     * Perform the reduction. The stack squashes along its last dimension until
     * seven baskets are one, holds just long enough to read, and springs back.
     */
    summing = false;
    sumSteamers(stack: THREE.Object3D) {
        if (this.summing) return;
        this.summing = true;

        this.audioManager?.playAudio('mouseDown', {
            volume: 0.5,
            randDetuneScale: 0.1,
        });
        UIEventBus.dispatch('toast', {
            text: 'steamers.sum(dim=-1) → Tianlang Chen',
        });

        new TWEEN.Tween(stack.scale)
            .to({ y: 0.18 }, 600)
            .easing(TWEEN.Easing.Quartic.In)
            .chain(
                new TWEEN.Tween(stack.scale)
                    .to({ y: 1 }, 1100)
                    .delay(700)
                    .easing(TWEEN.Easing.Elastic.Out)
                    .onComplete(() => (this.summing = false))
            )
            .start();
    }

    /** The food answers: the poked basket's pieces do a little hop. */
    hopDimSum(pieces: THREE.Object3D[]) {
        this.audioManager?.playAudio('mouseDown', {
            volume: 0.4,
            randDetuneScale: 0.15,
        });
        pieces.forEach((piece, idx) => {
            const home = piece.position.y;
            new TWEEN.Tween(piece.position)
                .to({ y: home + 28 }, 190)
                .delay(idx * 45)
                .easing(TWEEN.Easing.Quadratic.Out)
                .chain(
                    new TWEEN.Tween(piece.position)
                        .to({ y: home }, 320)
                        .easing(TWEEN.Easing.Bounce.Out)
                )
                .start();
        });
    }

    update() {
        if (this.parlor) this.parlor.update();
        if (this.content) this.content.update();
        if (this.steam) this.steam.update();
        if (this.character) this.character.update();
        if (this.audioManager) this.audioManager.update();
    }
}
