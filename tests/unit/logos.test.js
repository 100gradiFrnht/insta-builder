import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BUILT_IN, BUILT_IN_LOGOS, NATIONAL_FINALS, changeLogos, inColor, isDarkLogo, removeLogos, versionsOf, withBuiltIn } from '../../src/utils/builtInLogos';
import { drawEventLogo, maxEventLogoScale } from '../../src/drawing/logo';
import { ASPECT_RATIOS } from '../../src/utils/constants';
import { countryName } from '../../src/utils/logos';

describe('built-in logos', () => {
    test('the list and the files in public/logos are the same', () => {
        const files = readdirSync('public/logos').filter(f => !f.startsWith('.')).sort();
        expect(BUILT_IN_LOGOS.map(l => l.file.id.slice(BUILT_IN.length)).sort()).toEqual(files);
        expect(files.filter(f => /2026|vienna/i.test(f))).toEqual([]);
    });
    test('national finals have a flag the app knows, one show per country', () => {
        const finals = BUILT_IN_LOGOS.filter(l => l.group === NATIONAL_FINALS);
        expect(finals.length).toBe(31); // 12 of the 19 also have a dark version
        expect(new Set(finals.map(l => l.flag)).size).toBe(19);
        finals.forEach(l => expect(l.id.replace(/-(white|blue)$/, '')).toBe(`final-${countryName(l.flag).toLowerCase().replaceAll(' ', '-')}`));
    });
    test('switch between white and dark blue', () => {
        const find = (id) => BUILT_IN_LOGOS.find(l => l.id === id);
        expect(inColor(find('esc-sweden-white'), 'blue').id).toBe('esc-sweden-blue');
        expect(inColor(find('united-stacked-blue-white'), 'blue')).toBeUndefined();
        expect([isDarkLogo('heart-wales-blue'), isDarkLogo('heart-wales-white'), isDarkLogo(null)]).toEqual([true, false, false]);
    });
});

test('the team can change and remove official logos next to its own', () => {
    const own = { id: 'own', name: 'Ours', group: 'Other', flag: '', scale: 1, file: { id: 'x.png' } };
    const ids = versionsOf('final-italy-blue');
    expect(ids).toEqual(['final-italy-white', 'final-italy-blue']);
    expect([versionsOf('final-norway'), versionsOf('own'), versionsOf('united-stacked-blue-white')]).toEqual([['final-norway'], ['own'], ['united-stacked-blue-white']]);
    let team = changeLogos([own], ids, { name: 'Festival' });
    team = changeLogos(team, ['final-italy-blue'], { file: { id: 'new.png' } });
    expect(team.map(l => [l.id, l.name, l.file.id])).toEqual([['own', 'Ours', 'x.png'], ['final-italy-white', 'Festival', 'built-in:final-italy-white.webp'], ['final-italy-blue', 'Festival', 'new.png']]);
    const all = withBuiltIn(team);
    expect(all.length).toBe(BUILT_IN_LOGOS.length + 1);
    expect(all.filter(l => l.name === 'Festival').map(l => l.id)).toEqual(ids);
    expect(BUILT_IN_LOGOS.find(l => l.id === 'final-italy-blue').name).toBe('Sanremo 2027');
    const fewer = removeLogos(removeLogos(team, ids), ['own']);
    expect(fewer.map(l => [l.id, l.hidden, l.name])).toEqual(ids.map(id => [id, true, 'Festival']));
});

test('an event logo is never taller than our logo, and level with it', () => {
    for (const [size, dimensions] of Object.entries(ASPECT_RATIOS)) {
        const [top, bottom] = size === '9:16' ? [267, 366] : [31, 136]; // our logo in public/overlays
        for (const [width, height] of [[100, 700], [700, 630], [700, 420], [700, 95]]) {
            for (const scale of [0.5, 1, 1.5]) {
                let drawn;
                const picture = { width, height };
                drawEventLogo({ drawImage: (...args) => { drawn = args; } }, dimensions, { size, eventLogo: { on: true, assetId: 'x', scale } }, { image: () => picture });
                const [, , y, w, h] = drawn;
                expect(y).toBeGreaterThanOrEqual(top - 0.001);
                expect(y + h).toBeLessThanOrEqual(bottom + 0.001);
                expect(y + h / 2).toBeCloseTo((top + bottom) / 2);
                expect(w / h).toBeCloseTo(width / height);
            }
        }
        expect(maxEventLogoScale({ width: 100, height: 700 }, size)).toBeCloseTo(1);
        expect(maxEventLogoScale({ width: 700, height: 95 }, size)).toBe(1.5);
    }
});
