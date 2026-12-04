import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { STRIP_IMAGE, STRIP_SOURCE, STRIP_WIDTH } from '../scripts/feature-strip.mjs';
import { SOURCE_DIR } from '../scripts/label-screenshots.mjs';

const README = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
const PAGE = fs.readFileSync(STRIP_SOURCE, 'utf8');

/** The README's first line, the strip's tag: its width and alt text, or null when it is something else. */
const TAG = README.split('\n')[0].match(/^<img src="docs\/images\/features\.png" width="(\d+)" alt="([^"]*)">$/);

/** Each panel's title and the line under it, as the strip shows them, in its order. */
function panels(html: string): { title: string, line: string }[] {
    return [...html.matchAll(/<h2>(.*?)<\/h2>\s*<p>(.*?)<\/p>/g)]
        .map(match => ({ title: match[1], line: match[2].replace(/&nbsp;/g, ' ') }));
}

describe('the feature strip at the top of the README', () => {
    it('shows screenshots that are in docs/images/source', () => {
        const pictures = [...PAGE.matchAll(/<img src="([\w-]+\.png)"/g)].map(match => match[1]);
        expect(pictures.length).toBeGreaterThan(0);
        for (const picture of pictures) {
            expect(fs.existsSync(path.join(SOURCE_DIR, picture)), `${picture} is missing`).toBe(true);
        }
    });

    it('is the first thing in the README', () => {
        expect(TAG, 'the README starts with something else').not.toBeNull();
    });

    // The PNG has twice the pixels, for sharp text; shown at that size in a wide column, the text would be twice as big.
    it('is shown no wider than it is laid out', () => {
        expect(Number(TAG?.[1])).toBe(STRIP_WIDTH);
    });

    it('has alt text that gives every title and line, in the order the panels show', () => {
        expect(panels(PAGE).length).toBeGreaterThan(0);
        expect(TAG?.[2]).toBe(panels(PAGE).map(panel => `${panel.title}: ${panel.line}`).join(' '));
    });

    it('has been made from its source', () => {
        expect(fs.existsSync(STRIP_IMAGE), 'run npm run docs:features: features.png is missing').toBe(true);
    });

    // The strip is dark; a filled corner would show as a dark square on a light page.
    it('is see-through outside its rounded corners, so it sits on light and dark pages alike', async () => {
        // The top-left pixel's alpha, whatever way the PNG stores its colors.
        const pixels = await sharp(fs.readFileSync(STRIP_IMAGE)).ensureAlpha().raw().toBuffer();
        expect(pixels[3]).toBe(0);
    });
});
