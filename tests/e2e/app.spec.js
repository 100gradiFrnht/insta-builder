// Goes through the app the way a person would. Everything that reaches the Worker goes to the fake one.
import { readFileSync } from 'node:fs';
import { test, expect, fixture } from './test.js';
import { openEditor, drawCase } from './editor.js';
import { cases } from './cases.js';

const SETTINGS = '/__fake-worker/__settings';
const firstBox = (page) => page.getByRole('textbox', { name: 'Textbox 1 text' });
const openPost = (page) => page.evaluate(() => window.__editorTest.post);
const download = async (page, click) => {
    const [file] = await Promise.all([page.waitForEvent('download'), click()]);
    return { name: file.suggestedFilename(), path: await file.path() };
};
const chooseFile = async (page, click, files) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click()]);
    await chooser.setFiles(files);
};
const projectMenu = async (page, item) => {
    await page.getByRole('banner').getByRole('button').first().click();
    await page.getByRole('menuitem', { name: item }).click();
};
const tab = (page, name) => page.getByRole('radio', { name, exact: true }).click();
const addPhoto = (page, file = 'photo-wide.png') => chooseFile(page, () => page.getByRole('button', { name: /^(Upload|Replace)$/ }).first().click(), fixture(file));
const saved = (page) => expect(page.getByText('Draft saved')).toBeVisible();
const drawOpen = async (page, index = 0) => Buffer.from(await page.evaluate(async (i) => {
    const { post, drawSlide } = window.__editorTest;
    return (await drawSlide(post, post.slides[i])).toDataURL().split(',')[1];
}, index), 'base64');

// Exactly the same picture. Safari sometimes draws a few pixels invisibly differently, so it gets a little room.
const expectSamePicture = async (page, a, b) => {
    if (page.context().browser().browserType().name() !== 'webkit') return expect(a.equals(b)).toBe(true);
    const different = await page.evaluate(async (pictures) => {
        const [p, q] = await Promise.all(pictures.map(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const ctx = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
            ctx.drawImage(image, 0, 0);
            return ctx.getImageData(0, 0, image.width, image.height).data;
        }));
        return p.length === q.length ? p.reduce((n, v, i) => n + (Math.abs(v - q[i]) > 8), 0) : -1;
    }, [a, b].map(x => x.toString('base64')));
    expect(different).toBe(0);
};

test.describe('exporting', () => {
    test('every file is the same as its reference, and the open slide does not change', async ({ page }) => {
        await openEditor(page);
        const drawn = [await drawCase(page, cases['boxes-three'])];
        await page.getByRole('button', { name: 'Add slide' }).click();
        await firstBox(page).fill('Second slide 🇸🇪');
        drawn.push(await drawOpen(page, 1));
        await page.getByRole('button', { name: 'Export' }).click();
        const one = await download(page, () => page.getByRole('menuitem', { name: 'This slide as PNG' }).click());
        expect(one.name).toBe('untitled-post-2.png');
        await expectSamePicture(page, readFileSync(one.path), drawn[1]);

        const files = [];
        page.on('download', f => files.push(f));
        await page.getByRole('button', { name: 'Export' }).click();
        await page.getByRole('menuitem', { name: 'All 2 slides as PNG' }).click();
        await expect.poll(() => files.length).toBe(2);
        for (const [i, file] of files.entries()) await expectSamePicture(page, readFileSync(await file.path()), drawn[i]);
        await expect(firstBox(page)).toHaveValue('Second slide 🇸🇪');
    });
    test('copying puts the slide on the clipboard', async ({ page, context, browserName }) => {
        test.skip(browserName === 'webkit', 'the clipboard cannot be read in tests');
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await openEditor(page);
        await page.getByRole('button', { name: 'Copy this slide' }).click();
        await expect(page.getByText('Image copied')).toBeVisible();
        expect(await page.evaluate(async () => (await createImageBitmap(await (await navigator.clipboard.read())[0].getType('image/png'))).height)).toBe(1350);
    });
});

test('the toolbar under the slide fits in every window width, also with a background picture', async ({ page }) => {
    await openEditor(page);
    const toolbar = page.getByRole('toolbar', { name: 'Picture position' });
    const fits = async () => {
        for (const width of [1920, 1440, 1380, 1280, 1140, 1100, 1024]) {
            await page.setViewportSize({ width, height: 800 });
            await expect.poll(() => toolbar.evaluate(bar => {
                const outer = bar.getBoundingClientRect(), main = bar.parentElement.getBoundingClientRect();
                return bar.scrollWidth <= bar.clientWidth && outer.left >= main.left && outer.right <= main.right
                    && bar.lastElementChild.getBoundingClientRect().right <= outer.right;
            }), `at ${width} px`).toBe(true);
        }
    };
    await fits();
    await drawCase(page, Object.values(cases).find(c => c.photo && c.background?.file));
    await expect(toolbar.getByRole('radio', { name: 'Background' })).toBeVisible();
    await fits();
});

