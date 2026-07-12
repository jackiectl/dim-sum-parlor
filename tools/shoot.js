/**
 * Screenshot the parlor from a headless browser.
 *
 *   node tools/shoot.js [--url http://host:port] [--zones hall,cart,menu]
 *
 * Why this exists: the cluster login node has no GPU and no X server, so the 3D
 * scene cannot be seen the ordinary way. It does not need one. Chromium ships
 * SwiftShader, a CPU rasteriser, and renders WebGL fine without any display —
 * slowly, but a screenshot does not care. (A GPU compute node would NOT help:
 * it has no X server either, and CUDA is not an OpenGL context.)
 *
 * Puppeteer and its Chromium live in scratch, not in this repo's package.json —
 * shipping them as a devDependency would make Vercel download 170 MB of browser
 * on every deploy to build a static site.
 *
 * Setup (once):
 *   PW=/scratch/nmasoud_owned_root/nmasoud_owned1/ctlang/pw-cache
 *   mkdir -p $PW/shot-env && cd $PW/shot-env && npm init -y
 *   PUPPETEER_CACHE_DIR=$PW/puppeteer-cache npm install puppeteer
 */

const path = require('path');
const fs = require('fs');

const PW_CACHE = '/scratch/nmasoud_owned_root/nmasoud_owned1/ctlang/pw-cache';
process.env.PUPPETEER_CACHE_DIR =
    process.env.PUPPETEER_CACHE_DIR || path.join(PW_CACHE, 'puppeteer-cache');

const puppeteer = require(path.join(PW_CACHE, 'shot-env/node_modules/puppeteer'));

const OUT = path.join(__dirname, 'blender', 'preview');

