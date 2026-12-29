import { describe, expect, test } from 'vitest';
import { createHistory, historyReducer } from '../../src/model/history';
import { createPost, createSlide, createTextbox, isUntouched } from '../../src/model/post';
import { readPost } from '../../src/storage/projectFile';
import { postReducer } from '../../src/model/reducer';
import { instagramCaption, isPhotoOnly, postsToSend, threadPosts } from '../../src/model/social';

const preset = (id, emoji) => ({ id, name: id, emoji, dots: ['🔵', '🟡'] });
const slide = (texts, more = {}) => {
    const s = createSlide({ textboxes: texts.map(t => createTextbox(t)), ...more });
    return more.emojiOf ? { ...s, banner: { ...s.banner, preset: preset('x', more.emojiOf) } } : s;
};
const photoSlide = (...args) => {
    const s = slide(...args);
    return { ...s, photo: { ...s.photo, assetId: 'photo' } };
};
const post = (...slides) => createPost({ slides });
const run = (start, ...actions) => actions.reduce(postReducer, start);
const texts = (p) => threadPosts(p).map(x => x.text);
const onSlides = (p) => threadPosts(p).map(x => x.pictures.map(pic => p.slides.findIndex(s => s.id === pic.slideId) + 1));

describe('thread', () => {
    test('one post per textbox with the slide emoji, one hashtag, and each photo on the first post of its slide', () => {
        const p = post(photoSlide(['Eurovision *news*', 'More Eurovision'], { emojiOf: '🇸🇪' }), photoSlide(['Third'], { emoji: '🎤' }));
        expect(texts(p)).toEqual(['🇸🇪 #Eurovision news', '🇸🇪 More Eurovision', '🎤 Third']);
        expect(onSlides(p)).toEqual([[1], [], [2]]);
    });
    test('a slide with a photo but no text still makes a post; one with neither does not', () => {
        const s = slide([' ']);
        s.photo.assetId = 'photo';
        expect(threadPosts(post(s, slide([''])))).toMatchObject([{ key: s.id, text: '' }]);
    });
    test('a dot on line 1 replaces the emoji', () => {
        const s = slide(['A\nB', 'C\nD'], { emojiOf: '🇺🇦' });
        s.textboxes = s.textboxes.map((t, i) => ({ ...t, dotted: true, dotFirstLine: i === 0 }));
        expect(texts(post(s))).toEqual(['🔵 A\n🟡 B', '🇺🇦 C\n🔵 D']);
        expect(instagramCaption(post(s)).text).toBe('🔵 A\n🟡 B\n\nC\n🔵 D');
    });
    test('the More link comes last, and removed or empty posts are not sent', () => {
        const p = run(post(slide(['One', 'Two'])), { type: 'setMoreLink', link: ' https://a.com ' });
        const [one] = threadPosts(p);
        expect(postsToSend(p).map(x => x.text)).toEqual(['One', 'Two', 'More: https://a.com']);
        expect(postsToSend(run(p, { type: 'setPostRemoved', key: one.key, removed: true })).map(x => x.text)).toEqual(['Two', 'More: https://a.com']);
        expect(postsToSend(run(p, { type: 'editPostText', key: threadPosts(p)[1].key, text: ' ' })).map(x => x.text)).toEqual(['One', 'More: https://a.com']);
    });
});

