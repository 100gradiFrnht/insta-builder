export const LIMITS = { x: 280, bluesky: 300, instagram: 2200 };
export const MAX_IMAGES_PER_POST = 4;
export const MAX_CAROUSEL_SLIDES = 20;
export const X_URL_WEIGHT = 23;

const URL_RE = /https?:\/\/\S+/g;
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const graphemes = (text) => [...segmenter.segment(text)].map(s => s.segment);

// Canvas text uses *italic*, **bold** and ***both***; social posts must contain none of the markers. Paired markers
// are unwrapped (even across lines), then any leftover marker touching text is dropped. A lone " * " is kept.
export const stripMarkdown = (text) => text
    .replace(/(\*{1,3})(?=[^\s*])([\s\S]*?[^\s*])\1(?!\*)/g, '$2')
    .replace(/\*{2,}/g, '')
    .replace(/(?<=\S)\*|\*(?=\S)/g, '')
    .replace(/ {2,}/g, ' ');

// Dotted lists: every non-empty line starts with a coloured dot, cycling through the country's sequence
// (Ukraine: 🔵, 🟡, 🔵 …). Line 1 normally keeps the post's flag instead; with dotFirstLine it gets a dot too
// (and the post then has no flag). Empty lines get nothing and don't advance the sequence.
export const applyListDots = (text, dots, dotFirstLine) => {
    let n = 0;
    return text
        .split('\n')
        .map((line, i) => (!line.trim() || (i === 0 && !dotFirstLine) ? line : `${dots[n++ % dots.length]} ${line}`))
        .join('\n');
};

export const withEmoji = (emoji, text) => (emoji ? `${emoji} ${text}` : text);

// The first mention of each phrase (across all texts, in order) becomes a hashtag. "Eurovision Asia" is its own
// phrase, so plain "Eurovision" never matches inside it ("Junior Eurovision" counts as Eurovision: Junior #Eurovision).
// Rules already satisfied by a typed hashtag are skipped.
const HASHTAG_RULES = [
    { pattern: /(?<![#\w])Eurovision\s+Asia(?!\w)/i, tag: '#EurovisionAsia', existing: /#EurovisionAsia(?!\w)/i },
    { pattern: /(?<![#\w])Eurovision(?!\s+Asia(?!\w))(?!\w)/i, tag: '#Eurovision', existing: /#Eurovision(?!\w)/i },
];

// Replaces the first match outside URLs; returns null when there is none
const replaceOutsideUrls = (text, pattern, replacement) => {
    const parts = text.split(/(https?:\/\/\S+)/);
    for (let i = 0; i < parts.length; i += 2) {
        if (pattern.test(parts[i])) {
            parts[i] = parts[i].replace(pattern, replacement);
            return parts.join('');
        }
    }
    return null;
};

export const hashtagFirstMentions = (texts) => {
    const result = [...texts];
    for (const rule of HASHTAG_RULES) {
        if (result.some(t => rule.existing.test(t))) continue;
        for (let i = 0; i < result.length; i++) {
            const replaced = replaceOutsideUrls(result[i], rule.pattern, rule.tag);
            if (replaced !== null) {
                result[i] = replaced;
                break;
            }
        }
    }
    return result;
};

// X's weighted count: URLs are 23, emoji 2, Latin and common punctuation 1, everything else (e.g. CJK) 2
export const countX = (text) => {
    const urls = text.match(URL_RE) || [];
    let count = urls.length * X_URL_WEIGHT;
    for (const g of graphemes(text.normalize('NFC').replace(URL_RE, ''))) {
        if (EMOJI_RE.test(g)) {
            count += 2;
            continue;
        }
        for (const ch of g) {
            const cp = ch.codePointAt(0);
            const light = cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247);
            count += light ? 1 : 2;
        }
    }
    return count;
};

// Bluesky counts graphemes, so an emoji or flag is 1
export const countBluesky = (text) => graphemes(text).length;

// Instagram counts UTF-16 code units, and each line break as 2
export const countInstagram = (text) => text.length + (text.match(/\n/g) || []).length;

// Finds the link that follows "More:" in a Bluesky post. The visible text is shortened, so the full URL
// comes from the post's link facets (whose offsets are UTF-8 bytes).
export const extractMoreLink = (record) => {
    const text = record?.text || '';
    const idx = text.search(/More:/i);
    if (idx === -1) return '';
    const byteIdx = new TextEncoder().encode(text.slice(0, idx)).length;
    for (const facet of record.facets || []) {
        if (facet.index?.byteStart < byteIdx) continue;
        const link = facet.features?.find(f => f.$type === 'app.bsky.richtext.facet#link');
        if (link?.uri) return link.uri;
    }
    return text.slice(idx).match(/More:\s*(\S+)/i)?.[1] ?? '';
};