test.describe('drafts', () => {
    for (const [width, height] of [[1440, 900], [1024, 700], [390, 844]]) {
        test(`the message about the draft is centred under the slide at ${width} px`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await openEditor(page);
            await page.evaluate(() => { const { post, open } = window.__editorTest; open({ ...post, name: 'Mine' }); });
            await saved(page);
            page.on('dialog', d => d.accept());
            await page.reload();
            const message = page.locator('[popover=manual]');
            await expect(message).toContainText('Your draft is back');
            const box = await message.boundingBox();
            const slide = await page.getByRole('img', { name: 'Slide 1' }).boundingBox();
            expect(Math.abs(box.x + box.width / 2 - (slide.x + slide.width / 2))).toBeLessThan(2);
            expect(box.x).toBeGreaterThanOrEqual(8);
            expect(box.y).toBeGreaterThan(height * 0.7);
            expect(box.y + box.height).toBeLessThan(height);
        });
    }
    test('a refresh brings everything back, pictures included', async ({ page }) => {
        await openEditor(page);
        await tab(page, 'Image');
        await addPhoto(page);
        await tab(page, 'Text');
        await firstBox(page).fill('Do not lose me');
        const before = await drawOpen(page);
        await saved(page);
        const dialogs = [];
        page.on('dialog', d => { dialogs.push(d.type()); d.accept(); });
        await page.reload();
        await expect(page.getByText('Your draft is back, as you left it')).toBeVisible();
        expect(dialogs).toEqual(['beforeunload']);
        await expect(firstBox(page)).toHaveValue('Do not lose me');
        await expectSamePicture(page, (await drawOpen(page)), before);

        await page.getByRole('button', { name: 'Start fresh' }).click();
        await expect(firstBox(page)).toHaveValue('Your text here');
        await page.getByRole('button', { name: 'Undo' }).last().click();
        await expect(firstBox(page)).toHaveValue('Do not lose me');
    });
    test('nothing can be changed while the draft is opening', async ({ page }) => {
        await openEditor(page);
        await firstBox(page).fill('From yesterday');
        await saved(page);
        await page.addInitScript(() => {
            const real = IDBFactory.prototype.open;
            IDBFactory.prototype.open = function (...args) {
                const slow = {};
                setTimeout(() => {
                    const request = real.apply(this, args);
                    request.onsuccess = () => { slow.result = request.result; slow.onsuccess(); };
                }, 1500);
                return slow;
            };
        });
        page.on('dialog', d => d.accept());
        await page.reload();
        await expect(page.locator('[inert]')).toHaveCount(1);
        await expect(page.getByText('Your draft is back, as you left it')).toBeVisible();
        await expect(page.locator('[inert]')).toHaveCount(0);
        await expect(firstBox(page)).toHaveValue('From yesterday');
        await firstBox(page).fill('From today');
        await saved(page);
    });
    test('works without storage when the browser never answers', async ({ page }) => {
        await page.addInitScript(() => { IDBFactory.prototype.open = () => ({}); });
        await openEditor(page);
        await expect(page.locator('[inert]')).toHaveCount(0, { timeout: 8000 });
        await firstBox(page).fill('Still works');
        await expect(firstBox(page)).toHaveValue('Still works');
    });
    test('an untouched post does not ask or show anything', async ({ page }) => {
        await openEditor(page);
        const dialogs = [];
        page.on('dialog', d => { dialogs.push(d.type()); d.accept(); });
        await page.reload();
        await expect(firstBox(page)).toBeVisible();
        await expect(page.getByText(/draft/i)).toHaveCount(0);
        expect(dialogs).toEqual([]);
    });
    test('says so when saving fails', async ({ page }) => {
        await page.addInitScript(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
        await openEditor(page);
        await firstBox(page).fill('x');
        await expect(page.getByText('Draft not saved')).toBeVisible();
        await expect(page.getByText(/Save a project file to keep your work/)).toBeVisible();
    });
});

test('undo and redo with buttons, keys and messages', async ({ page }) => {
    await openEditor(page);
    await firstBox(page).pressSequentially(' and more', { delay: 10 });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(firstBox(page)).toHaveValue('Your text here'); // the typing is one step
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(firstBox(page)).toHaveValue(/and more/);
    await page.getByRole('button', { name: 'Add textbox' }).click();
    await page.getByRole('button', { name: 'Delete Textbox 2' }).click();
    await expect(page.getByText('Textbox 2 deleted')).toBeVisible();
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('textbox', { name: 'Textbox 2 text' })).toBeVisible();
    // Undoing a deleted slide keeps the slide on screen valid
    await page.getByRole('button', { name: 'Add slide' }).click();
    await page.getByRole('banner').getByRole('button', { name: 'Undo' }).click();
    await expect(firstBox(page)).toHaveValue(/and more/);
});

