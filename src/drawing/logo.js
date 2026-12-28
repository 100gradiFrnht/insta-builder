import { boxWidth } from './textboxes';

// Our logo, already placed inside a transparent picture as large as the slide. It is drawn twice, so its soft edges
// come out slightly stronger; published slides have always looked like this.
export function drawLogo(ctx, dimensions, size, slide, { logo }) {
    const picture = slide.logo !== 'off' && logo(slide.logo, size);
    if (!picture) return;
    ctx.drawImage(picture, 0, 0, dimensions.width, dimensions.height);
    ctx.drawImage(picture, 0, 0, dimensions.width, dimensions.height);
}

// Where our logo is in those pictures, from its top to its bottom
const ourLogo = (size) => (size === '9:16' ? { top: 267, height: 99 } : { top: 31, height: 105 });
const EVENT_LOGO_MAX_WIDTH = 420; // at 100%

const eventLogoFit = (picture, size) => Math.min(ourLogo(size).height / picture.height, EVENT_LOGO_MAX_WIDTH / picture.width);
// An event logo is never taller than our logo, so only wide ones can be made larger than 100%
export const maxEventLogoScale = (picture, size) => Math.min(1.5, ourLogo(size).height / picture.height / eventLogoFit(picture, size));

// The event logo as it is, in the top right corner: in line with the right edge of the textboxes, level with our logo
export function drawEventLogo(ctx, dimensions, post, { image }) {
    const { on, assetId, scale } = post.eventLogo;
    const picture = on && image(assetId);
    if (!picture) return;
    const fit = eventLogoFit(picture, post.size) * Math.min(scale, maxEventLogoScale(picture, post.size));
    const width = picture.width * fit, height = picture.height * fit;
    const right = (dimensions.width + boxWidth(dimensions)) / 2;
    const { top, height: available } = ourLogo(post.size);
    ctx.drawImage(picture, right - width, top + (available - height) / 2, width, height);
}
