import { boxWidth } from './textboxes';

// Our logo, already placed inside a transparent picture as large as the slide. It is drawn twice, so its soft edges
// come out slightly stronger; published slides have always looked like this.
export function drawLogo(ctx, dimensions, size, slide, { logo }) {
    const picture = slide.logo !== 'off' && logo(slide.logo, size);
    if (!picture) return;
    ctx.drawImage(picture, 0, 0, dimensions.width, dimensions.height);
    ctx.drawImage(picture, 0, 0, dimensions.width, dimensions.height);
}

const EVENT_LOGO_HEIGHT = 116; // a little taller than our logo, which is 104
const EVENT_LOGO_MAX_WIDTH = 420;

// The event logo as it is, in the top right corner: in line with the right edge of the textboxes, level with our logo
export function drawEventLogo(ctx, dimensions, post, { image }) {
    const { on, assetId, scale } = post.eventLogo;
    const picture = on && image(assetId);
    if (!picture) return;
    const fit = Math.min(EVENT_LOGO_HEIGHT / picture.height, EVENT_LOGO_MAX_WIDTH / picture.width) * scale;
    const width = picture.width * fit, height = picture.height * fit;
    const right = (dimensions.width + boxWidth(dimensions)) / 2;
    const centerY = post.size === '9:16' ? 316 : 83; // the middle of our logo
    // A logo made much larger grows downwards instead of leaving the slide
    ctx.drawImage(picture, right - width, Math.max(centerY - height / 2, 20), width, height);
}
