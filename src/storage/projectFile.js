// A post with its pictures in one .json file, to continue later or on another computer.
import { ASPECT_RATIOS, FONTS } from '../utils/constants';
import { DOT_EMOJIS, sanitizePreset } from '../utils/bannerPresets';
import { DEFAULT_BANNER_STYLE, DEFAULT_TEXT_STYLE, POST_VERSION, assetIds, createPost, createSlide, createTextbox, newId } from '../model/post';
import { addAsset, getAsset } from './assets';

const TYPE = 'escdiscord-project';

export class ProjectFileError extends Error {
    constructor(title, message, kind = 'broken') {
        super(message);
        this.title = title;
        this.kind = kind;
    }
}
const broken = () => new ProjectFileError('This file can’t be opened', 'It’s damaged or wasn’t saved from this editor. Your current post hasn’t changed.');

const toBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});
const fromBase64 = (data, type) => new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type });

export const projectFileName = (name) => `${name.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'post'}.json`;

// `presets` is the team's list; only the ones this post uses go into the file
export async function createProjectFile(post, presets) {
    const used = new Set(post.slides.map(s => s.banner.preset.id));
    const assets = {};
    for (const id of assetIds(post)) {
        const { blob, name } = getAsset(id);
        assets[id] = { name, type: blob.type, data: await toBase64(blob) };
    }
    const filePresets = [...presets, ...post.filePresets].filter((p, i, all) => used.has(p.id) && all.findIndex(q => q.id === p.id) === i);
    return new Blob([JSON.stringify({ type: TYPE, version: POST_VERSION, savedAt: new Date().toISOString(), post: { ...post, filePresets }, assets })], { type: 'application/json' });
}

