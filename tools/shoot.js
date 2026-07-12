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
const SIZE = { width: 1280, height: 720 };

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
            renderer: window.Application.renderer.instance.getContext()
                .getParameter(0x1f01), // GL_RENDERER
        };
    });
    console.log('[shoot] meshes      :', report.meshes);
    console.log('[shoot] hotspots    :', report.hotspots.join(' | '));
    console.log('[shoot] cart pages  :', report.cartPages);
    console.log('[shoot] cart cards  :', report.cartCards.join(' | '));
    console.log('[shoot] gl renderer :', report.renderer);

    fs.mkdirSync(OUT, { recursive: true });

    for (const zone of ZONES) {
        await page.evaluate((z) => {
            const cam = window.Application.camera;
            cam.currentKeyframe = undefined;
            cam.transition(z, 1);
        }, zone);
        // SwiftShader is slow; give the tween and a few frames room to land.
        await new Promise((r) => setTimeout(r, 2500));

        const file = path.join(OUT, `gl-${zone}.png`);
        await page.screenshot({ path: file });
        console.log(`[shoot] ${zone} -> ${file}`);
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
