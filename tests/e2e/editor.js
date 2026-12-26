// Loads a case from cases.js into the editor and returns the drawn slide as a PNG.
//
// Cases use canvas units and their own field names, so they stay the same when the app's code changes. Only this
// file knows how the app stores things today; when that changes, change this file and keep the pictures.
import { readFileSync } from 'node:fs';
import { fixture } from './test.js';

const dataUrl = (name) => `data:image/png;base64,${readFileSync(fixture(name)).toString('base64')}`;

export async function openEditor(page) {
    await page.goto('./');
    await page.waitForFunction(() => window.__editorTest?.ready);
}

export async function drawCase(page, testCase) {
    const photos = Object.fromEntries([testCase.photo?.file, testCase.background?.file].filter(Boolean).map(f => [f, dataUrl(f)]));
    const png = await page.evaluate(async ({ testCase: c, photos }) => {
        const editor = () => window.__editorTest;
        // Lets React, layout measurements and any drawing already under way finish: two drawings at once would mix
        const settle = async () => {
            for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
        };
        const images = {};
        for (const [name, src] of Object.entries(photos)) {
            images[name] = new Image();
            images[name].src = src;
            await images[name].decode();
        }

        const slide = editor().defaultSlide();
        const [baseBox] = slide.textElements;
        // Cases list textboxes from top to bottom; the app stacks them from the bottom
        slide.textElements = (c.textboxes ?? [{}]).map(({ style, ...box }, i) => ({
            ...baseBox, id: i + 1, ...box, ...(style && { useCustomSettings: true, ...style }),
        })).reverse();
        slide.overlayColor = c.logo === 'black' ? 'black' : 'white';
        slide.showOverlay = c.logo !== 'off';
        slide.photoCredit = c.photo?.credit ?? '';
        if (c.photo) {
            slide.baseImage = images[c.photo.file];
            slide.imageScale = c.photo.zoom ?? 1;
            slide.imageRotation = c.photo.rotation ?? 0;
        }
        if (c.background) {
            slide.useBlurBackground = true;
            slide.useBaseImageForBlur = !c.background.file;
            slide.blurImage = images[c.background.file] ?? null;
            slide.blurIntensity = c.background.blur ?? 50;
            slide.blurImageScale = c.background.zoom ?? 1;
            slide.blurImageRotation = c.background.rotation ?? 0;
        }
        const banner = { ...c.banner };
        if (banner.preset) slide.selectedBannerPreset = banner.preset;
        if (banner.off) slide.showBanner = false;
        for (const [name, field] of Object.entries({
            text: 'bannerText', color: 'bannerColor', opacity: 'bannerOpacity', letterSpacing: 'bannerLetterSpacing',
            fontSize: 'bannerFontSize', fontFamily: 'bannerFontFamily', fontWeight: 'bannerFontWeight',
            fontStyle: 'bannerFontStyle', align: 'bannerTextAlign', textCase: 'bannerTextCase',
        })) if (name in banner) slide[field] = banner[name];

        const style = {
            fontSize: 40, color: '#ffffff', fontFamily: 'Helvetica Neue', fontWeight: 'normal', fontStyle: 'normal',
            textAlign: 'left', justify: false, textCase: 'default', ...c.style,
        };
        const apply = () => editor().flushSync(() => {
            const e = editor();
            e.setAspectRatio(c.size ?? '4:5');
            e.setTextBoxMargin(c.margin ?? 20);
            e.setShowSafeMargins(!!c.safeArea);
            e.setGlobalFontSize(style.fontSize);
            e.setGlobalColor(style.color);
            e.setGlobalFontFamily(style.fontFamily);
            e.setGlobalFontWeight(style.fontWeight);
            e.setGlobalFontStyle(style.fontStyle);
            e.setGlobalTextAlign(style.textAlign);
            e.setGlobalJustify(style.justify);
            e.setGlobalTextCase(style.textCase);
            e.restoreSlide(slide);
        });
        apply();
        await settle();
        // Positions are stored in screen pixels, and the display scale is only known once the layout has settled
        const toScreen = (p) => ({ x: (p?.x ?? 0) * editor().scale, y: (p?.y ?? 0) * editor().scale });
        slide.imagePosition = toScreen(c.photo);
        slide.blurImagePosition = toScreen(c.background);
        apply();
        await settle();
        await editor().renderCanvasRef.current(!!c.safeArea);
        return editor().canvasRef.current.toDataURL('image/png').split(',')[1];
    }, { testCase, photos });
    return Buffer.from(png, 'base64');
}
