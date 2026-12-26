import { describe, expect, test } from 'vitest';
import {
    applyListDots, buildCaption, buildThreadPosts, collectImageLibrary, countBluesky, countInstagram, countX,
    extractMoreLink, hashtagFirstMentions, slideParagraphs, stripMarkdown,
} from '../../src/utils/socialPosts';

// Textboxes are given in reading order; the app stores them from the bottom up
const slide = (boxes, more) => ({
    baseImage: null,
    textElements: boxes.map(b => (typeof b === 'string' ? { text: b } : b)).reverse(),
    ...more,
});
const photo = (src) => ({ baseImage: { src } });

describe('counting', () => {
    test('X counts links as 23, emoji as 2 and Chinese characters as 2', () => {
        expect(countX('hello')).toBe(5);
        expect(countX('https://eurovoix.com/a/very/long/address/that/goes/on')).toBe(23);
        expect(countX('🇸🇪')).toBe(2);
        expect(countX('👩‍🎤')).toBe(2);
        expect(countX('日本')).toBe(4);
        expect(countX('🇸🇪 See https://eurovoix.com/x now')).toBe(2 + 5 + 23 + 4);
    });
    test('X counts accented letters as 1 however they are typed', () => {
        expect(countX('é')).toBe(1);
        expect(countX('e\u0301')).toBe(1);
    });
    test('Bluesky counts what you see as one character as 1', () => {
        expect(countBluesky('🇸🇪 hi')).toBe(4);
        expect(countBluesky('👩‍🎤')).toBe(1);
    });
    test('Instagram counts emoji by their length and line breaks as 2', () => {
        expect(countInstagram('ab\ncd')).toBe(6);
        expect(countInstagram('🎤')).toBe(2);
        expect(countInstagram('🇸🇪')).toBe(4);
    });
});

describe('markdown', () => {
    test.each([
        ['**bold** and *it* and ***both***', 'bold and it and both'],
        ['one **bold\ntwo** end', 'one bold\ntwo end'],
        ['**unclosed', 'unclosed'],
        ['5 * 3 = 15', '5 * 3 = 15'],
        ['****', ''],
        ['a_b __c__', 'a_b __c__'],
    ])('%j becomes %j', (input, output) => expect(stripMarkdown(input)).toBe(output));
});

describe('hashtags', () => {
    test('only the first mention, across all texts', () => {
        expect(hashtagFirstMentions(['Eurovision 2027', 'More Eurovision'])).toEqual(['#Eurovision 2027', 'More Eurovision']);
    });
    test('Eurovision Asia is separate; Junior Eurovision counts as Eurovision', () => {
        expect(hashtagFirstMentions(['Eurovision Asia', 'Eurovision'])).toEqual(['#EurovisionAsia', '#Eurovision']);
        expect(hashtagFirstMentions(['Junior Eurovision', 'Eurovision'])).toEqual(['Junior #Eurovision', 'Eurovision']);
    });
    test('leaves links, longer words and typed hashtags alone', () => {
        expect(hashtagFirstMentions(['https://a.com/eurovision-2027 Eurovisionfan'])).toEqual(['https://a.com/eurovision-2027 Eurovisionfan']);
        expect(hashtagFirstMentions(['Eurovision', 'I love #Eurovision'])).toEqual(['Eurovision', 'I love #Eurovision']);
    });
});

describe('dots', () => {
    const dots = ['🔵', '🟡'];
    test('take turns, skip empty lines and leave line 1 alone', () => {
        expect(applyListDots('Title\nA\n\nB\nC', dots, false)).toBe('Title\n🔵 A\n\n🟡 B\n🔵 C');
    });
    test('can start on line 1', () => {
        expect(applyListDots('A\nB', dots, true)).toBe('🔵 A\n🟡 B');
    });
});

