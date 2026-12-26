import { ASPECT_RATIOS } from '../utils/constants';
import { drawBackground } from './background';
import { drawBanner } from './banner';
import { drawEventLogo, drawLogo } from './logo';
import { drawPhoto, drawPhotoCredit } from './photo';
import { drawSafeArea } from './safeArea';
import { textTools } from './text';
import { drawTextboxes, layoutTextboxes } from './textboxes';

// Which browser is drawing, for the emoji positions in text.js
export const detectPlatform = (userAgent) => {
    const isIOS = /iPad|iPhone|iPod/.test(userAgent);
    return { isIOS, isMacSafari: /Safari/.test(userAgent) && !/Chrome/.test(userAgent) && /Mac/.test(userAgent) && !isIOS };
};

// Draws one slide. Uses only what it is given, so any slide can be drawn on any canvas at any time.
//   post, slide  see model/post.js
//   assets       { image(assetId), logo(color, size), loadEmoji(codePoint), createCanvas() }
//   options      { platform, safeArea, hidden }: `hidden` lists textbox ids to leave out
// Emoji load while drawing, so two drawings must never share a canvas at the same time.
export async function renderSlide(ctx, post, slide, assets, { platform, safeArea = false, hidden = [] }) {
    const dimensions = ASPECT_RATIOS[post.size];
    const text = textTools(ctx, assets, platform);
    ctx.clearRect(0, 0, dimensions.width, dimensions.height);

    drawBackground(ctx, dimensions, slide, assets);
    drawPhoto(ctx, dimensions, slide, assets);
    drawLogo(ctx, dimensions, post.size, slide, assets);
    drawEventLogo(ctx, dimensions, post, assets);
    // Boxes are placed from the bottom of the slide up, so the rest closes up when some are hidden
    const textboxes = slide.textboxes.filter(t => !hidden.includes(t.id)).reverse();
    const layouts = layoutTextboxes(ctx, dimensions, slide, textboxes);
    await drawTextboxes(ctx, dimensions, post, slide, textboxes, layouts, text);
    await drawBanner(ctx, dimensions, post, slide, layouts.map(l => l?.height ?? 0), assets);
    drawPhotoCredit(ctx, dimensions, slide);
    if (safeArea) drawSafeArea(ctx, dimensions);
}
