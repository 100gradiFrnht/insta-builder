// Connects renderSlide to the browser: loaded pictures, logos and a canvas of its own for every drawing.
import { ASPECT_RATIOS, logoPath } from '../utils/constants';
import { loadEmojiImage } from '../utils/emoji';
import { getAsset } from '../storage/assets';
import { detectPlatform, renderSlide } from './renderSlide';

const logos = new Map();
const loadImage = (src) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
});

// Text is measured while drawing, so fonts and logos have to be ready first
export const drawingReady = Promise.all([
    ...['400 40px "Helvetica Neue"', '500 40px "Helvetica Neue"', '700 40px "Helvetica Neue"', 'italic 400 40px "Helvetica Neue"',
        'italic 700 40px "Helvetica Neue"', '40px "Singing Sans"', '40px "Singing Sans Swash"', '40px "Singing Sans Alternative"', '400 20px "Inter"'].map(font => document.fonts.load(font)),
    ...['white', 'black'].flatMap(color => Object.keys(ASPECT_RATIOS).map(async size => logos.set(`${color} ${size}`, await loadImage(logoPath(color, size))))),
].map(p => p.catch(err => console.error(err)))); // draw without it rather than not at all

const createCanvas = () => document.createElement('canvas');
export const drawingAssets = {
    image: (id) => getAsset(id)?.image ?? null,
    logo: (color, size) => logos.get(`${color} ${size}`),
    loadEmoji: loadEmojiImage,
    createCanvas,
};
export const platform = detectPlatform(navigator.userAgent);

// One slide on a new canvas, for exporting, copying, thumbnails and publishing
export async function drawSlide(post, slide, options) {
    await drawingReady;
    const canvas = createCanvas();
    Object.assign(canvas, { width: ASPECT_RATIOS[post.size].width, height: ASPECT_RATIOS[post.size].height });
    await renderSlide(canvas.getContext('2d'), post, slide, drawingAssets, { platform, ...options });
    return canvas;
}

export const canvasToBlob = (canvas, type = 'image/png', quality = 1) => new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The picture could not be created'))), type, quality);
});
