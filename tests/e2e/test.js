// Playwright's `test`, without the internet: pictures and fonts from other sites come from tests/e2e/fixtures.
// A test that tries to reach anything else, such as the live Worker, fails.
import { test as base, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const CORS = { 'Access-Control-Allow-Origin': '*' };

export const test = base.extend({
    context: async ({ context }, use) => {
        const blocked = [];
        await context.route(url => url.hostname !== 'localhost', (route) => {
            const url = new URL(route.request().url());
            const emoji = url.pathname.match(/twemoji@[\d.]+\/assets\/72x72\/(.+)$/)?.[1];
            if (emoji && existsSync(fixture(`twemoji/${emoji}`))) return route.fulfill({ path: fixture(`twemoji/${emoji}`), headers: CORS });
            if (url.hostname === 'fonts.googleapis.com') {
                return route.fulfill({ contentType: 'text/css', headers: CORS, body: '@font-face{font-family:Inter;font-weight:400;src:url(https://fonts.gstatic.com/inter.woff2) format("woff2")}' });
            }
            if (url.hostname === 'fonts.gstatic.com') return route.fulfill({ path: fixture('inter-latin-400.woff2'), headers: CORS });
            if (url.pathname === '/npm/eruda') return route.fulfill({ contentType: 'text/javascript', body: 'window.eruda = { init() {} };' });
            blocked.push(url.href);
            return route.abort();
        });
        await use(context);
        expect(blocked, 'requests to the internet').toEqual([]);
    },
});

export { expect };
