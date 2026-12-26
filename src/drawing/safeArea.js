// The 3:4 area Instagram shows in the profile grid. Only for the screen, never in exported pictures.
export function drawSafeArea(ctx, dimensions) {
    ctx.save();

    // 3:4 safe area (1080x1440) - centered on the canvas
    // Scale to fit within canvas if necessary
    const targetRatio = 3 / 4; // width/height for 3:4
    const canvasRatio = dimensions.width / dimensions.height;

    let safeWidth, safeHeight, marginLeft, marginTop;

    if (canvasRatio > targetRatio) {
        // Canvas is wider than 3:4, fit by height
        safeHeight = dimensions.height;
        safeWidth = safeHeight * targetRatio;
        marginLeft = (dimensions.width - safeWidth) / 2;
        marginTop = 0;
    } else {
        // Canvas is taller than 3:4, fit by width
        safeWidth = dimensions.width;
        safeHeight = safeWidth / targetRatio;
        marginLeft = 0;
        marginTop = (dimensions.height - safeHeight) / 2;
    }

    // Draw semi-transparent black overlay on areas outside safe area
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';

    // Top area (if any)
    if (marginTop > 0) {
        ctx.fillRect(0, 0, dimensions.width, marginTop);
    }

    // Bottom area (if any)
    if (marginTop + safeHeight < dimensions.height) {
        ctx.fillRect(0, marginTop + safeHeight, dimensions.width, dimensions.height - (marginTop + safeHeight));
    }

    // Left area (if any)
    if (marginLeft > 0) {
        ctx.fillRect(0, 0, marginLeft, dimensions.height);
    }

    // Right area (if any)
    if (marginLeft + safeWidth < dimensions.width) {
        ctx.fillRect(marginLeft + safeWidth, 0, dimensions.width - (marginLeft + safeWidth), dimensions.height);
    }

    // Draw red dashed border around safe area
    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 5]);
    ctx.strokeRect(marginLeft, marginTop, safeWidth, safeHeight);

    // Add label with background for better visibility
    ctx.setLineDash([]);
    ctx.font = 'bold 24px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const labelText = '3:4 Safe Area';
    const textMetrics = ctx.measureText(labelText);
    const textWidth = textMetrics.width;
    const textHeight = 24; // font size
    const padding = 8;

    // Calculate label position (center of background box)
    const labelY = marginTop > 30 ? marginTop - 20 : marginTop + 20;

    // Draw background rectangle
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(
        dimensions.width / 2 - textWidth / 2 - padding,
        labelY - textHeight / 2 - padding,
        textWidth + padding * 2,
        textHeight + padding * 2
    );

    // Draw white text on top (centered in the box)
    ctx.fillStyle = '#ffffff';
    ctx.fillText(labelText, dimensions.width / 2, labelY);

    ctx.restore();
}
