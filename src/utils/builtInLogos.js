// The official Eurovision logos that come with the app, in public/logos. Everyone always has them, and they are not
// part of the team's own list. Each has a white and a dark blue version: <id>-white.webp and <id>-blue.webp.
export const BUILT_IN = 'built-in:';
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

export const BUILT_IN_LOGOS = [
    ...both('eurovision-2027', 'Eurovision 2027', 'Eurovision'),
    ...both('eurovision', 'Eurovision', 'Eurovision'),
    ...both('junior', 'Junior Eurovision', 'Eurovision'),
    ...both('heart', 'Heart', 'Eurovision'),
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
// Dark blue logos need a light background to be seen
export const isDarkLogo = (id) => BUILT_IN_LOGOS.some(l => l.id === id && l.color === 'blue');
