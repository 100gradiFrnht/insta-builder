import { canvasRGBA } from 'stackblur-canvas';

// Blurring takes longer than everything else together, so the last results are kept: moving the photo in front of a
// background or typing doesn't blur it again
const blurred = new Map();
const KEEP = 3;

// Behind the photo: a plain color, or a blurred picture, which is the photo itself or another one
export function drawBackground(ctx, dimensions, slide, { image, createCanvas }) {
    const { on, source, assetId, color, blur, zoom, x, y, rotation } = slide.background;
    if (!on) return;
    if (source === 'color') {
        ctx.save();
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, dimensions.width, dimensions.height);
        ctx.restore();
        return;
    }
    // Until another picture is chosen, the photo is used
    const sourceId = source === 'picture' && assetId ? assetId : slide.photo.assetId;
    const blurSourceImage = image(sourceId);
    const key = [sourceId, blur, zoom, x, y, rotation, dimensions.width, dimensions.height].join();
    if (blurred.has(key)) {
        ctx.drawImage(blurred.get(key), 0, 0);
        return;
    }

    if (blurSourceImage) {
        const centerX = dimensions.width / 2;
        const centerY = dimensions.height / 2;

        const blurImgAspect = blurSourceImage.width / blurSourceImage.height;
        const canvasAspect = dimensions.width / dimensions.height;
        let blurDrawWidth = dimensions.width;
        let blurDrawHeight = dimensions.height;
        if (blurImgAspect > canvasAspect) {
            blurDrawWidth = dimensions.height * blurImgAspect;
            blurDrawHeight = dimensions.height;
        } else {
            blurDrawWidth = dimensions.width;
            blurDrawHeight = dimensions.width / blurImgAspect;
        }

        const tempCanvas = createCanvas();
        tempCanvas.width = dimensions.width;
        tempCanvas.height = dimensions.height;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.save();
        tempCtx.translate(centerX + x, centerY + y);
        tempCtx.rotate((rotation * Math.PI) / 180);
        tempCtx.scale(zoom, zoom);
        tempCtx.drawImage(blurSourceImage, -blurDrawWidth / 2, -blurDrawHeight / 2, blurDrawWidth, blurDrawHeight);
        tempCtx.restore();
        canvasRGBA(tempCanvas, 0, 0, dimensions.width, dimensions.height, blur);
        ctx.drawImage(tempCanvas, 0, 0);
        blurred.set(key, tempCanvas);
        if (blurred.size > KEEP) blurred.delete(blurred.keys().next().value);
    }
}
