import { defineConfig } from '@playwright/test';

const PORT = 5199; // not Vite's usual port, so tests never reuse a dev server you have open

export default defineConfig({
    testDir: 'tests/e2e',
    fullyParallel: true,
    workers: 4,
    reporter: 'list',
    // Text is drawn slightly differently on each operating system, so every system has its own pictures
    snapshotPathTemplate: '{testDir}/references/{platform}/{arg}{ext}',
    use: {
        baseURL: `http://localhost:${PORT}/insta-builder/`,
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        locale: 'en-GB',
        timezoneId: 'Europe/Helsinki',
    },
    webServer: {
        command: `npx vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}/insta-builder/`,
        env: { FAKE_WORKER_IMAGES: 'offline', VITE_WORKER_URL: '' },
        reuseExistingServer: false,
    },
});
