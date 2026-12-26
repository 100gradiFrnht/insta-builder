import { defineConfig } from '@playwright/test';

// Not Vite's usual port, so tests never use a dev server you have open. Each browser gets its own server and with it its
// own fake Worker, so they can run at the same time.
const servers = { chrome: 5199, safari: 5198 };
const address = (port) => `http://localhost:${port}/insta-builder/`;
const settings = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'Europe/Helsinki' };

export default defineConfig({
    testDir: 'tests/e2e',
    fullyParallel: true,
    workers: 4,
    reporter: 'list',
    // Text is drawn slightly differently on each operating system, so every system has its own pictures
    snapshotPathTemplate: '{testDir}/references/{platform}/{arg}{ext}',
    projects: [
        { name: 'chrome', use: { ...settings, browserName: 'chromium', baseURL: address(servers.chrome) } },
        // Safari draws text differently, so it only checks that everything works, not the pictures
        { name: 'safari', testMatch: 'app.spec.js', use: { ...settings, browserName: 'webkit', baseURL: address(servers.safari) } },
    ],
    webServer: Object.values(servers).map(port => ({
        command: `npx vite --port ${port} --strictPort`,
        url: address(port),
        env: { FAKE_WORKER_IMAGES: 'offline', VITE_WORKER_URL: '' },
        reuseExistingServer: false,
    })),
});
