import { describe, expect, test } from 'vitest';
import { applyListDots, countBluesky, countInstagram, countX, extractMoreLink, hashtagFirstMentions, stripMarkdown } from '../../src/utils/socialPosts';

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
