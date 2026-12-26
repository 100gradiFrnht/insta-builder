import { canvasRGBA } from 'stackblur-canvas';

// The blurred picture behind the photo: the photo itself or another picture
export function drawBackground(ctx, dimensions, slide, { createCanvas }) {
    const {
        useBlurBackground, useBaseImageForBlur, baseImage, blurImage, blurIntensity,
        blurImageScale, blurImagePosition, blurImageRotation,
    } = slide;
    if (!useBlurBackground) return;

    const blurSourceImage = useBaseImageForBlur ? baseImage : blurImage;

    if (blurSourceImage) {
        const centerX = dimensions.width / 2;
        const centerY = dimensions.height / 2;
        const blurImgX = blurImagePosition.x;
        const blurImgY = blurImagePosition.y;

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
        tempCtx.translate(centerX + blurImgX, centerY + blurImgY);
        tempCtx.rotate((blurImageRotation * Math.PI) / 180);
        tempCtx.scale(blurImageScale, blurImageScale);
        tempCtx.drawImage(blurSourceImage, -blurDrawWidth / 2, -blurDrawHeight / 2, blurDrawWidth, blurDrawHeight);
        tempCtx.restore();
        canvasRGBA(tempCanvas, 0, 0, dimensions.width, dimensions.height, blurIntensity);
        ctx.drawImage(tempCanvas, 0, 0);
    }
}
