import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BUILT_IN, BUILT_IN_LOGOS, inColor, isDarkLogo } from '../../src/utils/builtInLogos';

describe('built-in logos', () => {
    test('the list and the files in public/logos are the same', () => {
        const files = readdirSync('public/logos').filter(f => !f.startsWith('.')).sort();
        expect(BUILT_IN_LOGOS.map(l => l.file.id.slice(BUILT_IN.length)).sort()).toEqual(files);
        expect(files.filter(f => /2026|vienna/i.test(f))).toEqual([]);
    });
    test('switch between white and dark blue', () => {
        const find = (id) => BUILT_IN_LOGOS.find(l => l.id === id);
        expect(inColor(find('esc-sweden-white'), 'blue').id).toBe('esc-sweden-blue');
        expect(inColor(find('united-stacked-blue-white'), 'blue')).toBeUndefined();
        expect([isDarkLogo('heart-wales-blue'), isDarkLogo('heart-wales-white'), isDarkLogo(null)]).toEqual([true, false, false]);
    });
});