test.describe('project files', () => {
    const save = async (page) => {
        await projectMenu(page, /Save project file/);
        return download(page, () => page.getByRole('button', { name: 'Save file' }).click());
    };
    const choose = async (page, file) => {
        await projectMenu(page, /Open project file/);
        await chooseFile(page, () => page.getByRole('button', { name: 'Choose file' }).click(), file);
    };
    const json = (name, data) => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });

    test('open to the same pictures in another window size, without the password', async ({ page, browser }) => {
        await openEditor(page);
        await page.evaluate(() => localStorage.setItem('escdiscord.postPassword', 'secret-password'));
        await drawCase(page, { ...cases['background-other-picture'], eventLogo: { file: 'logo-wide.png' } });
        await tab(page, 'Image');
        await expect(page.locator('.slide-canvas')).toHaveClass(/cursor-grab/); // the photo is ready
        const canvas = await page.locator('.slide-canvas').boundingBox();
        await page.mouse.move(canvas.x + 100, canvas.y + 100);
        await page.mouse.down();
        await page.mouse.move(canvas.x + 180, canvas.y + 60, { steps: 5 });
        await page.mouse.up();
        const drawn = await drawOpen(page);
        const file = await save(page);
        const content = readFileSync(file.path, 'utf8');
        expect(content).not.toContain('secret-password');
        expect(JSON.parse(content).post.slides[0].photo.x).toBe(Math.round(80 / (canvas.width / 1080)));

        const other = await browser.newContext({ viewport: { width: 1100, height: 640 }, baseURL: test.info().project.use.baseURL, offline: false });
        const page2 = await other.newPage();
        await page2.route(url => url.protocol.startsWith('http') && url.hostname !== 'localhost', r => (r.request().url().includes('gstatic') ? r.fulfill({ path: fixture('inter-latin-400.woff2'), headers: { 'Access-Control-Allow-Origin': '*' } }) : r.fulfill({ contentType: 'text/css', body: '' })));
        await openEditor(page2);
        await choose(page2, file.path);
        await expect(page2.getByText('You already have a post open')).toHaveCount(0); // nothing to replace
        await page2.getByRole('button', { name: 'Open project' }).click();
        await expect(page2.getByText('Project opened')).toBeVisible();
        await expectSamePicture(page2, (await drawOpen(page2)), drawn);
        await other.close();
    });

    test('can replace the post or add slides to it, and both can be undone', async ({ page }) => {
        await openEditor(page);
        await firstBox(page).fill('From the file');
        await page.getByRole('radio', { name: '1:1 Square' }).click();
        const file = await save(page);
        await firstBox(page).fill('Mine');
        await page.getByRole('radio', { name: '4:5 Post' }).click();

        await choose(page, file.path);
        await expect(page.getByText('1 slide · 1:1 Square')).toBeVisible();
        await page.getByRole('radio', { name: /Add the slides after mine/ }).check();
        await page.getByRole('button', { name: 'Open project' }).click();
        const both = await openPost(page);
        expect([both.size, both.slides.map(s => s.textboxes[0].text)]).toEqual(['4:5', ['Mine', 'From the file']]);
        await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
        expect((await openPost(page)).slides).toHaveLength(1);

        await choose(page, file.path);
        await page.getByRole('button', { name: 'Open project' }).click();
        await expect(firstBox(page)).toHaveValue('From the file');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(firstBox(page)).toHaveValue('Mine');
    });

    const good = (page) => page.evaluate(() => ({ type: 'escdiscord-project', version: 1, savedAt: new Date().toISOString(), post: window.__editorTest.createPost(), assets: {} }));
    for (const [name, make, message] of [
        ['not JSON', () => 'hello', 'This file can’t be opened'],
        ['cut off', async page => JSON.stringify(await good(page)).slice(0, 200), 'This file can’t be opened'],
        ['another kind of JSON', () => ({ hello: 1 }), 'This file can’t be opened'],
        ['no slides', async page => ({ ...(await good(page)), post: { slides: [] } }), 'This file can’t be opened'],
        ['a broken picture', async page => ({ ...(await good(page)), assets: { a: { name: 'a.png', type: 'image/png', data: 'AAAA' } } }), 'This file can’t be opened'],
        ['a missing picture', async (page) => { const f = await good(page); f.post.slides[0].photo.assetId = 'gone'; return f; }, 'This file can’t be opened'],
        ['a newer version', async page => ({ ...(await good(page)), version: 2 }), 'This file is from a newer version'],
        ['banner presets', () => [{ id: 'custom', name: 'Custom', bgColor: '#000000' }], 'This is a banner presets file'],
    ]) {
        test(`refuses a file with ${name} and keeps the open post`, async ({ page }) => {
            await openEditor(page);
            await firstBox(page).fill('Mine');
            const before = await openPost(page);
            await choose(page, json('file.json', await make(page)));
            await expect(page.getByRole('alert').getByText(message)).toBeVisible();
            await page.keyboard.press('Escape');
            expect(await openPost(page)).toEqual(before);
        });
    }
    test('strange values in a file never break the editor', async ({ page }) => {
        await openEditor(page);
        const file = await good(page);
        Object.assign(file.post, { size: '3:2', name: 5, social: { posts: { x: null, y: { pictures: [{ type: 'slide', slideId: 'none' }] } }, caption: 7 }, eventLogo: 'x', filePresets: [null, { id: 'a' }] });
        file.post.slides.push({}, { photo: { zoom: 'big', x: 1e9 }, textboxes: [{ text: 9, style: { fontSize: -5, fontFamily: 'Papyrus', color: 'red' } }], banner: { style: { color: 'url(x)' }, preset: { dots: 'abc' } } });
        await choose(page, json('odd.json', file));
        await page.getByRole('button', { name: 'Open project' }).click();
        await expect(page.getByRole('button', { name: 'Slide 3', exact: true })).toBeVisible();
        expect(await page.evaluate(async () => { const { post, drawSlide } = window.__editorTest; for (const s of post.slides) await drawSlide(post, s); return post.size; })).toBe('4:5');
    });
});

