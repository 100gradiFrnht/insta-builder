export function drawPhoto(ctx, dimensions, slide) {
    const { baseImage, imageScale, imagePosition, imageRotation } = slide;
    if (!baseImage) return;

    // Calculate image dimensions to fill canvas
    const imgAspect = baseImage.width / baseImage.height;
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

    const imgX = imagePosition.x;
    const imgY = imagePosition.y;

    // Move to center + offset
    ctx.translate(centerX + imgX, centerY + imgY);

    // Apply rotation around the center
    ctx.rotate((imageRotation * Math.PI) / 180);

    // Apply zoom
    ctx.scale(imageScale, imageScale);

    // Draw image centered at origin (which is now at centerX + offset)
    ctx.drawImage(baseImage, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);

    ctx.restore();
}

// The photo credit, turned sideways along the left edge
export function drawPhotoCredit(ctx, dimensions, { photoCredit }) {
    if (!photoCredit.trim()) return;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff';
    ctx.font = '400 20px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(15, dimensions.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(photoCredit, 0, 0);
    ctx.restore();
}
