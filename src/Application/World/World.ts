import * as THREE from 'three';
import Application from '../Application';
import Resources from '../Utils/Resources';
import Camera, { CameraKey } from '../Camera/Camera';
import AudioManager from '../Audio/AudioManager';
import Parlor from './Parlor';
import Interactables from './Interactables';
import Content from './Content';
import Steam from './Steam';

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

        // The cart — projects. The whole cart answers, but only the basket lids
        // light up, because the lids are what carry the project names.
        // First click brings the cart to you. Once you are already at it, a click
        // sends it away and rolls the next one up — which is how a parlor works,
        // and means paging needs no separate button to discover.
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

        // The soup pot — publications. Empty today, and it says so.
        const soup = p.get('soupPotLid');
        if (soup) {
            i.register({
                objects: [soup],
                label: 'Publications · 靚湯',
                onClick: () => this.camera.transition(CameraKey.COUNTER, 1200),
            });
        }

        // The newspaper rack — the way out to the 2D site.
        const papers = p.getAll('rackPaper');
        if (papers.length) {
            i.register({
                objects: papers,
                label: 'Read more · 報紙架',
                onClick: () => window.open('https://jackiectl.github.io', '_blank'),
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
        });
    }

    update() {
        if (this.parlor) this.parlor.update();
        if (this.content) this.content.update();
        if (this.steam) this.steam.update();
        if (this.audioManager) this.audioManager.update();
    }
}
