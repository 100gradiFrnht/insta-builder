// Goes through the app the way a person would: exporting, and publishing to the fake Worker.
import { readFileSync } from 'node:fs';
import { test, expect } from './test.js';
import { openEditor, drawCase } from './editor.js';
import { cases } from './cases.js';

test.describe.configure({ mode: 'serial' }); // the publishing tests share one fake Worker

test('the exported file is the same as the drawn slide', async ({ page }) => {
    await openEditor(page);
    const drawn = await drawCase(page, cases['banner-sweden']);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export as PNG' }).click()]);
    expect(readFileSync(await download.path()).equals(drawn)).toBe(true);
});

const settings = (request, body, query = '') => request.post(`/__fake-worker/__settings${query}`, { data: body });

const publish = async (page) => {
    page.on('dialog', d => d.accept());
    await openEditor(page);
    await page.getByRole('button', { name: /Preview posts and publish/ }).click();
    await page.locator('input[type=password]').fill('test');
    await page.getByRole('button', { name: 'Post now on all 3' }).click();
};

test('publishing works and reports each platform', async ({ page, request }) => {
    await settings(request, {}, '?reset');
    await publish(page);
    await expect(page.getByText('Posted · view')).toHaveCount(3, { timeout: 15_000 });
    const { posts } = await (await request.get('/__fake-worker/__settings')).json();
    expect(posts.map(p => p.channelId).sort()).toEqual(['bluesky', 'instagram', 'twitter']);
});

test('a rejected post and a disconnected channel are shown, and only those are retried', async ({ page, request }) => {
    await settings(request, { twitter: 'rejected', instagram: 'disconnected' }, '?reset');
    await publish(page);
    await expect(page.getByText(/Failed: .*rejected/)).toBeVisible();
    await expect(page.getByText(/Failed: No connected instagram channel/)).toBeVisible();
    await settings(request, { twitter: 'ok', instagram: 'ok' });
    await page.getByRole('button', { name: 'Retry X, Instagram' }).click();
    await expect(page.getByText(/Failed/)).toHaveCount(0);
    const { posts } = await (await request.get('/__fake-worker/__settings')).json();
    expect(posts).toHaveLength(3);
});
