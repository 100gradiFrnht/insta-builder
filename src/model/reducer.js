// All changes to a post. Components dispatch these actions; nothing else changes post data.
import { bannerFromPreset, createSlide, createTextbox, newId } from './post';
import { followEmoji, instagramCaption, threadPosts, withPictures } from './social';
import { MAX_IMAGES_PER_POST } from '../utils/socialPosts';

const updateSlide = (post, slideId, update) => ({ ...post, slides: post.slides.map(s => (s.id === slideId ? update(s) : s)) });
const updateTextbox = (post, id, update) => ({
    ...post, slides: post.slides.map(s => (s.textboxes.some(t => t.id === id) ? { ...s, textboxes: s.textboxes.map(t => (t.id === id ? update(t) : t)) } : s)),
});
const move = (list, from, to) => {
    if (from < 0 || to < 0 || to >= list.length || from === to) return list;
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
};
const setPostChange = (post, key, change) => ({ ...post, social: { ...post.social, posts: { ...post.social.posts, [key]: { ...post.social.posts[key], ...change } } } });

// Gives slides new ids, also inside the social changes that refer to them
const withNewIds = ({ slides, posts }) => {
    const ids = new Map();
    const renew = (id) => ids.set(id, ids.get(id) ?? newId()).get(id);
    return {
        slides: slides.map(s => ({ ...s, id: renew(s.id), textboxes: s.textboxes.map(t => ({ ...t, id: renew(t.id) })) })),
        posts: Object.fromEntries(Object.entries(posts).filter(([key]) => ids.has(key) || slides.some(s => s.id === key)).map(([key, change]) => [renew(key), {
            ...change,
            ...(change.pictures && { pictures: change.pictures.map(p => (p.type === 'slide'
                ? { ...p, id: `slide-${renew(p.slideId)}`, slideId: renew(p.slideId), hidden: p.hidden.map(renew) } : p)) }),
        }])),
    };
};