describe('edited texts', () => {
    const start = post(slide(['Eurovision starts'], { emojiOf: '🇸🇪' }));
    const key = start.slides[0].textboxes[0].id;
    const edited = run(start, { type: 'editPostText', key, text: '🇸🇪 Eurovision, my way' });

    test('are sent exactly as written and never change the slide', () => {
        expect(threadPosts(edited)[0]).toMatchObject({ text: '🇸🇪 Eurovision, my way', edited: true, stale: false });
        expect(edited.slides).toEqual(start.slides);
        expect(texts(run(edited, { type: 'resetPostText', key }))).toEqual(['🇸🇪 #Eurovision starts']);
    });
    test('typing the slide text back is not an edit', () => {
        expect(threadPosts(run(edited, { type: 'editPostText', key, text: '🇸🇪 #Eurovision starts' }))[0].edited).toBe(false);
    });
    test('are kept when the slide text changes, and say so', () => {
        const changed = run(edited, { type: 'setTextbox', textboxId: key, changes: { text: 'New slide text' } });
        expect(threadPosts(changed)[0]).toMatchObject({ text: '🇸🇪 Eurovision, my way', stale: true });
        // Editing again does not hide the warning; formatting alone does not cause it
        expect(threadPosts(run(changed, { type: 'editPostText', key, text: 'More' }))[0].stale).toBe(true);
        expect(threadPosts(run(edited, { type: 'setTextbox', textboxId: key, changes: { text: '**Eurovision** starts', dotted: true } }))[0].stale).toBe(false);
    });
    test('get the new emoji only when they still start with the old one', () => {
        const emoji = { type: 'setEmoji', slideId: start.slides[0].id, emoji: '🎤' };
        expect(threadPosts(run(edited, emoji))[0]).toMatchObject({ text: '🎤 Eurovision, my way', stale: false });
        const without = run(edited, { type: 'editPostText', key, text: 'No emoji here' }, emoji);
        expect(texts(without)).toEqual(['No emoji here']);
        const viaPreset = run(edited, { type: 'usePreset', slideId: start.slides[0].id, dots: [], preset: { id: 'ua', name: 'Ukraine', match: '🇺🇦', text: '', letterSpacing: 0, align: 'left', bgColor: '#000000' } });
        expect(texts(viaPreset)).toEqual(['🇺🇦 Eurovision, my way']);
    });
    test('the caption works the same way', () => {
        const p = run(post(slide(['A'], { emojiOf: '🇸🇪' }), slide(['B'])), { type: 'editCaption', text: '🇸🇪 Mine' });
        expect(instagramCaption(p)).toMatchObject({ text: '🇸🇪 Mine', edited: true, stale: false, slideText: '🇸🇪 A\n\nB' });
        expect(instagramCaption(run(p, { type: 'setEmoji', slideId: p.slides[0].id, emoji: '🎤' })).text).toBe('🎤 Mine');
        expect(instagramCaption(run(p, { type: 'deleteSlide', slideId: p.slides[1].id })).stale).toBe(true);
        expect(instagramCaption(run(p, { type: 'resetCaption' })).edited).toBe(false);
    });
});

describe('pictures', () => {
    const p = post(photoSlide(['A1', 'A2']), photoSlide(['B']), photoSlide(['C']));
    test('are the photo only by default, and a slide without a photo has none', () => {
        const mixed = post(photoSlide(['A']), slide(['B']));
        const [a, b] = threadPosts(mixed);
        expect(a.pictures).toMatchObject([{ type: 'slide', photoOnly: true }]);
        expect(isPhotoOnly(a.pictures[0], mixed.slides[0])).toBe(true);
        expect(b.pictures).toEqual([]);
        // Someone can still add that slide; it is then drawn as a full slide
        const added = threadPosts(run(mixed, { type: 'useAllSlides', key: b.key }))[1].pictures.find(x => x.slideId === mixed.slides[1].id);
        expect(isPhotoOnly(added, mixed.slides[1])).toBe(false);
    });
    const [a1, a2, b] = threadPosts(p).map(x => x.key);
    test('a slide moved to another post leaves its own', () => {
        const moved = run(p, { type: 'setPictures', key: a1, pictures: [...threadPosts(p)[0].pictures, ...threadPosts(p)[2].pictures] });
        expect(onSlides(moved)).toEqual([[1, 2], [], [], [3]]);
        const again = run(moved, { type: 'setPictures', key: a2, pictures: threadPosts(p)[2].pictures });
        expect(onSlides(again)).toEqual([[1], [2], [], [3]]);
    });
    test('"Use all slides" adds the slides in order until the post is full', () => {
        expect(onSlides(run(p, { type: 'useAllSlides', key: a1 }))).toEqual([[1, 2, 3], [], [], []]);
        const six = post(...Array.from({ length: 6 }, (_, i) => photoSlide([`${i}`])));
        expect(onSlides(run(six, { type: 'useAllSlides', key: threadPosts(six)[2].key }))).toEqual([[], [], [3, 1, 2, 4], [], [5], [6]]);
    });
    test('reordering slides keeps pictures and removed posts with their text', () => {
        const chosen = run(p, { type: 'setPostRemoved', key: b, removed: true }, { type: 'setPictures', key: a2, pictures: threadPosts(p)[3].pictures });
        const reordered = run(chosen, { type: 'moveSlide', slideId: p.slides[2].id, by: -2 });
        expect(threadPosts(reordered).map(x => [x.source, x.removed, x.pictures.length])).toEqual([['C', false, 0], ['A1', false, 1], ['A2', false, 1], ['B', true, 1]]);
    });
    test('pictures of deleted slides disappear', () => {
        const all = run(p, { type: 'useAllSlides', key: a1 }, { type: 'deleteSlide', slideId: p.slides[1].id });
        expect(onSlides(all)).toEqual([[1, 2], [], []]);
    });
});

