/**
 * Drive the new interactions in a headless browser and screenshot each state.
 *
 *   node tools/probe-interactions.js [--url http://localhost:8098]
 *
 * What it exercises, in order:
 *   1. drag-orbit in the hall  (the always-on OrbitControls)
 *   2. click a basket at the cart → the project detail sheet (the 内页)
 *   3. Escape closes the sheet, second Escape walks back to the hall
 *   4. click the steamer stack → the .sum(dim=-1) collapse
 *
 * Same SwiftShader arrangement as tools/shoot.js — see there for why.
 */

const path = require('path');

const PW_CACHE = '/scratch/nmasoud_owned_root/nmasoud_owned1/ctlang/pw-cache';
process.env.PUPPETEER_CACHE_DIR =
    process.env.PUPPETEER_CACHE_DIR || path.join(PW_CACHE, 'puppeteer-cache');

const puppeteer = require(path.join(PW_CACHE, 'shot-env/node_modules/puppeteer'));

const OUT = path.join(__dirname, 'blender', 'preview');
const SIZE = { width: 1280, height: 720 };

function arg(name, fallback) {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const URL = arg('url', 'http://localhost:8098');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle'],
    });
    const page = await browser.newPage();
    await page.setViewport(SIZE);

    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console: ${m.text()}`);
    });

    await page.goto(`${URL}/?autostart&debug`, {
        waitUntil: 'networkidle2',
        timeout: 90000,
    });
    await page.waitForFunction(
        () => window.Application?.world?.content?.pages?.length > 0,
        { timeout: 60000 }
    );
    await sleep(5000); // walk-in transition

    const shot = async (name) => {
        await page.screenshot({ path: path.join(OUT, `probe-${name}.png`) });
        console.log(`[probe] ${name}`);
    };

    // -- 1. drag-orbit in the hall ------------------------------------------
    const cx = SIZE.width / 2;
    const cy = SIZE.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) {
        await page.mouse.move(cx - i * 14, cy - i * 3);
        await sleep(16);
    }
    await page.mouse.up();
    await sleep(1200); // damping settles
    await shot('hall-dragged');

    const dragged = await page.evaluate(() => {
        const c = window.Application.camera;
        return {
            zone: c.currentKeyframe,
            enabled: c.orbitControls?.enabled,
            pos: c.instance.position.toArray().map((v) => Math.round(v)),
        };
    });
    console.log('[probe] after drag:', JSON.stringify(dragged));

    // -- 2. basket click → detail sheet --------------------------------------
    await page.evaluate(() => {
        window.Application.camera.transition('cart', 800);
    });
    await sleep(1600);

    // Project basket 0 into screen space and click it — the real click path,
    // through the raycaster, not a shortcut call to openCard().
    const pt = await page.evaluate(() => {
        const app = window.Application;
        const cam = app.camera.instance;
        const basket = app.world.content.orderedBaskets[0];
        const v = basket.getWorldPosition(new (basket.position.constructor)());
        v.project(cam);
        return {
            x: Math.round(((v.x + 1) / 2) * window.innerWidth),
            y: Math.round(((1 - v.y) / 2) * window.innerHeight),
        };
    });
    console.log('[probe] basket 0 at', JSON.stringify(pt));
    await page.mouse.click(pt.x, pt.y);
    await sleep(900);
    await shot('detail-sheet');

    const sheetOpen = await page.evaluate(
        () => !!document.querySelector('.detail-sheet')
    );
    console.log('[probe] detail sheet open:', sheetOpen);

    // -- 3. Escape: close sheet, then walk home -------------------------------
    // Poll, don't sleep: SwiftShader runs ~1 fps and framer-motion clamps its
    // per-frame delta, so the 0.25 s exit animation takes 5-8 s of wall clock
    // headless (measured 6.6 s on 2026-07-12). On a real GPU it exits on time.
    await page.keyboard.press('Escape');
    const sheetClosed = await page
        .waitForFunction(() => !document.querySelector('.detail-sheet'), {
            timeout: 30000,
            polling: 500,
        })
        .then(() => true)
        .catch(() => false);
    const stillAtCart = await page.evaluate(
        () => window.Application.camera.currentKeyframe
    );
    console.log(
        '[probe] after 1st Esc: sheet closed =',
        sheetClosed,
        ', zone =',
        stillAtCart
    );
    await page.keyboard.press('Escape');
    await sleep(4000);
    const home = await page.evaluate(
        () => window.Application.camera.currentKeyframe
    );
    console.log('[probe] after 2nd Esc: zone =', home);
    await shot('back-home');

    // -- 4. the reduction ------------------------------------------------------
    const st = await page.evaluate(() => {
        const app = window.Application;
        const cam = app.camera.instance;
        const s = app.world.parlor.get('steamer3');
        const v = s.getWorldPosition(new (s.position.constructor)());
        v.project(cam);
        return {
            x: Math.round(((v.x + 1) / 2) * window.innerWidth),
            y: Math.round(((1 - v.y) / 2) * window.innerHeight),
        };
    });
    await page.mouse.click(st.x, st.y);
    await sleep(750); // mid-collapse
    await shot('sum-collapse');
    await sleep(2500);

    if (problems.length) {
        console.log('\n[probe] PROBLEMS:');
        for (const p of problems) console.log('  ' + p);
    } else {
        console.log('\n[probe] no console errors');
    }

    await browser.close();
})();
