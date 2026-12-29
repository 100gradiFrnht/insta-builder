// Every slide that has a reference picture. Positions are in canvas units (a slide is 1080 wide); textboxes are
// listed from top to bottom. Anything left out keeps the app's default. See editor.js for how a case is loaded.
const LONG = 'SVT has confirmed that Melodifestivalen 2027 will visit six cities, with the final held in Stockholm in early March, the broadcaster announced on Tuesday morning.';
const wide = { file: 'photo-wide.png' };
const tall = { file: 'photo-tall.png' };
const text = (value, more) => ({ text: value, ...more });

const forEach = (values, name, build) => Object.fromEntries(values.map(v => [`${name}-${String(v).replace(':', 'x')}`, build(v)]));

export const cases = {
    'default': {},

    // Sizes and logo
    ...forEach(['4:5', '1:1', '9:16'], 'size-white', size => ({ size, photo: wide, textboxes: [text(LONG)] })),
    ...forEach(['4:5', '1:1', '9:16'], 'size-black', size => ({ size, logo: 'black', photo: wide })),
    ...forEach(['4:5', '1:1', '9:16'], 'size-no-logo', size => ({ size, logo: 'off', photo: tall })),
    ...forEach(['4:5', '1:1', '9:16'], 'safe-area', size => ({ size, safeArea: true, photo: wide })),

    // Textboxes
    'boxes-three': { photo: wide, textboxes: [text('Top box'), text(LONG), text('Bottom box')] },
    'boxes-margin-0': { textboxes: [text('First'), text('Second')], margin: 0 },
    'boxes-margin-60': { size: '9:16', textboxes: [text('First'), text('Second'), text('Third')], margin: 60 },
    'box-own-style': { textboxes: [
        text(LONG, { style: { fontSize: 32, color: '#ffd166', fontFamily: 'Singing Sans', textAlign: 'center' } }),
        text('This box keeps the shared style'),
    ] },
    'text-line-breaks': { textboxes: [text('Line one\nLine two\n\nAfter an empty line')] },
    'text-long-word': { textboxes: [text(`Before ${'Llanfairpwllgwyngyll'.repeat(4)} after`)] },
    'text-empty': { textboxes: [text('')] },

    // Text style
    ...forEach(['left', 'center', 'right'], 'align', textAlign => ({ style: { textAlign }, textboxes: [text(`${LONG}\nShort line`)] })),
    'justify': { style: { justify: true }, textboxes: [text(LONG)] },
    ...forEach(['uppercase', 'lowercase', 'titlecase', 'sentencecase'], 'case', textCase => ({ style: { textCase }, textboxes: [text('sVT confirms The Dates. more news SOON! 🇸🇪 yes')] })),
    ...forEach(['uppercase', 'titlecase'], 'case-long', textCase => ({ style: { textCase }, textboxes: [text(LONG)] })),
    'font-singing-sans': { style: { fontFamily: 'Singing Sans', fontSize: 48 }, textboxes: [text(`${LONG} 🎤`)] },
    'font-singing-sans-swash': { style: { fontFamily: 'Singing Sans Swash', fontSize: 48 }, textboxes: [text(`${LONG} 🎤`)] },
    'font-singing-sans-alternative': { style: { fontFamily: 'Singing Sans Alternative', fontSize: 48 }, textboxes: [text(`${LONG} 🎤`)] },
    'font-large-medium': { style: { fontSize: 64, fontWeight: '500', color: '#8ec5ff' }, textboxes: [text(LONG)] },
    'font-bold-italic': { style: { fontWeight: 'bold', fontStyle: 'italic', fontSize: 28 }, textboxes: [text(LONG)] },
    'markdown': { textboxes: [text(`Plain **bold words** and *italic words* and ***both of them*** in one line that wraps **across the edge of the box** nicely.\n**Unclosed and 5 * 3`)] },
    'markdown-loose-stars': { textboxes: [text('one * two * three, 5 * 3 = 15, but *this* is italic')] },
    'justify-mixed': { style: { justify: true }, textboxes: [text(`🇸🇪 Sweden **sends its winner** and *a very happy delegation* to the host city, where rehearsals begin on Monday. ${LONG}\nA short last line`)] },
    'markdown-center': { style: { textAlign: 'center' }, textboxes: [text('Plain **bold** and *italic*, 🇺🇦 **flag** too')] },

    // Emoji and dotted lists
    'emoji-flags': { textboxes: [text('🇸🇪 Sweden, 🇺🇦 Ukraine and 🇩🇪 Germany 🎤 are on stage today, with 🔴 breaking news from 🇸🇪🇺🇦 later on')] },
    'emoji-right': { style: { textAlign: 'right' }, textboxes: [text('🎤 Sound check\nTonight 🇸🇪')] },
    'dots': { banner: { preset: 'ukraine', text: '🇺🇦 Ukraine' }, textboxes: [text('The finalists:\nArtist one\nArtist two\n\nArtist **three**', { dotted: true })] },
    'dots-first-line': { banner: { preset: 'germany', text: '🇩🇪 Germany' }, textboxes: [text(`Artist one\n${LONG}\nArtist three`, { dotted: true, dotFirstLine: true })] },

    'emoji-special': { textboxes: [text('Love ❤️, a singer 👩‍🎤, thumbs 👍🏽, England 🏴󠁧󠁢󠁥󠁮󠁧󠁿 and number 1️⃣')] },

    // Banner
    'banner-breaking': { banner: { preset: 'breaking', text: 'BREAKING', letterSpacing: 0.85, align: 'center', color: '#850000' } },
    'banner-sweden': { photo: wide, banner: { preset: 'sweden', text: '🇸🇪 Sweden', color: '#005b9f' } },
    'banner-off': { banner: { off: true }, textboxes: [text('Top'), text('Bottom')] },
    'banner-solid-right': { photo: wide, banner: { text: 'Solid', opacity: 1, align: 'right', color: '#00640f' } },
    'banner-transparent': { photo: wide, banner: { text: 'See through', opacity: 0 } },
    'banner-spacing-emoji': { banner: { text: '🎤 Live 🇸🇪', letterSpacing: 0.3, align: 'center' } },
    'banner-singing-sans': { banner: { text: '🇸🇪 Hello', fontFamily: 'Singing Sans', fontWeight: 'normal', fontSize: 52, textCase: 'default' } },
    'banner-italic-lowercase': { banner: { text: 'Rehearsals DAY 1', fontStyle: 'italic', fontWeight: 'normal', fontSize: 30, textCase: 'lowercase' } },
    'banner-titlecase': { banner: { text: 'rehearsals DAY 1', textCase: 'titlecase' } },
    'banner-over-boxes': { size: '1:1', photo: tall, banner: { text: 'Three boxes' }, textboxes: [text('One'), text('Two'), text('Three')] },

    // Photo
    'photo-tall': { photo: tall },
    'photo-zoom-in': { photo: { ...wide, zoom: 2.25 } },
    'photo-zoom-out': { photo: { ...wide, zoom: 0.5 } },
    'photo-moved': { photo: { ...wide, x: 240, y: -180 } },
    'photo-rotated-90': { photo: { ...wide, rotation: 90 } },
    'photo-all': { size: '9:16', photo: { ...tall, zoom: 1.5, x: -120, y: 90, rotation: 270 } },
    'photo-credit': { photo: { ...wide, credit: '© Corinne Cumming / EBU' } },

    // 16:9
    'wide': { size: '16:9', photo: wide, eventLogo: { file: 'logo-wide.png' }, textboxes: [text(LONG)] },
    'wide-black-centered': { size: '16:9', logo: 'black', photo: tall, style: { textAlign: 'center' }, banner: { text: 'Wide', align: 'right' }, textboxes: [text('One'), text(`${LONG} ${LONG}`)] },
    'wide-safe-area': { size: '16:9', safeArea: true, photo: wide },

    // Event logo
    ...forEach(['4:5', '1:1', '9:16'], 'event-logo', size => ({ size, photo: wide, eventLogo: { file: 'logo-wide.png' } })),
    'event-logo-square-small': { photo: tall, eventLogo: { file: 'photo-tall.png', scale: 0.7 } },
    'event-logo-large': { photo: wide, eventLogo: { file: 'logo-wide.png', scale: 1.5 } },

    // Textboxes hidden on pictures for X and Bluesky
    'hide-middle': { photo: wide, textboxes: [text('Top'), text('Middle'), text('Bottom')], hide: [1] },
    'hide-top': { photo: wide, textboxes: [text('Top'), text('Bottom')], hide: [0] },
    'hide-all': { photo: wide, textboxes: [text('Top'), text('Bottom')], hide: [0, 1] },

    // Blurred background
    'background-not-chosen': { photo: { ...wide, zoom: 0.6 }, background: { notChosen: true } },
    'background-same-photo': { photo: { ...wide, zoom: 0.6 }, background: {} },
    'background-other-picture': { photo: { ...wide, zoom: 0.6 }, background: { file: 'photo-tall.png', blur: 20 } },
    'background-moved': { size: '1:1', photo: { ...tall, zoom: 0.5 }, background: { blur: 80, zoom: 1.8, x: 150, y: -60, rotation: 180 } },
    'background-color': { photo: { ...wide, zoom: 0.6 }, background: { color: '#b16cab' } },
    'background-color-no-photo': { size: '9:16', background: { color: '#1c2a4a' } },
    'background-no-photo': { background: { file: 'photo-tall.png', blur: 10 } },
};

// The app moves emoji a little on iPhones and in Safari on a Mac
export const platformCases = ['emoji-flags', 'font-singing-sans', 'banner-sweden'];
export const platforms = {
    'iphone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    'mac-safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
};