function arg(name, fallback) {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const URL = arg('url', 'http://141.211.192.50:8099');
const ZONES = arg('zones', 'hall,cart,menu,counter,table').split(',');
const STRESS = parseInt(arg('stress', '0'), 10);
/** --size 390x844 to see what a phone sees. Portrait is where the FOV maths bites. */
const [SW, SH] = arg('size', '1280x720').split('x').map(Number);
const SIZE = { width: SW, height: SH };
const TAG = arg('tag', '');

(async () => {
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-dev-shm-usage',
            // Force the CPU rasteriser. Recent Chromium refuses to use SwiftShader
            // for WebGL without the explicit opt-in, and silently hands back a
            // null context instead — which looks exactly like "no WebGL here".
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
        ],
    });

    const page = await browser.newPage();
    await page.setViewport(SIZE);

    const problems = [];
    page.on('console', (m) => {
        if (m.type() === 'error') problems.push(`console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) =>
        problems.push(`404/failed: ${r.url()} (${r.failure()?.errorText})`)
    );

    // ?autostart makes the loading screen walk itself in — nobody is here to click.
    await page.goto(`${URL}/?autostart`, { waitUntil: 'networkidle2', timeout: 90000 });

    // Wait for the app to expose itself, then for the parlor to actually exist.
    await page.waitForFunction(
        () => window.Application && window.Application.world && window.Application.world.parlor,
        { timeout: 90000 }
    );
    console.log('[shoot] parlor loaded');

    const report = await page.evaluate(() => {
        const w = window.Application.world;
        return {
            meshes: Object.keys(w.parlor.meshes).length,
            hotspots: w.interactables.items.map((i) =>
                typeof i.label === 'function' ? i.label() : i.label
            ),
            cartPages: w.content.pages.length,
            cartCards: w.content.pages.flat().map((c) => c.title),
            menuBoards: w.content.menuPages.length,
            renderer: window.Application.renderer.instance.getContext()
                .getParameter(0x1f01), // GL_RENDERER
        };
    });
    console.log('[shoot] meshes      :', report.meshes);
    console.log('[shoot] hotspots    :', report.hotspots.join(' | '));
    console.log('[shoot] cart pages  :', report.cartPages);
    console.log('[shoot] cart cards  :', report.cartCards.join(' | '));
    console.log('[shoot] menu boards :', report.menuBoards);
    console.log('[shoot] gl renderer :', report.renderer);

    // What a frame actually costs.
    //
    // renderer.info resets on EVERY render() call, and the last thing the composer
    // does is a fullscreen quad — so reading it straight gives "1 draw call" and a
    // very wrong sense of relief. Turn autoReset off, reset once, let exactly one
    // frame go by, and read the accumulated total across both composer passes.
    const cost = await page.evaluate(
        () =>
            new Promise((resolve) => {
                const r = window.Application.renderer.instance;
                r.info.autoReset = false;
                r.info.reset();
                requestAnimationFrame(() =>
                    requestAnimationFrame(() => {
                        const { calls, triangles } = r.info.render;
                        r.info.autoReset = true;
                        resolve({ calls, triangles });
                    })
                );
            })
    );
    console.log(
        '[shoot] frame cost  :',
        `${cost.calls} draw calls, ${cost.triangles} tris (bloom draws the scene twice)`
    );

    fs.mkdirSync(OUT, { recursive: true });

    // --stress N pads the profile with N invented skill groups and N invented jobs.
    //
    // Iron law B says the UI must never assume how much content there is, and the
    // real profile.json currently fits on one board — so the overflow path, which
    // is the entire point of the rewrite, would otherwise never run. This forces
    // it. If the board does not grow a second page under stress, the flow is
    // broken and the only reason nobody noticed is that Jackie has not published
    // enough yet.
    if (STRESS) {
        const boards = await page.evaluate((n) => {
            const c = window.Application.world.content;
            const real = c.menuBlocks.bind(c);
            c.menuBlocks = () => {
                const { left, right } = real();
                for (let i = 0; i < n; i++) {
                    left.push({
                        head: `Invented Skill Group ${i + 1}`,
                        body: 'Alpha · Beta · Gamma · Delta · Epsilon · Zeta · Eta',
                    });
                    right.push({
                        title: `Invented Role ${i + 1} — An Organisation With A Long Name`,
                        note: `20${10 + i} — 20${11 + i}`,
                    });
                }
                return { left, right };
            };
            c.menuPage = 0;
            c.paintMenu();
            return c.menuPages.length;
        }, STRESS);
        console.log(`[shoot] stress +${STRESS} entries -> ${boards} menu boards`);
    }

    for (const zone of ZONES) {
        await page.evaluate((z) => {
            const cam = window.Application.camera;
            cam.currentKeyframe = undefined;
            cam.transition(z, 1);
        }, zone);
        // SwiftShader is slow; give the tween and a few frames room to land.
        await new Promise((r) => setTimeout(r, 2500));

        const file = path.join(OUT, `gl-${zone}${TAG}.png`);
        await page.screenshot({ path: file });
        const fov = await page.evaluate(
            () => +window.Application.camera.instance.fov.toFixed(1)
        );
        console.log(`[shoot] ${zone} -> ${file}  (fov ${fov}°)`);

        // The board pages, and the only way to see that the flow is right is to
        // turn it. Shoot every board, not just the first.
        if (zone === 'menu') {
            const boards = await page.evaluate(
                () => window.Application.world.content.menuPages.length
            );
            for (let n = 2; n <= boards; n++) {
                await page.evaluate(() =>
                    window.Application.world.content.nextMenu()
                );
                await new Promise((r) => setTimeout(r, 1200));
                const f = path.join(OUT, `gl-menu-${n}.png`);
                await page.screenshot({ path: f });
                console.log(`[shoot] menu board ${n} -> ${f}`);
            }
        }
    }

    await browser.close();

    if (problems.length) {
        console.log('\n[shoot] PROBLEMS:');
        for (const p of [...new Set(problems)]) console.log('  ' + p);
        process.exitCode = 1;
    } else {
        console.log('\n[shoot] no console errors, no failed requests');
    }
})();