describe('slides and styles', () => {
    test('text style applies to one textbox, one slide or all slides', () => {
        const p = post(slide(['A', 'B']), slide(['C']));
        const sizes = (scope) => run(p, { type: 'setTextStyle', scope, slideId: p.slides[0].id, textboxId: p.slides[0].textboxes[1].id, changes: { fontSize: 50 } })
            .slides.map(s => s.textboxes.map(t => t.style.fontSize));
        expect(sizes('textbox')).toEqual([[40, 50], [40]]);
        expect(sizes('slide')).toEqual([[50, 50], [40]]);
        expect(sizes('all')).toEqual([[50, 50], [50]]);
    });
    test('a preset edited by the team updates slides, except where they were changed by hand', () => {
        const before = { id: 'se', name: 'Sweden', match: '🇸🇪', text: 'Sweden', letterSpacing: 0, align: 'left', bgColor: '#111111' };
        const after = { ...before, text: 'SWEDEN!', bgColor: '#222222' };
        const p = post(slide(['A']));
        const slideId = p.slides[0].id;
        const next = run(p, { type: 'usePreset', slideId, preset: before, dots: ['🔵'] }, { type: 'setBanner', slideId, changes: { text: 'My text' } },
            { type: 'presetChanged', before, after, dotsBefore: ['🔵'], dotsAfter: ['🔵', '🟡'] });
        expect(next.slides[0].banner).toMatchObject({ text: 'My text', style: { color: '#222222' }, preset: { dots: ['🔵', '🟡'] } });
    });
    test('added project slides keep the size and logo of the open post, also when the same file is added twice', () => {
        const mine = createPost({ size: '1:1' });
        const theirs = run(post(photoSlide(['X'])), { type: 'setSize', size: '9:16' });
        const withEdit = run(theirs, { type: 'editPostText', key: theirs.slides[0].textboxes[0].id, text: 'Edited' });
        const both = run(mine, { type: 'appendPost', post: withEdit }, { type: 'appendPost', post: withEdit });
        expect(both.size).toBe('1:1');
        expect(texts(both).slice(1)).toEqual(['Edited', 'Edited']);
        expect(new Set(both.slides.map(s => s.id)).size).toBe(3);
        expect(onSlides(both)).toEqual([[], [2], [3]]);
    });
});

describe('undo', () => {
    const p = createPost();
    const rename = (name, now, group) => ({ type: 'rename', name, now, group });
    const names = (...actions) => actions.reduce(historyReducer, createHistory(p));
    test('groups quick typing into one step', () => {
        const s = names(rename('a', 1000, 'name'), rename('ab', 1300, 'name'), rename('abc', 1600, 'name'), rename('abcd', 9000, 'name'));
        expect(historyReducer(s, { type: 'undo' }).post.name).toBe('abc');
        const twice = [{ type: 'undo' }, { type: 'undo' }].reduce(historyReducer, s);
        expect(twice.post.name).toBe(p.name);
        expect([{ type: 'redo' }, { type: 'redo' }].reduce(historyReducer, twice).post.name).toBe('abcd');
    });
    test('a new change after undo drops redo, and changes by teammates are not steps', () => {
        const s = [{ type: 'undo' }, rename('new', 5)].reduce(historyReducer, names(rename('old', 1)));
        expect(s.future).toEqual([]);
        expect(names({ ...rename('silent', 1), silent: true }).past).toEqual([]);
    });
});

test('an untouched post is recognised', () => {
    expect(isUntouched(createPost())).toBe(true);
    expect(isUntouched(readPost(JSON.parse(JSON.stringify(createPost())), () => false))).toBe(true); // a reopened draft
    expect(isUntouched(run(createPost(), { type: 'setMoreLink', link: 'x' }))).toBe(false);
});

test('a plain background color survives saving, and a broken one becomes the photo', () => {
    const reopen = (background) => readPost(JSON.parse(JSON.stringify(post(createSlide({ background: { ...createSlide().background, ...background } })))), () => false).slides[0].background;
    expect(reopen({ on: true, source: 'color', color: '#b16cab' })).toMatchObject({ on: true, source: 'color', color: '#b16cab' });
    expect(reopen({ on: true, source: 'color', color: 'red' })).toMatchObject({ on: true, source: 'photo', color: null });
});
