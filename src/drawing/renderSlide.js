import { ASPECT_RATIOS } from '../utils/constants';
import { drawBackground } from './background';
import { drawBanner } from './banner';
import { drawLogo } from './logo';
import { drawPhoto, drawPhotoCredit } from './photo';
import { drawSafeArea } from './safeArea';
import { textTools } from './text';
import { drawTextboxes, measureTextboxes } from './textboxes';

// Which browser is drawing, for the emoji positions in text.js
export const detectPlatform = (userAgent) => {
    const isIOS = /iPad|iPhone|iPod/.test(userAgent);
    return { isIOS, isMacSafari: /Safari/.test(userAgent) && !/Chrome/.test(userAgent) && /Mac/.test(userAgent) && !isIOS };
};

// Draws one slide. Uses only what it is given, so any slide can be drawn on any canvas at any time.
//   post     what all slides share: { size, textBoxMargin, textStyle }
//   slide    one slide, with picture positions in canvas units and `listDots` for dotted lists
//   assets   { additionalOverlays, permanentOverlays, loadEmoji(codePoint), createCanvas() }
//   options  { platform, safeArea }
// Emoji load while drawing, so two drawings must never share a canvas at the same time.
export async function renderSlide(ctx, post, slide, assets, { platform, safeArea = false }) {
    const dimensions = ASPECT_RATIOS[post.size];
    const text = textTools(ctx, assets, platform);
    ctx.clearRect(0, 0, dimensions.width, dimensions.height);

    drawBackground(ctx, dimensions, slide, assets);
    drawPhoto(ctx, dimensions, slide);
    drawLogo(ctx, dimensions, post.size, slide, assets);
    const textBoxHeights = measureTextboxes(ctx, post, slide);
    await drawTextboxes(ctx, dimensions, post, slide, text);
    await drawBanner(ctx, dimensions, post, slide, textBoxHeights, assets);
    drawPhotoCredit(ctx, dimensions, slide);
    if (safeArea) drawSafeArea(ctx, dimensions);
}
