// Colors taken from a photo, for a plain background
const hex = (rgb) => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

// The most common colors that look clearly different from each other. `data` is RGBA, as in ImageData
export function commonColors(data, count = 6) {
    const groups = new Map(); // similar colors: [pixels, red, green, blue]
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const key = (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4;
        const group = groups.get(key) ?? [0, 0, 0, 0];
        group[0]++;
        for (let c = 0; c < 3; c++) group[c + 1] += data[i + c];
        groups.set(key, group);
    }
    const colors = [...groups.values()].sort((a, b) => b[0] - a[0]).map(([n, ...sums]) => sums.map(s => s / n));
    const chosen = [];
    for (const color of colors) {
        if (chosen.length === count) break;
        if (chosen.every(other => Math.hypot(...color.map((v, c) => v - other[c])) > 48)) chosen.push(color);
    }
    return chosen.map(hex);
}

const pixels = (image, longestSide) => {
    const scale = Math.min(1, longestSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

// { common, at }: `at` gives the color at a place in the photo, from 0 to 1 in both directions, or null where the photo
// is see-through. Reading a smaller copy evens out noise, so a plain area gives its real color.
export function photoColors(image) {
    const { data, width, height } = pixels(image, 600);
    const place = (part, size) => Math.min(size - 1, Math.max(0, Math.floor(part * size)));
    return {
        common: commonColors(pixels(image, 100).data),
        at: (x, y) => {
            const i = (place(y, height) * width + place(x, width)) * 4;
            return data[i + 3] < 128 ? null : hex([...data.slice(i, i + 3)]);
        },
    };
}