// Everything below rebuilds the post field by field, so a file edited by hand can never break the editor
const text = (v, fallback = '') => (typeof v === 'string' ? v : fallback);
const number = (v, fallback, min = -Infinity, max = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const oneOf = (v, options, fallback = options[0]) => (options.includes(v) ? v : fallback);
const list = (v) => (Array.isArray(v) ? v : []);
const color = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

const fontStyle = (v, d) => ({
    color: color(v.color, d.color),
    fontFamily: oneOf(v.fontFamily, FONTS),
    fontSize: number(v.fontSize, d.fontSize, 1, 400),
    fontWeight: oneOf(v.fontWeight, ['normal', 'bold', '500'], d.fontWeight),
    fontStyle: oneOf(v.fontStyle, ['normal', 'italic']),
    textCase: oneOf(v.textCase, ['default', 'uppercase', 'lowercase', 'titlecase', 'sentencecase'], d.textCase),
});
const placement = (v) => ({ zoom: number(v.zoom, 1, 0.1, 3), x: number(v.x, 0, -5000, 5000), y: number(v.y, 0, -5000, 5000), rotation: number(v.rotation, 0, -360, 360) });

export function readPost(raw, hasAsset) {
    const p = object(raw);
    if (!list(p.slides).length) throw broken();
    const asset = (id) => (typeof id === 'string' && hasAsset(id) ? id : null);
    const slides = p.slides.map(object).map(s => {
        const photo = object(s.photo), background = object(s.background), banner = object(s.banner), style = object(banner.style), preset = object(banner.preset);
        return createSlide({
            id: text(s.id) || newId(),
            photo: { assetId: asset(photo.assetId), ...placement(photo), credit: text(photo.credit) },
            background: { on: !!background.on, source: oneOf(background.source, ['photo', 'picture', ...(color(background.color) ? ['color'] : [])]), assetId: asset(background.assetId), color: color(background.color, null), blur: number(background.blur, 50, 0, 250), ...placement(background) },
            logo: oneOf(s.logo, ['white', 'black', 'off']),
            banner: {
                on: banner.on !== false,
                preset: { id: text(preset.id, 'custom'), name: text(preset.name, 'Custom'), emoji: text(preset.emoji), dots: list(preset.dots).filter(d => DOT_EMOJIS.includes(d)).concat('🔵').slice(0, Math.max(1, list(preset.dots).length)) },
                text: text(banner.text),
                style: {
                    ...fontStyle(style, DEFAULT_BANNER_STYLE), opacity: number(style.opacity, 0.6, 0, 1),
                    letterSpacing: number(style.letterSpacing, 0, -1, 5), align: oneOf(style.align, ['left', 'center', 'right']),
                },
            },
            textMargin: number(s.textMargin, 20, 0, 500),
            textboxes: list(s.textboxes).map(object).map(t => ({
                ...createTextbox(text(t.text)), id: text(t.id) || newId(), dotted: !!t.dotted, dotFirstLine: !!t.dotFirstLine,
                style: { ...fontStyle(object(t.style), DEFAULT_TEXT_STYLE), align: oneOf(object(t.style).align, ['left', 'center', 'right', 'justify']) },
            })),
            emoji: typeof s.emoji === 'string' ? s.emoji : null,
        });
    });
    const logo = object(p.eventLogo), social = object(p.social), caption = object(social.caption);
    const pictures = (v) => list(v).map(object).flatMap(pic => {
        if (pic.type === 'slide') return slides.some(s => s.id === pic.slideId) ? [{ id: `slide-${pic.slideId}`, type: 'slide', slideId: pic.slideId, photoOnly: !!pic.photoOnly, hidden: list(pic.hidden).filter(h => typeof h === 'string') }] : [];
        return asset(pic.assetId) ? [{ id: text(pic.id) || newId(), type: 'asset', assetId: pic.assetId }] : [];
    });
    return createPost({
        name: text(p.name).trim() || createPost().name,
        size: oneOf(p.size, Object.keys(ASPECT_RATIOS)),
        eventLogo: { on: !!logo.on && !!asset(logo.assetId), logoId: typeof logo.logoId === 'string' ? logo.logoId : null, name: text(logo.name), assetId: asset(logo.assetId), scale: number(logo.scale, 1, 0.5, 1.5) },
        moreLink: text(p.moreLink),
        slides,
        social: {
            posts: Object.fromEntries(Object.entries(object(social.posts)).map(([key, v]) => [key, {
                ...(typeof v?.text === 'string' && { text: v.text, basedOn: text(v.basedOn) }),
                ...(v?.removed && { removed: true }),
                ...(Array.isArray(v?.pictures) && { pictures: pictures(v.pictures).slice(0, 4) }),
            }])),
            caption: typeof caption.text === 'string' ? { text: caption.text, basedOn: text(caption.basedOn) } : null,
        },
        filePresets: list(p.filePresets).filter(x => x?.id).map(sanitizePreset),
        imported: list(p.imported).map(object).filter(i => /^https:/.test(i.url) && /^https:/.test(i.thumb)).map(({ url, thumb }) => ({ url, thumb })),
    });
}

// Returns { post, savedAt }. Its pictures are added to the asset store, but the open post is not touched.
export async function openProjectFile(file) {
    let data;
    try {
        data = JSON.parse(await file.text());
    } catch {
        throw broken();
    }
    if (Array.isArray(data) && data.length && data.every(p => p?.id && 'bgColor' in p)) {
        throw new ProjectFileError('This is a banner presets file', 'Import it from Banner presets instead. Your current post hasn’t changed.', 'presets');
    }
    if (data?.type !== TYPE || typeof data.version !== 'number') throw broken();
    if (data.version > POST_VERSION) {
        throw new ProjectFileError('This file is from a newer version', 'Refresh this page to get the latest editor, then open the file again. Your current post hasn’t changed.', 'newer');
    }
    // New ids, so a file can never replace a picture that is already in use
    const ids = {};
    try {
        for (const [id, asset] of Object.entries(object(data.assets))) {
            ids[id] = (await addAsset(fromBase64(asset.data, asset.type), text(asset.name, 'photo.jpg'))).id;
        }
        const renamed = JSON.parse(JSON.stringify(data.post), (key, value) => (key === 'assetId' && typeof value === 'string' ? ids[value] ?? null : value));
        if (JSON.stringify(data.post).match(/"assetId":"([^"]+)"/g)?.some(m => !ids[m.slice(11, -1)])) throw broken();
        return { post: readPost(renamed, (id) => !!getAsset(id)), savedAt: new Date(data.savedAt) };
    } catch {
        throw broken();
    }
}
