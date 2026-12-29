// Loads a case from cases.js into the app and returns the drawn slide as a PNG.
//
// Cases use canvas units and their own field names, so they stay the same when the app's code changes. Only this
// file knows how the app stores things today; when that changes, change this file and keep the pictures.
import { readFileSync } from 'node:fs';
import { fixture } from './test.js';

const dataUrl = (name) => `data:image/png;base64,${readFileSync(fixture(name)).toString('base64')}`;

export async function openEditor(page) {
    await page.goto('./');
    await page.waitForFunction(() => window.__editorTest?.post);
    await page.evaluate(() => window.__editorTest.drawingReady);
}

// Turns a case into a post, opens it in the editor and draws its slide
export async function drawCase(page, testCase) {
    const files = [testCase.photo?.file, testCase.background?.file, testCase.eventLogo?.file].filter(Boolean);
    const png = await page.evaluate(async ({ testCase: c, pictures }) => {
        const { addAsset, createPost, createSlide, createTextbox, drawSlide, open, defaultPresets, presetDots } = window.__editorTest;
        const ids = {};
        for (const [name, src] of Object.entries(pictures)) ids[name] = (await addAsset(await (await fetch(src)).blob(), name)).id;
        const place = (p) => ({ zoom: p?.zoom ?? 1, x: p?.x ?? 0, y: p?.y ?? 0, rotation: p?.rotation ?? 0 });
        const style = ({ textAlign, justify, ...rest } = {}) => ({ ...rest, ...((textAlign || justify) && { align: justify ? 'justify' : textAlign }) });

        const slide = createSlide();
        slide.photo = { assetId: ids[c.photo?.file] ?? null, ...place(c.photo), credit: c.photo?.credit ?? '' };
        if (c.background) {
            slide.background = {
                on: true, source: c.background.color ? 'color' : c.background.file || c.background.notChosen ? 'picture' : 'photo', color: c.background.color ?? null, assetId: ids[c.background.file] ?? null,
                blur: c.background.blur ?? 50, ...place(c.background),
            };
        }
        slide.logo = c.logo ?? 'white';
        slide.textMargin = c.margin ?? 20;
        slide.textboxes = (c.textboxes ?? [{}]).map(({ style: own, text, ...box }) => ({ ...createTextbox(text, style({ ...(own ? {} : c.style), ...own })), ...box }));
        const { preset, off, text = 'Custom', ...bannerStyle } = c.banner ?? {};
        const found = defaultPresets.find(p => p.id === (preset ?? 'custom'));
        slide.banner = {
            on: !off, text, preset: { id: found.id, name: found.name, emoji: found.match, dots: presetDots(found) },
            style: { ...slide.banner.style, ...bannerStyle },
        };
        const post = createPost({ size: c.size ?? '4:5', slides: [slide] });
        if (c.eventLogo) post.eventLogo = { on: true, logoId: null, name: 'Logo', assetId: ids[c.eventLogo.file], scale: c.eventLogo.scale ?? 1 };
        open(post);
        return (await drawSlide(post, slide, { safeArea: !!c.safeArea, hidden: (c.hide ?? []).map(i => slide.textboxes[i].id) })).toDataURL('image/png').split(',')[1];
    }, { testCase, pictures: Object.fromEntries(files.map(f => [f, dataUrl(f)])) });
    return Buffer.from(png, 'base64');
}
