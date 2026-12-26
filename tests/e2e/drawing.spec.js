// Compares every slide in cases.js with its saved picture, pixel by pixel.
import { test, expect } from './test.js';
import { openEditor, drawCase } from './editor.js';
import { cases, platforms, platformCases } from './cases.js';

const EXACT = { threshold: 0, maxDiffPixels: 0 };

for (const [name, testCase] of Object.entries(cases)) {
    test(name, async ({ page }) => {
        await openEditor(page);
        expect(await drawCase(page, testCase)).toMatchSnapshot(`${name}.png`, EXACT);
    });
}

for (const [platform, userAgent] of Object.entries(platforms)) {
    test.describe(platform, () => {
        test.use({ userAgent });
        for (const name of platformCases) {
            test(name, async ({ page }) => {
                await openEditor(page);
                expect(await drawCase(page, cases[name])).toMatchSnapshot(`${name}-${platform}.png`, EXACT);
            });
        }
    });
}
