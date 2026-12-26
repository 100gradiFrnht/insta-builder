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

const visibleSlide = async (page) => Buffer.from((await page.locator('.canvas-container canvas').evaluate(c => c.toDataURL())).split(',')[1], 'base64');

test('the slide on screen is the same as the drawn slide, also after quick changes', async ({ page }) => {
    await openEditor(page);
    const drawn = await drawCase(page, cases['boxes-three']);
    expect((await visibleSlide(page)).equals(drawn)).toBe(true);
    for (const text of ['🇸🇪', '🇸🇪 One', '🇸🇪 One\nmore', '🇺🇦 Last']) await page.locator('textarea').first().fill(text);
    await page.waitForTimeout(300);
    const again = await page.evaluate(async () => (await window.__editorTest.drawOpenSlide()).toDataURL());
    expect((await visibleSlide(page)).equals(Buffer.from(again.split(',')[1], 'base64'))).toBe(true);
});

test('"Export all" draws every slide like its reference and leaves the open slide alone', async ({ page }) => {
    await openEditor(page);
    const drawn = [await drawCase(page, cases['boxes-three'])];
    await page.getByTitle('Add a slide after this one').click();
    drawn.push(await drawCase(page, cases['emoji-flags']));
    // Record every change to the visible picture and to the slide buttons while exporting
    await page.evaluate(() => {
        window.changes = 0;
        const canvas = document.querySelector('.canvas-container canvas');
        const original = canvas.getContext('2d').drawImage;
        canvas.getContext('2d').drawImage = function (...args) { window.changes++; return original.apply(this, args); };
        new MutationObserver(() => { window.changes++; }).observe(document.getElementById('root'), { subtree: true, childList: true, attributes: true, characterData: true });
    });
    const files = [];
    page.on('download', d => files.push(d));
    await page.getByRole('button', { name: 'Export all' }).click();
    await expect.poll(() => files.length).toBe(2);
    for (const [i, file] of files.entries()) expect(readFileSync(await file.path()).equals(drawn[i])).toBe(true);
    expect(await page.evaluate(() => window.changes)).toBe(0);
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