describe('thread', () => {
    test('one post per textbox, with that slide\'s emoji, its photo on the first post and More last', () => {
        const slides = [slide(['First *box*', 'Second'], photo('one.jpg')), slide(['Third'], photo('two.jpg'))];
        const posts = buildThreadPosts(slides, ['🇸🇪', '🇺🇦'], ' https://eurovoix.com/x ');
        expect(posts.map(p => p.text)).toEqual(['🇸🇪 First box', '🇸🇪 Second', '🇺🇦 Third', 'More: https://eurovoix.com/x']);
        expect(posts.map(p => p.images.map(i => i.src))).toEqual([['one.jpg'], [], ['two.jpg'], []]);
        expect(posts.map(p => p.slideIdx)).toEqual([0, 0, 1, null]);
    });
    test('without a link the More post is marked as left out', () => {
        expect(buildThreadPosts([slide(['A'])], [''], '  ').at(-1)).toMatchObject({ isMore: true, omitted: true, text: '' });
    });
    test('a slide with a photo and no text still makes a post; an empty slide does not', () => {
        const posts = buildThreadPosts([slide([' '], photo('one.jpg')), slide([''])], ['🇸🇪', '🇸🇪'], '');
        expect(posts.filter(p => !p.isMore)).toMatchObject([{ slideIdx: 0, text: '' }]);
    });
    test('a dot on line 1 replaces the emoji', () => {
        const slides = [slide([{ text: 'A\nB', dotted: true, dotFirstLine: true }, { text: 'C\nD', dotted: true }])];
        expect(buildThreadPosts(slides, ['🇺🇦'], '', [['🔵', '🟡']]).slice(0, 2).map(p => p.text)).toEqual(['🔵 A\n🟡 B', '🇺🇦 C\n🔵 D']);
    });
    test('the hashtag is used once in the whole thread', () => {
        const slides = [slide(['Eurovision']), slide(['Eurovision'])];
        expect(buildThreadPosts(slides, ['', ''], '').slice(0, 2).map(p => p.text)).toEqual(['#Eurovision', 'Eurovision']);
    });
});

describe('caption', () => {
    test('all textboxes with empty lines between, and an emoji only at the start', () => {
        expect(buildCaption([slide(['Eurovision', 'B']), slide(['C'])], '🇸🇪')).toBe('🇸🇪 #Eurovision\n\nB\n\nC');
    });
    test('is empty without text', () => expect(buildCaption([slide(['  '])], '🇸🇪')).toBe(''));
    test('starts with a dot instead of the emoji when line 1 has one', () => {
        expect(buildCaption([slide([{ text: 'A', dotted: true, dotFirstLine: true }])], '🇸🇪', [['🔴']])).toBe('🔴 A');
    });
});

test('paragraphs come in reading order, without empty ones', () => {
    expect(slideParagraphs(slide(['Top', ' ', 'Bottom']))).toEqual(['Top', 'Bottom']);
});

test('the picture library lists slide photos and unused import pictures once', () => {
    const allImages = [{ fullsize: 'a', thumb: 'a-small' }, { fullsize: 'b', thumb: 'b-small' }];
    const imported = { ...photo('data:a'), bskyData: { allImages }, bskySelectedImageIdx: 0 };
    const library = collectImageLibrary([slide(['x'], imported), slide(['y'], { bskyData: { allImages: [allImages[1]] } })]);
    expect(library.map(i => i.src)).toEqual(['data:a', 'b-small']);
});

describe('the More link in an imported post', () => {
    const link = (byteStart, uri) => ({ index: { byteStart }, features: [{ $type: 'app.bsky.richtext.facet#link', uri }] });
    test('comes in full from the link after "More:"', () => {
        const text = '🇸🇪 See a.com. More: eurovoix.com/2027...';
        const at = new TextEncoder().encode(text.slice(0, text.indexOf('eurovoix'))).length;
        expect(extractMoreLink({ text, facets: [link(9, 'https://a.com'), link(at, 'https://eurovoix.com/2027/full')] })).toBe('https://eurovoix.com/2027/full');
    });
    test('falls back to the text, or to nothing', () => {
        expect(extractMoreLink({ text: 'More: https://a.com/x' })).toBe('https://a.com/x');
        expect(extractMoreLink({ text: 'No link' })).toBe('');
    });
});
