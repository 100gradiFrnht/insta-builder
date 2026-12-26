import { parseTextWithEmoji } from '../utils/emoji';

// Draws and measures lines that mix letters with emoji pictures. `platform` moves the emoji a little where the
// browser places text differently.
export function textTools(ctx, { loadEmoji }, { isIOS, isMacSafari }) {
    const renderTextWithEmoji = async (text, x, y, fontSize, fontFamily = 'Helvetica Neue') => {
        const segments = parseTextWithEmoji(text);
        let currentX = x;

        for (const segment of segments) {
            if (segment.type === 'text') {
                // Draw regular text
                ctx.fillText(segment.content, currentX, y);
                currentX += ctx.measureText(segment.content).width;
            } else if (segment.type === 'emoji') {
                // Draw emoji as Twemoji image
                try {
                    const emojiImg = await loadEmoji(segment.codePoint);
                    // Match emoji size to font size
                    const emojiSize = fontSize;
                    // Platform-specific and font-specific offsets
                    let emojiOffset = 0;
                    if (isIOS) emojiOffset = 0.15;
                    else if (isMacSafari) emojiOffset = 0.10;
                    // Singing Sans specific offset
                    if (fontFamily.startsWith('Singing Sans')) emojiOffset = -0.10;
                    const emojiY = y + fontSize * emojiOffset;
                    ctx.drawImage(emojiImg, currentX, emojiY, emojiSize, emojiSize);
                    currentX += emojiSize + 6; // 6px gap between emojis
                } catch (error) {
                    // Fallback to native emoji if Twemoji fails
                    ctx.fillText(segment.content, currentX, y);
                    currentX += ctx.measureText(segment.content).width;
                }
            }
        }

        return currentX - x; // Return total width
    };

    const measureTextWithEmoji = (text, fontSize) => {
        const segments = parseTextWithEmoji(text);
        let totalWidth = 0;

        for (const segment of segments) {
            if (segment.type === 'text') {
                totalWidth += ctx.measureText(segment.content).width;
            } else if (segment.type === 'emoji') {
                totalWidth += fontSize + 6; // Match rendering: emojiSize + 6px gap
            }
        }

        return totalWidth;
    };

    return { renderTextWithEmoji, measureTextWithEmoji };
}