const actions = {
    replacePost: (post, { post: next }) => next,
    rename: (post, { name }) => ({ ...post, name }),
    setSize: (post, { size }) => ({ ...post, size }),
    setEventLogo: (post, { changes }) => ({ ...post, eventLogo: { ...post.eventLogo, ...changes } }),
    setMoreLink: (post, { link }) => ({ ...post, moreLink: link }),

    addSlide: (post, { after, slide = createSlide() }) => {
        const at = post.slides.findIndex(s => s.id === after) + 1;
        return { ...post, slides: [...post.slides.slice(0, at), slide, ...post.slides.slice(at)] };
    },
    deleteSlide: (post, { slideId }) => (post.slides.length > 1 ? { ...post, slides: post.slides.filter(s => s.id !== slideId) } : post),
    moveSlide: (post, { slideId, by }) => {
        const from = post.slides.findIndex(s => s.id === slideId);
        return { ...post, slides: move(post.slides, from, from + by) };
    },
    // Slides from a project file. The post keeps its own size and event logo.
    appendPost: (post, { post: other }) => {
        const added = withNewIds({ slides: other.slides, posts: other.social.posts });
        return {
            ...post,
            slides: [...post.slides, ...added.slides],
            moreLink: post.moreLink || other.moreLink,
            social: { ...post.social, posts: { ...post.social.posts, ...added.posts } },
            filePresets: [...post.filePresets, ...other.filePresets.filter(p => !post.filePresets.some(q => q.id === p.id))],
        };
    },
    // Fills the open slide with the first imported one and adds the rest after it
    importSlides: (post, { slideId, slides, moreLink, imported }) => {
        const at = post.slides.findIndex(s => s.id === slideId);
        return {
            ...post,
            slides: [...post.slides.slice(0, at), ...slides, ...post.slides.slice(at + 1)],
            moreLink: moreLink || post.moreLink,
            imported: [...post.imported, ...imported],
        };
    },

    setPhoto: (post, { slideId, changes }) => updateSlide(post, slideId, s => ({ ...s, photo: { ...s.photo, ...changes } })),
    setBackground: (post, { slideId, changes }) => updateSlide(post, slideId, s => ({ ...s, background: { ...s.background, ...changes } })),
    useBackgroundEverywhere: (post, { slideId }) => {
        const { background } = post.slides.find(s => s.id === slideId);
        return { ...post, slides: post.slides.map(s => ({ ...s, background: { ...background } })) };
    },
    setLogo: (post, { slideId, logo }) => updateSlide(post, slideId, s => ({ ...s, logo })),

    setBanner: (post, { slideId, changes }) => updateSlide(post, slideId, s => ({ ...s, banner: { ...s.banner, ...changes } })),
    setBannerStyle: (post, { slideId, changes }) => updateSlide(post, slideId, s => ({ ...s, banner: { ...s.banner, style: { ...s.banner.style, ...changes } } })),
    // The emoji goes back to the preset's own
    usePreset: (post, { slideId, preset, dots }) => updateSlide(post, slideId, s => ({ ...s, emoji: null, banner: bannerFromPreset(s.banner, preset, dots) })),
    // A shared preset was edited: slides that use it follow, except where they were changed by hand
    presetChanged: (post, { before, after, dotsBefore, dotsAfter }) => ({
        ...post,
        slides: post.slides.map(s => {
            if (s.banner.preset.id !== after.id) return s;
            const old = bannerFromPreset(s.banner, before, dotsBefore), next = bannerFromPreset(s.banner, after, dotsAfter);
            const pick = (now, was, to) => (now === was ? to : now);
            return { ...s, banner: {
                ...next,
                text: pick(s.banner.text, old.text, next.text),
                style: Object.fromEntries(Object.keys(next.style).map(k => [k, pick(s.banner.style[k], old.style[k], next.style[k])])),
            } };
        }),
    }),

    addTextbox: (post, { slideId }) => updateSlide(post, slideId, s => ({ ...s, textboxes: [...s.textboxes, createTextbox(undefined, s.textboxes.at(-1)?.style)] })),
    setTextbox: (post, { textboxId, changes }) => updateTextbox(post, textboxId, t => ({ ...t, ...changes })),
    deleteTextbox: (post, { slideId, textboxId }) => updateSlide(post, slideId, s => ({ ...s, textboxes: s.textboxes.filter(t => t.id !== textboxId) })),
    moveTextbox: (post, { slideId, from, to }) => updateSlide(post, slideId, s => ({ ...s, textboxes: move(s.textboxes, from, to) })),
    // scope: 'textbox', 'slide' or 'all'
    setTextStyle: (post, { scope, slideId, textboxId, changes }) => ({
        ...post,
        slides: post.slides.map(s => (scope !== 'all' && s.id !== slideId ? s : {
            ...s, textboxes: s.textboxes.map(t => (scope === 'textbox' && t.id !== textboxId ? t : { ...t, style: { ...t.style, ...changes } })),
        })),
    }),
    setTextMargin: (post, { scope, slideId, margin }) => ({ ...post, slides: post.slides.map(s => (scope === 'all' || s.id === slideId ? { ...s, textMargin: margin } : s)) }),

    setEmoji: (post, { slideId, emoji }) => updateSlide(post, slideId, s => ({ ...s, emoji })),
    editPostText: (post, { key, text }) => {
        const { source, slideText } = threadPosts(post).find(p => p.key === key);
        const change = post.social.posts[key];
        // Typing the slide text back is the same as not editing
        if (text === slideText) return setPostChange(post, key, { text: undefined, basedOn: undefined });
        return setPostChange(post, key, { text, basedOn: change?.text === undefined ? source : change.basedOn });
    },
    resetPostText: (post, { key }) => setPostChange(post, key, { text: undefined, basedOn: undefined }),
    setPostRemoved: (post, { key, removed }) => setPostChange(post, key, { removed }),
    editCaption: (post, { text }) => {
        const { source, slideText } = instagramCaption(post);
        return { ...post, social: { ...post.social, caption: text === slideText ? null : { text, basedOn: post.social.caption?.basedOn ?? source } } };
    },
    resetCaption: (post) => ({ ...post, social: { ...post.social, caption: null } }),
    setPictures: (post, { key, pictures }) => withPictures(post, key, pictures),
    useAllSlides: (post, { key }) => {
        const { pictures } = threadPosts(post).find(p => p.key === key);
        const missing = post.slides.filter(s => !pictures.some(p => p.type === 'slide' && p.slideId === s.id))
            .slice(0, MAX_IMAGES_PER_POST - pictures.length)
            .map(s => threadPosts(post).flatMap(p => p.pictures).find(p => p.slideId === s.id) ?? { id: `slide-${s.id}`, type: 'slide', slideId: s.id, photoOnly: false, hidden: [] });
        return withPictures(post, key, [...pictures, ...missing]);
    },
};

export const postReducer = (post, action) => {
    if (!actions[action.type]) throw new Error(`Unknown action: ${action.type}`);
    const next = actions[action.type](post, action);
    return next === post || action.type === 'replacePost' ? next : followEmoji(post, next);
};
