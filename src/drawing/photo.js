export function drawPhoto(ctx, dimensions, slide, { image }) {
    const { assetId, zoom, x, y, rotation } = slide.photo;
    const photo = image(assetId);
    if (!photo) return;

    // Calculate image dimensions to fill canvas
    const imgAspect = photo.width / photo.height;
    const canvasAspect = dimensions.width / dimensions.height;

    let drawWidth = dimensions.width;
    let drawHeight = dimensions.height;

    if (imgAspect > canvasAspect) {
        drawWidth = dimensions.height * imgAspect;
        drawHeight = dimensions.height;
    } else {
        drawWidth = dimensions.width;
        drawHeight = dimensions.width / imgAspect;
    }

    // Draw main image with transformations
    ctx.save();

    // Center point of canvas
    const centerX = dimensions.width / 2;
    const centerY = dimensions.height / 2;

    // Move to center + offset
    ctx.translate(centerX + x, centerY + y);

    // Apply rotation around the center
    ctx.rotate((rotation * Math.PI) / 180);

    // Apply zoom
    ctx.scale(zoom, zoom);

    // Draw image centered at origin (which is now at centerX + offset)
    ctx.drawImage(photo, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);

    ctx.restore();
}

// The photo credit, turned sideways along the left edge
export function drawPhotoCredit(ctx, dimensions, { photo: { credit } }) {
    if (!credit.trim()) return;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.font = '400 20px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(15, dimensions.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(credit, 0, 0);
    ctx.restore();
}
