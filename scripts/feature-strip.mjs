/**
 * Makes the picture at the top of the README, the four panels that name the extension's features, from
 * its HTML source.
 *
 *   node scripts/feature-strip.mjs
 *
 * `docs/images/source/features.html` holds the panels: their titles, the line under each, the
 * screenshots they show and the order. This lays it out at STRIP_WIDTH and screenshots it at twice that
 * into `docs/images/features.png`, so the text stays sharp on high-density screens. Change the HTML or a
 * screenshot, and run this again; nothing is drawn by hand.
 *
 * It draws with the headless browser that the browser tests use (test/browser/support.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { IMAGES_DIR, SOURCE_DIR, compressPng } from './label-screenshots.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The page with the panels, and the picture made from it. */
export const STRIP_SOURCE = path.join(SOURCE_DIR, 'features.html');
export const STRIP_IMAGE = path.join(IMAGES_DIR, 'features.png');

/** The width the strip is laid out at, in CSS pixels, and how many image pixels each one becomes. */
export const STRIP_WIDTH = 900;
export const STRIP_SCALE = 2;

/** Thrown when the page can't be made into the picture; the message says why. */
export class FeatureStripError extends Error {
    constructor(message) {
        super(message);
        this.name = 'FeatureStripError';
    }
}

/** Screenshots the strip into its PNG. */
async function run() {
    if (!fs.existsSync(STRIP_SOURCE)) { throw new FeatureStripError(`${STRIP_SOURCE} is missing`); }
    const { launchBrowser } = await import(pathToFileURL(path.join(HERE, '..', 'test', 'browser', 'support.mjs')).href);
    const browser = await launchBrowser();
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: STRIP_WIDTH, height: 800, deviceScaleFactor: STRIP_SCALE });
        await page.goto(pathToFileURL(STRIP_SOURCE).href, { waitUntil: 'load' });
        const ready = await page.waitForFunction(() => document.documentElement.dataset.ready, { timeout: 15000 })
            .then(handle => handle.jsonValue());
        if (ready !== 'true') { throw new FeatureStripError(`features.html: ${ready}`); }
        // A title cut off at the panel's edge, or a line running into the screenshot, is a panel too narrow for its text.
        const overflowing = await page.$$eval('.panel h2, .panel p', elements => elements
            .filter(element => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)
            .map(element => element.textContent));
        if (overflowing.length > 0) { throw new FeatureStripError(`text too long for its panel: ${overflowing.join(' | ')}`); }
        const strip = await page.$('#strip');
        // Without the page's background, the corners outside the rounding stay see-through.
        // The palette keeps the see-through pixels: it holds an alpha with each color.
        fs.writeFileSync(STRIP_IMAGE, await compressPng(await strip.screenshot({ omitBackground: true })));
        const box = await strip.boundingBox();
        process.stdout.write(`features.png  ${Math.round(box.width * STRIP_SCALE)}x${Math.round(box.height * STRIP_SCALE)}\n`);
    } finally {
        await browser.close();
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    run().catch(error => {
        if (!(error instanceof FeatureStripError)) { throw error; }
        process.stderr.write(`feature-strip: ${error.message}\n`);
        process.exitCode = 1;
    });
}
