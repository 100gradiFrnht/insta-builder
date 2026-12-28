// The official logos that come with the app, in public/logos. Everyone always has them, and they are not part of the
// team's own list. Most have a version for dark and one for light backgrounds: <id>-white.webp and <id>-blue.webp, which
// is dark blue, or black for national finals. Finals with only one version are called final-<country>.webp.
export const BUILT_IN = 'built-in:';
export const NATIONAL_FINALS = 'National finals'; // the team's own can be in this group too
export const COUNTRY_GROUPS = ['Eurovision by country', 'Junior Eurovision by country', 'Country hearts'];
export const HEARTS = COUNTRY_GROUPS[2];
export const BUILT_IN_GROUPS = ['United by Music', ...COUNTRY_GROUPS];

// Which logos exist: E for Eurovision, J for Junior Eurovision. Every country has a heart.
const COUNTRIES = `
🇦🇱 Albania EJ|🇦🇩 Andorra E|🇦🇲 Armenia EJ|🇦🇺 Australia EJ|🇦🇹 Austria E|🇦🇿 Azerbaijan EJ|🇧🇪 Belgium EJ|🇧🇦 Bosnia & Herzegovina E|🇧🇬 Bulgaria EJ
🇭🇷 Croatia EJ|🇨🇾 Cyprus EJ|🇨🇿 Czechia E|🇩🇰 Denmark EJ|🇪🇪 Estonia EJ|🇫🇮 Finland E|🇫🇷 France EJ|🇬🇪 Georgia EJ|🇩🇪 Germany EJ|🇬🇷 Greece EJ
🇭🇺 Hungary E|🇮🇸 Iceland E|🇮🇪 Ireland EJ|🇮🇱 Israel EJ|🇮🇹 Italy EJ|🇰🇿 Kazakhstan J|🇱🇻 Latvia EJ|🇱🇹 Lithuania EJ|🇱🇺 Luxembourg E|🇲🇹 Malta EJ
🇲🇩 Moldova EJ|🇲🇨 Monaco E|🇲🇪 Montenegro EJ|🇲🇦 Morocco E|🇳🇱 Netherlands EJ|🇲🇰 North Macedonia EJ|🇳🇴 Norway EJ|🇵🇱 Poland EJ|🇵🇹 Portugal EJ
🇷🇴 Romania EJ|🇸🇲 San Marino EJ|🇷🇸 Serbia EJ|🇸🇰 Slovakia E|🇸🇮 Slovenia EJ|🇪🇸 Spain EJ|🇸🇪 Sweden EJ|🇨🇭 Switzerland EJ|🇹🇷 Türkiye E|🇺🇦 Ukraine EJ
🇬🇧 United Kingdom EJ|🏴󠁧󠁢󠁷󠁬󠁳󠁿 Wales J`.trim().split(/[|\n]/).map((line) => {
    const [, flag, name, logos] = line.match(/^(\S+) (.+) (\w+)$/);
    return { flag, name, logos, id: name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace('&', 'and').replaceAll(' ', '-') };
});

const both = (id, name, group, flag = '', colors = ['white', 'blue']) => colors.map(color => ({
    id: `${id}-${color}`, name, group, flag, color, scale: 1, file: { id: `${BUILT_IN}${id}-${color}.webp` },
}));

// By country, in alphabetical order. `true`: there is a dark version too
const FINALS = [
    ['🇦🇱', 'albania', 'Festivali i Këngës 65'], ['🇭🇷', 'croatia', 'Dora'], ['🇩🇰', 'denmark', 'Dansk Melodi Grand Prix 2027', true], ['🇪🇪', 'estonia', 'Eesti Laul 2027', true],
    ['🇫🇮', 'finland', 'UMK', true], ['🇬🇷', 'greece', 'Sing for Greece 2027', true], ['🇮🇸', 'iceland', 'Söngvakeppnin'], ['🇮🇹', 'italy', 'Sanremo 2027', true], ['🇱🇻', 'latvia', 'Supernova 2027', true],
    ['🇱🇹', 'lithuania', 'Eurovizija.LT', true], ['🇱🇺', 'luxembourg', 'Luxembourg Song Contest', true], ['🇲🇹', 'malta', 'Malta Eurovision Song Contest'],
    ['🇳🇴', 'norway', 'Melodi Grand Prix'], ['🇵🇹', 'portugal', 'Festival da Canção 2027', true], ['🇸🇲', 'san-marino', 'San Marino Song Contest 2027', true],
    ['🇷🇸', 'serbia', 'Pesma za Evroviziju', true], ['🇪🇸', 'spain', 'Benidorm Fest 2027', true], ['🇸🇪', 'sweden', 'Melodifestivalen'], ['🇺🇦', 'ukraine', 'Vidbir 2027'],
];

export const BUILT_IN_LOGOS = [
    ...both('eurovision-2027', 'Eurovision 2027', 'Eurovision'),
    ...both('eurovision', 'Eurovision', 'Eurovision'),
    ...both('junior', 'Junior Eurovision', 'Eurovision'),
    ...both('heart', 'Heart', 'Eurovision'),
    // Without a dark version they have no colour, and are listed whichever colour is picked
    ...FINALS.flatMap(([flag, country, name, dark]) => (dark ? both(`final-${country}`, name, NATIONAL_FINALS, flag)
        : [{ id: `final-${country}`, name, group: NATIONAL_FINALS, flag, scale: 1, file: { id: `${BUILT_IN}final-${country}.webp` } }])),
    ...both('united-headline', 'One line', 'United by Music'),
    ...both('united-stacked-magenta', 'Two lines, pink', 'United by Music'),
    ...both('united-stacked-blue', 'Two lines, blue', 'United by Music', '', ['white']),
    ...both('united-brush', 'Brush', 'United by Music'),
    ...both('united-brush-stacked', 'Brush, two lines', 'United by Music'),
    ...COUNTRIES.filter(c => c.logos.includes('E')).flatMap(c => both(`esc-${c.id}`, `Eurovision ${c.name}`, COUNTRY_GROUPS[0], c.flag)),
    ...COUNTRIES.filter(c => c.logos.includes('J')).flatMap(c => both(`jesc-${c.id}`, `Junior Eurovision ${c.name}`, COUNTRY_GROUPS[1], c.flag)),
    ...COUNTRIES.flatMap(c => both(`heart-${c.id}`, `${c.name} heart`, HEARTS, c.flag)),
];

// The same logo in the other colour, if there is one
export const inColor = (logo, color) => BUILT_IN_LOGOS.find(l => l.id === logo.id.replace(/-(white|blue)$/, `-${color}`));
// Dark logos need a light background to be seen
export const isDarkLogo = (id) => BUILT_IN_LOGOS.some(l => l.id === id && l.color === 'blue');
