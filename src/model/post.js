// The whole post as plain data that can be saved as JSON. Pictures are referenced by asset id (storage/assets.js) and
// positions are in canvas units, so a post looks the same in every window.

export const POST_VERSION = 1;
export const UNTITLED = 'Untitled post';

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

export const DEFAULT_TEXT_STYLE = {
    fontFamily: 'Helvetica Neue', fontSize: 40, fontWeight: 'normal', fontStyle: 'normal',
    align: 'left', color: '#ffffff', textCase: 'default',
};

export const DEFAULT_BANNER_STYLE = {
    color: '#000f85', opacity: 0.6, letterSpacing: 0, fontFamily: 'Helvetica Neue', fontSize: 40,
    fontWeight: 'bold', fontStyle: 'normal', align: 'left', textCase: 'uppercase',
};

const PLACEMENT = { zoom: 1, x: 0, y: 0, rotation: 0 };

export const createTextbox = (text = 'Your text here', style = {}) => ({
    id: newId(), text, dotted: false, dotFirstLine: false, style: { ...DEFAULT_TEXT_STYLE, ...style },
});

export const createSlide = (more = {}) => ({
    id: newId(),
    photo: { assetId: null, ...PLACEMENT, credit: '' },
    // `source`: 'photo' and 'picture' are blurred, 'color' is plain
    background: { on: false, source: 'photo', assetId: null, color: null, blur: 50, ...PLACEMENT },
    logo: 'white',
    // `preset` is a copy of what the slide needs from its banner preset, so it survives the preset's deletion
    banner: { on: true, preset: { id: 'custom', name: 'Custom', emoji: '', dots: ['🔵'] }, text: 'Custom', style: { ...DEFAULT_BANNER_STYLE } },
    textMargin: 20,
    textboxes: [createTextbox()], // from top to bottom
    emoji: null, // starts the slide's posts: null uses the banner preset's emoji, '' means none
    ...more,
});

export const createPost = (more = {}) => ({
    version: POST_VERSION,
    name: UNTITLED,
    size: '4:5',
    eventLogo: { on: false, logoId: null, name: '', assetId: null, scale: 1 },
    moreLink: '',
    slides: [createSlide()],
    // Changes made in "Preview and publish". See model/social.js
    social: { posts: {}, caption: null },
    filePresets: [], // presets that came with an opened project file
    imported: [], // pictures found by a Bluesky import that were not used: { url, thumb }
    ...more,
});

export const slideEmoji = (slide) => slide.emoji ?? slide.banner.preset.emoji;

// What a slide takes over when a banner preset is picked
export const bannerFromPreset = (banner, preset, dots) => ({
    ...banner,
    preset: { id: preset.id, name: preset.name, emoji: preset.match, dots },
    text: preset.text,
    style: { ...banner.style, letterSpacing: preset.letterSpacing, align: preset.align, color: preset.bgColor },
});

// Nothing worth saving: a post nobody has touched, ignoring the event logo that a new post keeps
export const isUntouched = (post) => {
    // A reopened draft has the same fields in a different order, so the order must not matter
    const sorted = (key, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
    const plain = (p) => JSON.stringify({ ...p, eventLogo: null, slides: p.slides.map(s => ({ ...s, id: 0, textboxes: s.textboxes.map(t => ({ ...t, id: 0 })) })) }, sorted);
    return plain(post) === plain(createPost());
};

export const assetIds = (post) => new Set([
    post.eventLogo.assetId,
    ...post.slides.flatMap(s => [s.photo.assetId, s.background.assetId]),
    ...Object.values(post.social.posts).flatMap(p => (p.pictures || []).map(pic => pic.assetId)),
].filter(Boolean));