test('a plain background color, picked from the photo', async ({ page }) => {
    await openEditor(page);
    await tab(page, 'Image');
    await addPhoto(page);
    await page.getByRole('switch', { name: 'Background' }).click();
    await tab(page, 'Color');
    const background = async (slide = 0) => (await openPost(page)).slides[slide].background;
    const suggested = page.getByRole('group', { name: 'Colors from the photo' }).getByRole('button');
    expect(await suggested.count()).toBeGreaterThan(2);
    const first = (await suggested.first().getAttribute('aria-label')).toLowerCase();
    expect(await background()).toMatchObject({ on: true, source: 'color', color: first });
    await suggested.nth(1).click();
    expect((await background()).color).not.toBe(first);

    // Clicking on the photo gives the color at that place; a drag is one step to undo
    const photo = page.getByTestId('pick-from-photo');
    await photo.scrollIntoViewIfNeeded();
    const box = await photo.boundingBox();
    const expected = await photo.locator('img').evaluate((img) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return [0.02, 0.98].map(x => [...ctx.getImageData(Math.floor(x * canvas.width), Math.floor(0.95 * canvas.height), 1, 1).data.slice(0, 3)]);
    });
    const rgb = (color) => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    const isClose = (color, other) => rgb(color).every((v, i) => Math.abs(v - other[i]) <= 3);
    await page.mouse.move(box.x + box.width * 0.02, box.y + box.height * 0.95);
    await page.mouse.down();
    const start = (await background()).color;
    expect(isClose(start, expected[0])).toBe(true);
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.95);
    await page.mouse.move(box.x + box.width * 0.98, box.y + box.height * 0.95);
    await page.mouse.up();
    expect(isClose((await background()).color, expected[1])).toBe(true);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    expect((await background()).color).toBe((await suggested.nth(1).getAttribute('aria-label')).toLowerCase());

    await page.getByLabel('Background color', { exact: true }).fill('b16cab');
    await page.getByRole('button', { name: 'fit the photo' }).click();
    await expect(page.getByText(/hides the color/)).toHaveCount(0);
    await expect(page.getByRole('slider', { name: 'Blur strength' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Add slide' }).click();
    await page.getByRole('button', { name: 'Slide 1', exact: true }).first().click();
    await page.getByRole('button', { name: 'Use on all slides' }).click();
    expect(await background(1)).toMatchObject({ on: true, source: 'color', color: '#b16cab' });
});

test('pictures: photo, background, taking one over, and using it everywhere', async ({ page }) => {
    await openEditor(page);
    await tab(page, 'Image');
    await addPhoto(page);
    await page.getByRole('switch', { name: 'Background' }).click();
    await tab(page, 'Other picture');
    await expect(page.getByText('No picture yet')).toBeVisible();
    await chooseFile(page, () => page.getByRole('button', { name: 'Upload', exact: true }).click(), fixture('photo-tall.png'));
    await expect(page.getByRole('toolbar').getByRole('radio', { name: 'Background' })).toBeChecked();
    await page.getByRole('toolbar').getByRole('button', { name: 'Rotate' }).click();
    expect((await openPost(page)).slides[0]).toMatchObject({ photo: { rotation: 0 }, background: { rotation: 90, source: 'picture' } });

    await page.getByRole('button', { name: 'Add slide' }).click();
    await page.getByRole('switch', { name: 'Background' }).click();
    await tab(page, 'Other picture');
    await page.getByRole('button', { name: 'Slide 1', exact: true }).last().click();
    await expect(page.getByText('Background taken from slide 1')).toBeVisible();
    const [one, two] = (await openPost(page)).slides;
    expect(two.background).toEqual(one.background);

    await page.getByRole('slider', { name: 'Blur strength' }).fill('120');
    expect((await openPost(page)).slides.map(s => s.background.blur)).toEqual([50, 120]);
    await page.getByRole('button', { name: 'Use on all slides' }).click();
    expect((await openPost(page)).slides.map(s => s.background.blur)).toEqual([120, 120]);
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    expect((await openPost(page)).slides.map(s => s.background.blur)).toEqual([50, 120]);

    await page.getByRole('button', { name: 'Paste URL' }).first().click();
    await page.getByRole('textbox', { name: 'Image link' }).fill('https://example.com/arena.png');
    await page.getByRole('button', { name: 'Add photo' }).click();
    await expect(page.getByText('arena.png')).toBeVisible();
});

test('slides and textboxes can be reordered', async ({ page }) => {
    await openEditor(page);
    await firstBox(page).fill('A');
    await page.getByRole('button', { name: 'Add textbox' }).click();
    await page.getByRole('textbox', { name: 'Textbox 2 text' }).fill('B');
    const handle = await page.getByRole('button', { name: /Move Textbox 2/ }).boundingBox();
    await page.mouse.move(handle.x + 5, handle.y + 5);
    await page.mouse.down();
    await page.mouse.move(handle.x + 5, handle.y - 200, { steps: 8 });
    await page.mouse.up();
    const order = async () => (await openPost(page)).slides.map(s => s.textboxes.map(t => t.text).join(''));
    expect(await order()).toEqual(['BA']);
    await page.getByRole('button', { name: /Move Textbox 1/ }).press('ArrowDown');
    expect(await order()).toEqual(['AB']);
    await page.getByRole('button', { name: 'Add slide' }).click();
    await firstBox(page).fill('C');
    await page.getByRole('button', { name: 'Slide 2 options' }).click();
    await page.getByRole('menuitem', { name: 'Move earlier' }).click();
    expect(await order()).toEqual(['C', 'AB']);
});

test('imports a Bluesky thread as slides', async ({ page, context }) => {
    const did = 'did:plc:x';
    const node = (text, images, reply, facets) => ({
        $type: 'app.bsky.feed.defs#threadViewPost', replies: reply ? [reply] : [],
        post: { author: { did }, record: { text, facets }, ...(images && { embed: { $type: 'app.bsky.embed.images#view', images: images.map(i => ({ fullsize: `https://cdn.example/${i}`, thumb: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' })) } }) },
    });
    const more = 'Done. More: eurovoix.com/…';
    const thread = node('🇸🇪 Sweden news', ['a.jpg', 'b.jpg'], node(more, ['c.jpg'], null, [{ index: { byteStart: 12 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://eurovoix.com/full' }] }]));
    await context.route('https://public.api.bsky.app/**', r => r.fulfill({ json: r.request().url().includes('resolveHandle') ? { did } : { thread } }));
    await openEditor(page);
    await page.getByRole('button', { name: 'Import from Bluesky' }).click();
    await page.getByRole('textbox', { name: 'Link to the post' }).fill('nonsense');
    await page.getByRole('button', { name: 'Find' }).click();
    await expect(page.getByRole('alert')).toContainText('This isn’t a link to a Bluesky post');
    await page.getByRole('textbox', { name: 'Link to the post' }).fill('https://bsky.app/profile/a.bsky.social/post/1');
    await page.getByRole('button', { name: 'Find' }).click();
    await expect(page.getByText('2 posts found')).toBeVisible();
    await page.getByRole('button', { name: 'Import as slides' }).click();
    await expect(page.getByText('Imported from Bluesky')).toBeVisible();
    const post = await openPost(page);
    expect(post.slides.map(s => [s.textboxes[0].text, s.banner.preset.id, !!s.photo.assetId])).toEqual([['Sweden news', 'sweden', true], ['Done.', 'custom', true]]);
    expect([post.moreLink, post.imported.length]).toEqual(['https://eurovoix.com/full', 1]);
});

// These share one fake Worker, so they run one after another
test.describe('with the Worker', () => {
    test.describe.configure({ mode: 'serial' });
    const settings = async (request, body = {}, query = '') => (await request.post(`${SETTINGS}${query}`, { data: body })).json();
    const start = async (page, request, body) => {
        await settings(request, body, '?reset');
        await page.addInitScript(() => { window.__publishSpeed = 0.02; });
        await openEditor(page);
    };
    const openPreview = (page) => page.getByRole('button', { name: 'Publish', exact: true }).click();
    const preview = (page) => page.getByRole('dialog', { name: 'Preview and publish' });
    const publish = async (page, count = 3) => {
        await preview(page).getByLabel('Posting password').fill('test');
        await preview(page).getByRole('button', { name: 'Publish', exact: true }).click();
        await page.getByRole('button', { name: count === 1 ? /^Publish to/ : `Publish to ${count}` }).click();
    };

    test('publishes to all three platforms', async ({ page, request }) => {
        await start(page, request);
        await tab(page, 'Image');
        await addPhoto(page);
        await tab(page, 'Text');
        await firstBox(page).fill('Eurovision *starts*');
        await page.getByRole('button', { name: 'Add slide' }).click();
        await firstBox(page).fill('Second');
        await openPreview(page);
        await preview(page).getByLabel('More link (optional)').fill('https://eurovoix.com/x');
        await publish(page);
        await expect(page.getByRole('dialog', { name: 'Published to all 3' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'View post' })).toHaveCount(3);
        const { posts } = await settings(request);
        const [x, instagram] = ['twitter', 'instagram'].map(id => posts.find(p => p.channelId === id));
        // The photo by itself; the second slide has none
        expect(x.metadata.twitter.thread.map(p => [p.text, p.assets.length])).toEqual([['#Eurovision starts', 1], ['Second', 0], ['More: https://eurovoix.com/x', 0]]);
        const sizeOf = (asset) => page.evaluate(async (url) => {
            const { width, height } = await createImageBitmap(await (await fetch(url)).blob());
            return width / height;
        }, `/__fake-worker/${JSON.stringify(asset).match(/https?:[^"]+/)[0].replace(/^https?:\/\/[^/]+\/(__fake-worker\/)?/, '')}`);
        expect(await sizeOf(x.metadata.twitter.thread[0].assets[0])).toBeCloseTo(1200 / 800, 2);
        expect(await sizeOf(instagram.assets[0])).toBeCloseTo(4 / 5, 2);
        expect([instagram.text, instagram.assets.length]).toEqual(['#Eurovision starts\n\nSecond', 2]);
        await page.getByRole('button', { name: 'Start a new post' }).click();
        await expect(firstBox(page)).toHaveValue('Your text here');
    });

    test('sends edited texts, chosen pictures and platforms exactly as shown', async ({ page, request }) => {
        await start(page, request);
        await firstBox(page).fill('One');
        await tab(page, 'Image');
        await addPhoto(page);
        await page.getByRole('button', { name: 'Add slide' }).click();
        await addPhoto(page, 'photo-tall.png');
        await tab(page, 'Text');
        await firstBox(page).fill('Two');
        await openPreview(page);
        const dialog = preview(page);
        await expect(dialog.getByRole('radio', { name: 'Photo only' })).toBeChecked();
        await dialog.getByRole('textbox', { name: 'Post 1 text' }).fill('Eurovision, my way');
        await expect(dialog.getByText('Edited', { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: 'Add', exact: true }).first().click();
        await page.getByRole('checkbox', { name: /Slide 2/ }).check();
        await expect(page.getByText('Slide 2 will move here from post 2, so it isn’t posted twice.')).toBeVisible();
        await page.getByRole('button', { name: 'Add 1 picture' }).click();
        await dialog.getByRole('button', { name: 'Post 2 options' }).click();
        await page.getByRole('menuitem', { name: 'Remove from thread' }).click();
        const platforms = dialog.getByRole('group', { name: 'Platforms to post to' });
        await expect(platforms.getByRole('button', { pressed: true })).toHaveCount(3);
        await platforms.getByRole('button', { name: 'Instagram' }).click();
        await platforms.getByRole('button', { name: 'X', exact: true }).click();
        await expect(platforms.getByRole('button', { pressed: true })).toHaveAccessibleName('Bluesky');
        await publish(page, 1);
        await expect(page.getByRole('dialog', { name: 'Published to Bluesky' })).toBeVisible();
        const { posts } = await settings(request);
        expect(posts).toHaveLength(1);
        expect(posts[0].metadata.bluesky.thread.map(p => [p.text, p.assets.length])).toEqual([['Eurovision, my way', 2]]);
        await page.getByRole('button', { name: 'Done' }).click();
        await expect(firstBox(page)).toHaveValue('Two'); // the slides did not change
    });

    test('refused posts can be retried here, and only those are sent again', async ({ page, request }) => {
        await start(page, request, { twitter: 'rejected', instagram: 'disconnected' });
        await openPreview(page);
        await publish(page);
        await expect(page.getByRole('dialog', { name: 'Posted to 1 of 3' })).toBeVisible();
        await expect(page.getByText('No connected instagram channel in Buffer')).toBeVisible();
        await expect(page.getByText('Safe to try again')).toBeVisible();
        await settings(request, { twitter: 'ok', instagram: 'ok' });
        await page.getByRole('button', { name: 'Retry X and Instagram' }).click();
        await page.getByRole('button', { name: 'Done' }).waitFor();
        expect((await settings(request)).posts.map(p => p.channelId).sort()).toEqual(['bluesky', 'instagram', 'twitter']);
    });

    test('posts that failed inside Buffer are only retried there', async ({ page, request }) => {
        await start(page, request, { instagram: 'publish-error' });
        await openPreview(page);
        await publish(page);
        await expect(page.getByText('Retry it in Buffer')).toBeVisible();
        await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Open Buffer' })).toBeVisible();
    });

    test('a dropped connection is checked before anyone can send again', async ({ page, request }) => {
        await start(page, request);
        await openPreview(page);
        // The Worker gets the request, but its answer never arrives
        await page.route('**/buffer/send', async (route) => { await route.fetch(); await route.abort('connectionreset'); });
        await publish(page);
        await expect(page.getByRole('dialog', { name: 'Published to all 3' })).toBeVisible();
        expect((await settings(request)).posts).toHaveLength(3);
    });
    test('without any connection it does not offer to send again', async ({ page, request }) => {
        await start(page, request);
        await openPreview(page);
        await page.route('**/buffer/send', route => route.abort('connectionreset'));
        await page.route('**/buffer/sent**', route => route.abort('connectionreset'));
        await publish(page);
        await expect(page.getByRole('dialog', { name: 'We don’t know if it was sent' })).toBeVisible();
        await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0);
        await page.unroute('**/buffer/sent**');
        await page.getByRole('button', { name: 'Check again' }).click();
        await expect(page.getByText('Safe to try again')).toBeVisible();
    });
    test('a wrong password, 16:9 on Instagram and texts that are too long are caught', async ({ page, request }) => {
        await start(page, request);
        await firstBox(page).fill('x'.repeat(290));
        await page.getByRole('radio', { name: '16:9 Wide' }).click();
        await openPreview(page);
        await expect(preview(page).getByText(/Post 1 is too long for X/)).toBeVisible();
        await expect(preview(page).getByText(/Instagram feed posts can’t be 16:9/)).toBeVisible();
        await preview(page).getByLabel('Posting password').fill('nope');
        await expect(preview(page).getByRole('button', { name: 'Publish', exact: true })).toBeDisabled();
        await preview(page).getByRole('textbox', { name: 'Post 1 text' }).fill('short');
        await preview(page).getByRole('button', { name: 'Instagram', exact: true }).click();
        await preview(page).getByRole('button', { name: 'Publish', exact: true }).click();
        await page.getByRole('button', { name: 'Publish to 2' }).click();
        await expect(preview(page).getByText('Wrong posting password')).toBeVisible();
        expect((await settings(request)).posts).toEqual([]);
    });
    test('schedules, and the log shows it after asking for the password', async ({ page, request }) => {
        await start(page, request);
        await openPreview(page);
        await preview(page).getByRole('radio', { name: 'Schedule' }).click();
        await page.getByRole('button', { name: 'Set time' }).click();
        await preview(page).getByLabel('Posting password').fill('test');
        await preview(page).getByRole('button', { name: 'Schedule', exact: true }).click();
        await page.getByRole('button', { name: 'Schedule on 3' }).click();
        await expect(page.getByRole('dialog', { name: 'Scheduled on all 3' })).toBeVisible();
        await page.getByRole('button', { name: 'Done' }).click();
        await page.evaluate(() => localStorage.removeItem('escdiscord.postPassword'));
        await projectMenu(page, /Publishing log/);
        await page.getByLabel('Posting password').fill('wrong');
        await page.getByRole('button', { name: 'Show log' }).click();
        await expect(page.getByRole('alert')).toHaveText('Wrong posting password');
        await page.getByLabel('Posting password').fill('test');
        await page.getByRole('button', { name: 'Show log' }).click();
        await expect(page.getByRole('button', { name: /Untitled post.*Scheduled for/ })).toBeVisible();
        await expect(page.getByText('Buffer accepted all 3')).toBeVisible();
    });

    test('event logos: add for the team, find by country, use, rename and delete', async ({ page, request }) => {
        await start(page, request);
        await tab(page, 'Image');
        await page.getByRole('switch', { name: 'Event logo' }).click();
        await page.getByRole('button', { name: 'Manage logos' }).click();
        await page.getByRole('button', { name: 'Add', exact: true }).click();
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><script>window.hacked = 1</script><circle cx="100" cy="50" r="30" fill="red"/></svg>';
        await chooseFile(page, () => page.getByRole('button', { name: 'Choose files' }).click(), [
            { name: 'Melodifestivalen_white.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) },
            { name: 'photo-tall.png', mimeType: 'image/png', buffer: readFileSync(fixture('photo-tall.png')) },
            { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') },
        ]);
        const add = page.getByRole('dialog', { name: 'Add logos' });
        await expect(add.getByText('2 logos to add')).toBeVisible();
        await expect(add.getByRole('alert')).toContainText('notes.txt');
        await expect(add.getByText(/solid background/)).toHaveCount(1);
        await expect(add.getByRole('button', { name: 'Flag: Sweden' })).toBeVisible();
        await add.getByRole('button', { name: 'Add 2 logos' }).click();
        await page.getByLabel('Posting password').fill('test');
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(add).toHaveCount(0);
        await expect(page.getByText('Saved for everyone')).toBeVisible();
        expect(await page.evaluate(() => window.hacked)).toBeUndefined();
        const { logos } = await (await request.get('/__fake-worker/logos')).json();
        expect(logos.map(l => [l.name, l.group, l.flag])).toEqual([['Melodifestivalen', 'National finals', '🇸🇪'], ['photo tall', 'Other', '']]);
        expect((await request.get(`/__fake-worker/logos/files/${logos[0].file.id}`)).headers()['content-type']).toBe('image/png');

        await page.getByRole('button', { name: 'Back' }).click();
        await page.getByRole('searchbox', { name: 'Search logos' }).fill('swed');
        // Next to the official one
        await page.getByRole('button', { name: 'Sweden: 2 logos' }).click();
        await page.getByRole('menuitemradio', { name: 'Melodifestivalen' }).last().click();
        await page.getByRole('button', { name: 'Use this logo' }).click();
        await expect(page.getByText('On all slides')).toBeVisible();
        const withLogo = await drawOpen(page);

        // Deleting it for the team leaves this post alone
        await page.getByRole('button', { name: 'Change' }).click();
        await page.getByRole('button', { name: 'Manage logos' }).click();
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('button', { name: 'Delete logo' }).click();
        await expect.poll(async () => (await (await request.get('/__fake-worker/logos')).json()).logos.length).toBe(1);
        await page.keyboard.press('Escape');
        await expectSamePicture(page, (await drawOpen(page)), withLogo);
    });

    test('official logos can be changed, removed and restored for the team', async ({ page, request }) => {
        const team = async () => (await (await request.get('/__fake-worker/logos')).json()).logos ?? [];
        await start(page, request);
        await page.evaluate(() => localStorage.setItem('escdiscord.postPassword', 'test'));
        await tab(page, 'Image');
        await page.getByRole('switch', { name: 'Event logo' }).click();
        await page.getByRole('button', { name: 'Manage logos' }).click();
        const manage = page.getByRole('dialog', { name: 'Event logos' });
        await expect(manage.getByRole('listitem')).toHaveCount(164); // 157 white ones and 7 that have only one version
        await manage.getByRole('searchbox', { name: 'Search logos' }).fill('sanremo');
        await manage.getByRole('listitem').getByRole('button').click();

        // The name is for both colours, a file only for the one that is open
        await manage.getByRole('radio', { name: 'Dark', exact: true }).click();
        await manage.getByLabel('Name', { exact: true }).fill('Sanremo Festival');
        await chooseFile(page, () => manage.getByRole('button', { name: 'Replace file' }).click(), fixture('logo-wide.png'));
        await expect(manage.getByText('logo-wide.png')).toBeVisible();
        await expect.poll(async () => (await team()).map(l => [l.id, l.name, l.file.id.startsWith('built-in:')])).toEqual([['final-italy-white', 'Sanremo Festival', true], ['final-italy-blue', 'Sanremo Festival', false]]);
        await manage.getByRole('button', { name: 'Use this logo' }).click();
        await expect(page.getByText('On all slides')).toBeVisible();
        expect((await openPost(page)).eventLogo).toMatchObject({ logoId: 'final-italy-blue', name: 'Sanremo Festival' });

        await page.getByRole('button', { name: 'Change', exact: true }).click();
        await page.getByRole('button', { name: 'Manage logos' }).click();
        await expect(manage.getByRole('listitem').getByRole('button', { name: /Sanremo Festival/ })).toBeInViewport();
        await manage.getByRole('button', { name: 'Restore the original' }).click();
        await page.getByRole('button', { name: 'Restore', exact: true }).click();
        await expect(manage.getByLabel('Name', { exact: true })).toHaveValue('Sanremo 2027');
        await expect.poll(team).toEqual([]);

        await manage.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('button', { name: 'Delete logo' }).click();
        await expect.poll(async () => (await team()).map(l => l.hidden)).toEqual([true, true]);
        await page.getByRole('button', { name: 'Back' }).click();
        const choose = page.getByRole('dialog', { name: 'Choose an event logo' });
        await expect(choose.getByRole('button', { name: 'Supernova 2027, Latvia' })).toBeVisible();
        await expect(choose.getByRole('button', { name: 'Sanremo 2027, Italy' })).toHaveCount(0);
        await expect(choose.getByRole('heading', { name: 'In this post' })).toBeVisible(); // the post keeps its copy
        await page.getByRole('button', { name: 'Manage logos' }).click();
        await manage.getByRole('searchbox', { name: 'Search logos' }).fill('sanremo');
        await manage.getByRole('listitem').getByRole('button').click();
        await manage.getByRole('button', { name: 'Bring it back' }).click();
        await page.getByRole('button', { name: 'Back' }).click();
        await expect(choose.getByRole('button', { name: 'Sanremo 2027, Italy' })).toBeVisible();
    });

    test('a change never overwrites a team list that could not be loaded', async ({ page, request }) => {
        await start(page, request);
        const own = { id: 'own', name: 'Ours', group: 'Other', flag: '', scale: 1, file: { id: 'x.png', name: 'x.png' } };
        await request.put('/__fake-worker/logos', { headers: { 'X-Post-Password': 'test' }, data: { baseVersion: 0, logos: [own] } });
        await page.evaluate(() => localStorage.setItem('escdiscord.postPassword', 'test'));
        await page.route('**/__fake-worker/logos', route => route.abort());
        await tab(page, 'Image');
        await page.getByRole('switch', { name: 'Event logo' }).click();
        await page.getByRole('button', { name: 'Manage logos' }).click();
        const manage = page.getByRole('dialog', { name: 'Event logos' });
        await manage.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('button', { name: 'Delete logo' }).click();
        await expect(page.getByText(/couldn’t be loaded, so nothing was changed/)).toBeVisible();
        await page.unroute('**/__fake-worker/logos');
        await manage.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.getByRole('button', { name: 'Delete logo' }).click();
        await expect.poll(async () => (await (await request.get('/__fake-worker/logos')).json()).logos.map(l => l.id)).toEqual(['own', 'eurovision-2027-white', 'eurovision-2027-blue']);
    });

    test('official logos are there without the Worker or a password, in both colours', async ({ page }) => {
        await openEditor(page);
        await page.route('**/__fake-worker/logos', route => route.abort());
        await tab(page, 'Image');
        await page.getByRole('switch', { name: 'Event logo' }).click();
        const dialog = page.getByRole('dialog', { name: 'Choose an event logo' });
        await expect(dialog.getByRole('button', { name: 'Eurovision 2027', exact: true })).toHaveAttribute('aria-pressed', 'true');
        await dialog.getByRole('searchbox', { name: 'Search logos' }).fill('swed');
        await expect(dialog.getByRole('button', { name: /swed/i })).toHaveCount(4);
        await dialog.getByRole('button', { name: 'Melodifestivalen, Sweden' }).click();
        await dialog.getByRole('radio', { name: 'Dark', exact: true }).click(); // it only has one version, so it stays
        await expect(dialog.getByRole('button', { name: 'Melodifestivalen, Sweden' })).toHaveAttribute('aria-pressed', 'true');
        await dialog.getByRole('radio', { name: 'White' }).click();
        await dialog.getByRole('searchbox', { name: 'Search logos' }).fill('sanremo');
        await dialog.getByRole('button', { name: 'Sanremo 2027, Italy' }).click();
        await dialog.getByRole('radio', { name: 'Dark', exact: true }).click();
        await expect(dialog.getByRole('button', { name: 'Sanremo 2027, Italy' })).toHaveAttribute('aria-pressed', 'true');
        await expect(dialog.locator('img[src$="/final-italy-blue.webp"]')).toBeVisible();
        await dialog.getByRole('radio', { name: 'White' }).click();
        await dialog.getByRole('searchbox', { name: 'Search logos' }).fill('swed');
        await dialog.getByRole('button', { name: 'Junior Eurovision Sweden' }).click();
        await dialog.getByRole('radio', { name: 'Dark', exact: true }).click(); // keeps the choice
        await dialog.getByRole('button', { name: 'Use this logo' }).click();
        await expect(page.getByText('On all slides')).toBeVisible();
        expect((await openPost(page)).eventLogo).toMatchObject({ on: true, logoId: 'jesc-sweden-blue', name: 'Junior Eurovision Sweden' });

        await page.getByRole('button', { name: 'Change' }).click();
        await expect(dialog.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
        await expect(dialog.getByRole('button', { name: 'Junior Eurovision Sweden' })).toHaveAttribute('aria-pressed', 'true');
    });

    test('banner presets save for everyone, and someone else\'s change is not overwritten', async ({ page, request }) => {
        await start(page, request);
        await tab(page, 'Banner');
        await page.getByLabel('Preset').selectOption('sweden');
        await page.getByRole('button', { name: 'Manage presets' }).click();
        const dialog = page.getByRole('dialog', { name: 'Banner presets' });
        await dialog.getByLabel('Banner text').fill('🇸🇪 SVERIGE');
        await expect.poll(async () => (await (await request.get('/__fake-worker/presets')).json()).version).toBe(1);
        expect((await openPost(page)).slides[0].banner.text).toBe('🇸🇪 SVERIGE'); // slides follow
        const theirs = (await (await request.get('/__fake-worker/presets')).json()).presets.filter(p => p.id !== 'albania');
        await request.put('/__fake-worker/presets', { data: { baseVersion: 1, presets: theirs } });
        await dialog.getByLabel('Banner text').fill('Too late');
        await expect(dialog.getByText(/Someone else changed the presets/)).toBeVisible();
        expect((await (await request.get('/__fake-worker/presets')).json()).presets).toHaveLength(64);
        await dialog.getByRole('button', { name: 'Delete' }).click();
        await page.getByRole('button', { name: 'Delete preset' }).click();
        await page.keyboard.press('Escape');
        expect((await openPost(page)).slides[0].banner.preset.name).toContain('Sweden'); // the slide keeps its banner
    });
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    test('nothing sticks out, and the controls are large enough for fingers', async ({ page, browserName }) => {
        await openEditor(page);
        for (const name of ['Image', 'Banner', 'Text']) {
            await page.getByRole('navigation', { name: 'Settings for' }).getByRole('button', { name }).click();
            const problems = await page.evaluate(() => [...document.querySelectorAll('button, input:not([type=range], [type=color]), select')].filter((el) => {
                const r = el.getBoundingClientRect();
                // The switch is smaller but reacts to touches around it; text links and the drag handle are not main controls
                return r.width && !['switch'].includes(el.getAttribute('role')) && !el.className.includes('text-xs!') && !/Manage presets|Move Textbox|Slide/.test(el.ariaLabel || el.textContent) && (r.height < 43.5 || r.right > 390.5);
            }).map(el => `${el.ariaLabel || el.textContent} ${Math.round(el.getBoundingClientRect().height)}`));
            expect(problems).toEqual([]);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
        await page.getByRole('button', { name: 'Publish', exact: true }).click();
        await expect(page.getByRole('textbox', { name: 'Post 1 text' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // Safari doesn't focus a button when it is clicked, so there is nothing to give focus back to
        if (browserName !== 'webkit') await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeFocused();
    });
});
