// Event logos: the built-in one, reading files people add, and guessing names, groups and flags
import { WORKER_URL } from '../config';
import { DEFAULT_BANNER_PRESETS } from './bannerPresets';

export const NATIONAL_FINALS = 'National finals';
export const LOGO_GROUPS = ['Eurovision', NATIONAL_FINALS, 'Other'];

const BUILT_IN = 'built-in:';
// Shown until the team saves its own list
export const DEFAULT_LOGOS = [{
    id: 'eurovision-2027', name: 'Eurovision 2027', group: 'Eurovision', flag: '', scale: 1,
    file: { id: `${BUILT_IN}eurovision-2027.png`, name: 'ESC_2027_Burgas_White.svg', addedAt: '2026-12-26' },
}];
export const logoUrl = ({ file }) => (file.id.startsWith(BUILT_IN) ? `${import.meta.env.BASE_URL}logos/${file.id.slice(BUILT_IN.length)}` : `${WORKER_URL}/logos/files/${file.id}`);

export const COUNTRIES = DEFAULT_BANNER_PRESETS
    .filter(p => /^\p{Regional_Indicator}{2}$/u.test(p.match))
    .map(p => ({ flag: p.match, name: p.name.replace(/^\P{L}+/u, '') }))
    .sort((a, b) => a.name.localeCompare(b.name));
export const countryName = (flag) => COUNTRIES.find(c => c.flag === flag)?.name ?? '';

const FINALS = {
    '🇩🇰': /dansk|dmgp/, '🇳🇴': /melodi grand prix|\bmgp\b/, '🇸🇪': /melodifestivalen|\bmello\b/, '🇮🇹': /sanremo/, '🇺🇦': /vidbir/, '🇪🇸': /benidorm/, '🇫🇮': /\bumk\b|uuden musiikin/,
    '🇮🇸': /songvakeppnin/, '🇪🇪': /eesti laul/, '🇱🇻': /supernova/, '🇱🇹': /eurovizij/, '🇭🇷': /\bdora\b/, '🇷🇸': /pesma za|\bpze\b/, '🇸🇮': /\bema\b/, '🇲🇪': /montesong/,
    '🇦🇱': /kenges|\bfik\b/, '🇵🇹': /festival da cancao|\bfdc\b/, '🇲🇹': /\bmesc\b/, '🇲🇩': /etapa nationala/, '🇷🇴': /selectia/,
};
export const guessFlag = (name) => {
    const plain = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    return Object.keys(FINALS).find(flag => FINALS[flag].test(plain))
        ?? COUNTRIES.find(c => plain.includes(c.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')))?.flag ?? '';
};
export const guessName = (fileName) => fileName.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ')
    .replace(/\b(white|black|blue|colou?r|logo|rgb|cmyk|final|transparent|copy)\b/gi, '').replace(/\bESC\b/, 'Eurovision').replace(/\s+/g, ' ').trim() || 'New logo';
export const guessGroup = (name) => (guessFlag(name) ? NATIONAL_FINALS : /eurovision|\besc\b/i.test(name) ? 'Eurovision' : 'Other');

const LONGEST_SIDE = 1400; // sharp at the largest size on a 1920 px slide

const load = async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
};

// SVGs may have no size of their own, so they get one from their viewBox. They are only ever used as an image, where
// scripts don't run, and leave this function as a PNG.
const svgToImage = async (file) => {
    const svg = new DOMParser().parseFromString(await file.text(), 'image/svg+xml').documentElement;
    const [, , w, h] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
    const width = w || parseFloat(svg.getAttribute('width')) || 300, height = h || parseFloat(svg.getAttribute('height')) || 150;
    if (!w) svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const scale = LONGEST_SIDE / Math.max(width, height);
    svg.setAttribute('width', width * scale);
    svg.setAttribute('height', height * scale);
    return load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`);
};

// Turns an SVG, PNG or WebP into a PNG without empty edges: { blob, solid }. `solid` means it has no see-through
// background and will show as a box.
export async function readLogoFile(file) {
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
    if (!isSvg && !['image/png', 'image/webp'].includes(file.type)) throw new Error(`“${file.name}” isn’t an SVG, PNG or WebP`);
    let image;
    try {
        if (isSvg) image = await svgToImage(file);
        else {
            const url = URL.createObjectURL(file);
            image = await load(url).finally(() => URL.revokeObjectURL(url));
        }
    } catch {
        throw new Error(`“${file.name}” can’t be opened`);
    }
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(image.naturalWidth * scale)), height: Math.max(1, Math.round(image.naturalHeight * scale)) });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    const alpha = (x, y) => data[(y * width + x) * 4 + 3];
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!alpha(x, y)) continue;
            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
    }
    if (right < 0) throw new Error(`“${file.name}” is empty`);
    const solid = [[left, top], [right, top], [left, bottom], [right, bottom]].every(([x, y]) => alpha(x, y) > 250);
    const trimmed = Object.assign(document.createElement('canvas'), { width: right - left + 1, height: bottom - top + 1 });
    trimmed.getContext('2d').drawImage(canvas, -left, -top);
    return { solid, blob: await new Promise((resolve, reject) => { trimmed.toBlob(b => (b ? resolve(b) : reject(new Error('Could not convert the logo'))), 'image/png'); }) };
}
