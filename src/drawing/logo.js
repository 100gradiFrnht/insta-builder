// Our logo, already placed inside a transparent picture as large as the slide. It is drawn twice, from two copies of
// the same file, so its soft edges come out slightly stronger; published slides have always looked like this.
export function drawLogo(ctx, dimensions, size, slide, { additionalOverlays, permanentOverlays }) {
    if (!slide.showOverlay) return;
    const { overlayColor } = slide;
    for (const logo of [additionalOverlays[`custom-${overlayColor}-${size}`], permanentOverlays[`${overlayColor}-${size}`]]) {
        if (logo) ctx.drawImage(logo, 0, 0, dimensions.width, dimensions.height);
    }
}
