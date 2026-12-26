import { parseTextWithEmoji } from '../utils/emoji';
import { transformTextCase } from '../utils/textTransform';
import { bottomMargin, boxWidth } from './textboxes';

const isNumber = (value) => typeof value === 'number' && !isNaN(value);

// The coloured strip on top of the highest textbox
export async function drawBanner(ctx, dimensions, post, slide, textBoxHeights, { loadEmoji }) {
    const { banner } = slide;
    const {
        color: bannerColor, opacity: bannerOpacity, letterSpacing: bannerLetterSpacing, fontSize: bannerFontSize,
        fontFamily: bannerFontFamily, fontWeight: bannerFontWeight, fontStyle: bannerFontStyle, align: bannerTextAlign,
    } = banner.style;
    if (!banner.on || textBoxHeights.length === 0) return;
    if (!isNumber(bannerFontSize) || bannerFontSize <= 0 || !isNumber(bannerLetterSpacing) || !isNumber(bannerOpacity)) return;

    // Calculate the position from the textBoxHeights
    let bannerY = dimensions.height - bottomMargin(post.size);
    for (let i = 0; i < textBoxHeights.length; i++) {
        bannerY -= textBoxHeights[i];
        if (i < textBoxHeights.length - 1) {
            bannerY -= slide.textMargin;
        }
    }

    const bannerWidth = boxWidth(dimensions);
    const bannerHeight = 89;
    const bannerX = dimensions.width / 2 - bannerWidth / 2;
    const bannerTopY = bannerY - bannerHeight + 1;

    // Draw banner rectangle with color fill and rounded top corners
    ctx.save();
    const bannerTopRadius = 35.5;

    // Convert hex color to rgba with opacity
    const hexToRgba = (hex, alpha) => {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    // Draw filled rounded rectangle (rounded top corners, sharp bottom corners)
    ctx.fillStyle = hexToRgba(bannerColor, bannerOpacity);
    ctx.beginPath();
    ctx.moveTo(bannerX + bannerTopRadius, bannerTopY);
    ctx.lineTo(bannerX + bannerWidth - bannerTopRadius, bannerTopY);
    ctx.arcTo(bannerX + bannerWidth, bannerTopY, bannerX + bannerWidth, bannerTopY + bannerTopRadius, bannerTopRadius);
    ctx.lineTo(bannerX + bannerWidth, bannerTopY + bannerHeight);
    ctx.lineTo(bannerX, bannerTopY + bannerHeight);
    ctx.lineTo(bannerX, bannerTopY + bannerTopRadius);
    ctx.arcTo(bannerX, bannerTopY, bannerX + bannerTopRadius, bannerTopY, bannerTopRadius);
    ctx.closePath();
    ctx.fill();

    // Draw 2px white inside stroke (same as text boxes)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    const bannerStrokeInset = 1;
    const bannerInnerRadius = bannerTopRadius - bannerStrokeInset;
    ctx.beginPath();
    ctx.moveTo(bannerX + bannerStrokeInset + bannerInnerRadius, bannerTopY + bannerStrokeInset);
    ctx.lineTo(bannerX + bannerWidth - bannerStrokeInset - bannerInnerRadius, bannerTopY + bannerStrokeInset);
    ctx.arcTo(bannerX + bannerWidth - bannerStrokeInset, bannerTopY + bannerStrokeInset, bannerX + bannerWidth - bannerStrokeInset, bannerTopY + bannerStrokeInset + bannerInnerRadius, bannerInnerRadius);
    ctx.lineTo(bannerX + bannerWidth - bannerStrokeInset, bannerTopY + bannerHeight);
    ctx.lineTo(bannerX + bannerStrokeInset, bannerTopY + bannerHeight);
    ctx.lineTo(bannerX + bannerStrokeInset, bannerTopY + bannerStrokeInset + bannerInnerRadius);
    ctx.arcTo(bannerX + bannerStrokeInset, bannerTopY + bannerStrokeInset, bannerX + bannerStrokeInset + bannerInnerRadius, bannerTopY + bannerStrokeInset, bannerInnerRadius);
    ctx.closePath();
    ctx.stroke();

    const displayText = transformTextCase(banner.text, banner.style.textCase);

    // Draw banner text with letter spacing and emoji support
    ctx.fillStyle = '#ffffff';
    ctx.font = `${bannerFontStyle} ${bannerFontWeight} ${bannerFontSize}px ${bannerFontFamily}`;
    ctx.textBaseline = 'middle';

    // Parse text for emojis
    const bannerSegments = parseTextWithEmoji(displayText);
    const letterSpacingPx = bannerFontSize * bannerLetterSpacing;

    // Calculate widths for each segment
    const segmentWidths = [];
    let totalTextWidth = 0;
    for (const seg of bannerSegments) {
        if (seg.type === 'text') {
            // Split text into characters for letter spacing
            const chars = seg.content.split('');
            const charWidths = chars.map(char => ctx.measureText(char).width);
            const segWidth = charWidths.reduce((sum, w) => sum + w, 0) + (letterSpacingPx * (chars.length - 1));
            segmentWidths.push({ type: 'text', chars, charWidths, width: segWidth });
            totalTextWidth += segWidth;
        } else {
            // Emoji
            const emojiWidth = bannerFontSize;
            segmentWidths.push({ type: 'emoji', codePoint: seg.codePoint, width: emojiWidth });
            totalTextWidth += emojiWidth + letterSpacingPx;
        }
    }

    // Calculate starting X based on alignment (using same 30px padding as textboxes)
    const bannerTextMargin = 30;
    let textX;
    if (bannerTextAlign === 'center') {
        textX = bannerX + (bannerWidth / 2) - (totalTextWidth / 2);
    } else if (bannerTextAlign === 'right') {
        textX = bannerX + bannerWidth - bannerTextMargin - totalTextWidth;
    } else {
        textX = bannerX + bannerTextMargin;
    }

    const textY = bannerTopY + (bannerHeight / 2);

    // Draw each segment with custom letter spacing
    const renderBannerText = async () => {
        let currentX = textX;
        for (const seg of segmentWidths) {
            if (seg.type === 'text') {
                // Draw characters with letter spacing
                for (let i = 0; i < seg.chars.length; i++) {
                    ctx.fillText(seg.chars[i], currentX, textY);
                    currentX += seg.charWidths[i] + letterSpacingPx;
                }
            } else {
                // Draw emoji
                try {
                    const emojiImg = await loadEmoji(seg.codePoint);
                    const emojiSize = bannerFontSize;
                    // Banner uses textBaseline 'middle', so center the emoji vertically
                    // Singing Sans specific offset
                    let bannerEmojiOffset = 0;
                    if (bannerFontFamily.startsWith('Singing Sans')) bannerEmojiOffset = -0.10;
                    const bannerEmojiY = textY - emojiSize / 2 + bannerFontSize * bannerEmojiOffset;
                    ctx.drawImage(emojiImg, currentX, bannerEmojiY, emojiSize, emojiSize);
                    currentX += emojiSize + letterSpacingPx;
                } catch (error) {
                    // Skip on error
                    currentX += seg.width + letterSpacingPx;
                }
            }
        }
    };

    await renderBannerText();

    ctx.restore();
}
