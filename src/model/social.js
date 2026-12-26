// What gets posted, worked out from the slides plus the changes made in "Preview and publish".
//
// social.posts[key] = { text, basedOn, removed, pictures }, all optional. The key is the textbox id, or the slide id for
// a slide that has a picture but no text. Only changes are stored, so everything else keeps following the slides.
import { MAX_IMAGES_PER_POST, applyListDots, hashtagFirstMentions, stripMarkdown, withEmoji } from '../utils/socialPosts';
import { slideEmoji } from './post';

// Posts of one slide, before hashtags and emoji. `source` is the text someone sees in the editor, without formatting.
const slideItems = (slide) => {
    const items = slide.textboxes
        .map(({ id, text, dotted, dotFirstLine }) => {
            const source = stripMarkdown(text).trim();
            const dots = slide.banner.preset.dots;
            return {
                key: id, source,
                text: dotted ? applyListDots(source, dots, dotFirstLine) : source,
                flagless: dotted && dotFirstLine, // line 1 starts with a dot, so no emoji goes in front
            };
        })
        .filter(item => item.source);
    if (items.length) return items;
    return slide.photo.assetId || slide.background.assetId ? [{ key: slide.id, source: '', text: '', flagless: false }] : [];
};

// X and Bluesky get the photo only, unless someone chooses the full slide
export const slidePicture = (slideId) => ({ id: `slide-${slideId}`, type: 'slide', slideId, photoOnly: true, hidden: [] });
// A slide without a photo can only be shown as a full slide
export const isPhotoOnly = (picture, slide) => picture.photoOnly && !!slide.photo.assetId;

// The thread for X and Bluesky. Each post: { key, slideId, text, slideText, edited, stale, removed, pictures }
export function threadPosts(post) {
    const { posts: changes } = post.social;
    const slideIds = new Set(post.slides.map(s => s.id));
    const all = post.slides.map(slide => ({ slide, items: slideItems(slide) }));
    const tagged = hashtagFirstMentions(all.flatMap(({ items }) => items.map(i => i.text)));
    const keys = new Set(all.flatMap(({ items }) => items.map(i => i.key)));
    // A slide's photo goes on its first post, unless someone placed it on another post
    const placed = new Set(Object.entries(changes)
        .filter(([key]) => keys.has(key))
        .flatMap(([, c]) => (c.pictures || []).filter(p => p.type === 'slide').map(p => p.slideId)));

    let n = 0;
    return all.flatMap(({ slide, items }) => items.map((item, i) => {
        const change = changes[item.key] || {};
        const text = tagged[n++];
        const slideText = item.flagless || !text ? text : withEmoji(slideEmoji(slide), text);
        const edited = change.text !== undefined;
        const pictures = change.pictures?.filter(p => p.type !== 'slide' || slideIds.has(p.slideId))
            ?? (i === 0 && slide.photo.assetId && !placed.has(slide.id) ? [slidePicture(slide.id)] : []);
        return {
            key: item.key, slideId: slide.id, source: item.source, slideText,
            text: edited ? change.text : slideText,
            edited, stale: edited && change.basedOn !== item.source,
            removed: !!change.removed, pictures,
        };
    }));
}

const captionSource = (post) => post.slides.flatMap(slideItems).map(i => i.source).filter(Boolean).join('\n\n');

export function instagramCaption(post) {
    const items = post.slides.flatMap(slide => slideItems(slide).map(item => ({ ...item, slide }))).filter(i => i.text);
    const [first, ...rest] = hashtagFirstMentions(items.map(i => i.text));
    const slideText = first === undefined ? '' : [items[0].flagless ? first : withEmoji(slideEmoji(items[0].slide), first), ...rest].join('\n\n');
    const { caption } = post.social;
    return {
        slideText, source: captionSource(post),
        text: caption ? caption.text : slideText,
        edited: !!caption, stale: !!caption && caption.basedOn !== captionSource(post),
    };
}

// What is really sent: removed posts and posts without text and pictures are left out, and the More link comes last
export function postsToSend(post) {
    const posts = threadPosts(post).filter(p => !p.removed && (p.text.trim() || p.pictures.length));
    const link = post.moreLink.trim();
    return link ? [...posts, { key: 'more', text: `More: ${link}`, pictures: [] }] : posts;
}

export const withPictures = (post, key, pictures) => {
    const posts = { ...post.social.posts };
    // A slide is only ever on one post
    const moved = new Set(pictures.filter(p => p.type === 'slide').map(p => p.slideId));
    for (const [other, change] of Object.entries(posts)) {
        if (other !== key && change.pictures) posts[other] = { ...change, pictures: change.pictures.filter(p => p.type !== 'slide' || !moved.has(p.slideId)) };
    }
    posts[key] = { ...posts[key], pictures: pictures.slice(0, MAX_IMAGES_PER_POST) };
    return { ...post, social: { ...post.social, posts } };
};

// When a slide's emoji changes, edited texts that still start with the old one get the new one
export const followEmoji = (before, after) => {
    if (before.slides === after.slides) return after;
    const old = new Map(before.slides.map(s => [s.id, slideEmoji(s)]));
    const replace = (text, slide) => {
        const from = old.get(slide.id), to = slideEmoji(slide);
        return from && from !== to && text.startsWith(from) ? `${to}${text.slice(from.length)}`.trimStart() : text;
    };
    const { social } = after;
    const posts = { ...social.posts };
    for (const slide of after.slides) {
        for (const key of [slide.id, ...slide.textboxes.map(t => t.id)]) {
            if (posts[key]?.text !== undefined) posts[key] = { ...posts[key], text: replace(posts[key].text, slide) };
        }
    }
    const caption = social.caption && { ...social.caption, text: replace(social.caption.text, after.slides[0]) };
    return { ...after, social: { ...social, posts, caption } };
};
