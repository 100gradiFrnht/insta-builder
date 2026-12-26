import { parseMarkdown } from '../utils/markdown';
import { transformTextCase } from '../utils/textTransform';
import { applyListDots } from '../utils/socialPosts';

const displayText = (el, slide) => (el.dotted ? applyListDots(el.text, slide.banner.preset.dots, el.dotFirstLine) : el.text);

// Space under the lowest textbox
export const bottomMargin = (size) => (size === '9:16' ? 106 : 31);

// Textboxes and the banner leave the same space at the sides on every size
export const boxWidth = (dimensions) => dimensions.width - 115;

const PADDING_Y = 40; // above and below the text
const TEXT_MARGIN = 30; // left and right of the text

const segmentFont = (seg, { fontStyle, fontWeight, fontSize, fontFamily }) =>
    `${seg.italic ? 'italic' : fontStyle} ${seg.bold ? 'bold' : fontWeight} ${fontSize}px ${fontFamily}`;

// Splits a textbox into lines of { text, bold, italic } segments that fit its width. `endsParagraph` marks lines that
// are followed by a line break in the text. Returns null for a style that cannot be drawn.
function layoutText(ctx, dimensions, slide, el) {
    const { fontSize } = el.style;
    if (typeof fontSize !== 'number' || isNaN(fontSize) || fontSize <= 0) return null;
    const maxWidth = boxWidth(dimensions) - TEXT_MARGIN * 2;
    const lines = [];

    transformTextCase(displayText(el, slide), el.style.textCase).split('\n').forEach(paragraph => {
        if (paragraph.trim() === '') {
            lines.push([{ text: '', bold: false, italic: false }]);
            return;
        }
        let line = [];
        let lineWidth = 0;
        let space = false; // whether the text has a space before the next word
        for (const seg of parseMarkdown(paragraph)) {
            ctx.font = segmentFont(seg, el.style);
            seg.text.split(' ').forEach((word, i) => {
                if (i > 0) space = true;
                if (word === '') return;
                const prefix = line.length && space ? ' ' : '';
                const width = ctx.measureText(prefix + word).width;
                space = false;
                if (line.length && lineWidth + width > maxWidth) {
                    lines.push(line);
                    line = [{ text: word, bold: seg.bold, italic: seg.italic }];
                    lineWidth = ctx.measureText(word).width;
                    return;
                }
                const last = line.at(-1);
                if (last && last.bold === seg.bold && last.italic === seg.italic) last.text += prefix + word;
                else line.push({ text: prefix + word, bold: seg.bold, italic: seg.italic });
                lineWidth += width;
            });
        }
        if (line.length) lines.push(line);
        lines.at(-1).endsParagraph = true;
    });

    const lineHeight = fontSize * 1.2;
    return { lines, lineHeight, height: lines.length * lineHeight + PADDING_Y * 2 };
}

// Layouts of all textboxes, from the lowest up, so the banner can sit on top of them.
// `textboxes` lists the ones to draw, from the lowest up.
export const layoutTextboxes = (ctx, dimensions, slide, textboxes) => textboxes.map(el => layoutText(ctx, dimensions, slide, el));

// Draws the textboxes from the bottom of the slide up
export async function drawTextboxes(ctx, dimensions, post, slide, textboxes, layouts, { renderTextWithEmoji, measureTextWithEmoji }) {
    let currentBottomY = dimensions.height - bottomMargin(post.size);

    for (let index = 0; index < textboxes.length; index++) {
        if (!layouts[index]) continue;
        const { lines: mdLines, lineHeight, height: rectHeight } = layouts[index];
        const { style } = textboxes[index];
        const { fontSize, fontFamily, align: textAlign, color } = style;
        const textMargin = TEXT_MARGIN;
        const paddingVertical = PADDING_Y;
        const textBoxWidth = boxWidth(dimensions);

        // Calculate stacked position from bottom to top
        const rectX = dimensions.width / 2 - textBoxWidth / 2;
        const rectY = currentBottomY - rectHeight;

        // Update currentBottomY for next textbox (add margin)
        currentBottomY = rectY - slide.textMargin;

        // Draw rectangle with gradient background and rounded corners
        ctx.save();

        const borderRadius = 50;

        // Create gradient (top to bottom: 55% transparent to black)
        const gradient = ctx.createLinearGradient(rectX, rectY, rectX, rectY + rectHeight);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 1.0)');

        // Draw filled rounded rectangle with gradient
        ctx.fillStyle = gradient;
        ctx.beginPath();

        // Only the top textbox (last index) should have square top corners
        const isTopTextbox = index === textboxes.length - 1;
        if (slide.banner.on && isTopTextbox) {
            // Square top corners, rounded bottom corners
            ctx.moveTo(rectX, rectY);
            ctx.lineTo(rectX + textBoxWidth, rectY);
            ctx.lineTo(rectX + textBoxWidth, rectY + rectHeight - borderRadius);
            ctx.arcTo(rectX + textBoxWidth, rectY + rectHeight, rectX + textBoxWidth - borderRadius, rectY + rectHeight, borderRadius);
            ctx.lineTo(rectX + borderRadius, rectY + rectHeight);
            ctx.arcTo(rectX, rectY + rectHeight, rectX, rectY + rectHeight - borderRadius, borderRadius);
            ctx.lineTo(rectX, rectY);
        } else {
            // All corners rounded
            ctx.moveTo(rectX + borderRadius, rectY);
            ctx.lineTo(rectX + textBoxWidth - borderRadius, rectY);
            ctx.arcTo(rectX + textBoxWidth, rectY, rectX + textBoxWidth, rectY + borderRadius, borderRadius);
            ctx.lineTo(rectX + textBoxWidth, rectY + rectHeight - borderRadius);
            ctx.arcTo(rectX + textBoxWidth, rectY + rectHeight, rectX + textBoxWidth - borderRadius, rectY + rectHeight, borderRadius);
            ctx.lineTo(rectX + borderRadius, rectY + rectHeight);
            ctx.arcTo(rectX, rectY + rectHeight, rectX, rectY + rectHeight - borderRadius, borderRadius);
            ctx.lineTo(rectX, rectY + borderRadius);
            ctx.arcTo(rectX, rectY, rectX + borderRadius, rectY, borderRadius);
        }

        ctx.closePath();
        ctx.fill();

        // Draw white inside stroke (2px) with rounded corners
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        const strokeInset = 1;
        const innerRadius = borderRadius - strokeInset;
        ctx.beginPath();

        if (slide.banner.on && isTopTextbox) {
            // Square top corners, rounded bottom corners
            ctx.moveTo(rectX + strokeInset, rectY + strokeInset);
            ctx.lineTo(rectX + textBoxWidth - strokeInset, rectY + strokeInset);
            ctx.lineTo(rectX + textBoxWidth - strokeInset, rectY + rectHeight - strokeInset - innerRadius);
            ctx.arcTo(rectX + textBoxWidth - strokeInset, rectY + rectHeight - strokeInset, rectX + textBoxWidth - strokeInset - innerRadius, rectY + rectHeight - strokeInset, innerRadius);
            ctx.lineTo(rectX + strokeInset + innerRadius, rectY + rectHeight - strokeInset);
            ctx.arcTo(rectX + strokeInset, rectY + rectHeight - strokeInset, rectX + strokeInset, rectY + rectHeight - strokeInset - innerRadius, innerRadius);
            ctx.lineTo(rectX + strokeInset, rectY + strokeInset);
        } else {
            // All corners rounded
            ctx.moveTo(rectX + strokeInset + innerRadius, rectY + strokeInset);
            ctx.lineTo(rectX + textBoxWidth - strokeInset - innerRadius, rectY + strokeInset);
            ctx.arcTo(rectX + textBoxWidth - strokeInset, rectY + strokeInset, rectX + textBoxWidth - strokeInset, rectY + strokeInset + innerRadius, innerRadius);
            ctx.lineTo(rectX + textBoxWidth - strokeInset, rectY + rectHeight - strokeInset - innerRadius);
            ctx.arcTo(rectX + textBoxWidth - strokeInset, rectY + rectHeight - strokeInset, rectX + textBoxWidth - strokeInset - innerRadius, rectY + rectHeight - strokeInset, innerRadius);
            ctx.lineTo(rectX + strokeInset + innerRadius, rectY + rectHeight - strokeInset);
            ctx.arcTo(rectX + strokeInset, rectY + rectHeight - strokeInset, rectX + strokeInset, rectY + rectHeight - strokeInset - innerRadius, innerRadius);
            ctx.lineTo(rectX + strokeInset, rectY + strokeInset + innerRadius);
            ctx.arcTo(rectX + strokeInset, rectY + strokeInset, rectX + strokeInset + innerRadius, rectY + strokeInset, innerRadius);
        }

        ctx.closePath();
        ctx.stroke();

        ctx.restore();

        // Draw text on top
        ctx.fillStyle = color;
        ctx.textBaseline = 'top';

        // Calculate starting Y position for text (with padding)
        const textStartY = rectY + paddingVertical;

        // Draw lines from top to bottom with markdown support
        const renderLines = async () => {
            for (let i = 0; i < mdLines.length; i++) {
                const lineSegments = mdLines[i];
                const lineY = textStartY + (i * lineHeight);

                // Calculate total line width for alignment (including emojis)
                let totalLineWidth = 0;
                for (const seg of lineSegments) {
                    ctx.font = segmentFont(seg, style);
                    totalLineWidth += measureTextWithEmoji(seg.text, fontSize);
                }

                // Calculate starting X based on alignment
                let startX;
                if (textAlign === 'center') {
                    startX = rectX + textBoxWidth / 2 - totalLineWidth / 2;
                } else if (textAlign === 'right') {
                    startX = rectX + textBoxWidth - textMargin - totalLineWidth;
                } else {
                    startX = rectX + textMargin;
                }

                // Justify shares the free space out between the words
                const gaps = lineSegments.reduce((n, seg) => n + seg.text.split(' ').length - 1, 0);
                const freeSpace = textBoxWidth - textMargin * 2 - totalLineWidth;
                const extraGap = textAlign === 'justify' && !lineSegments.endsParagraph && gaps > 0 && freeSpace > 0 ? freeSpace / gaps : 0;

                // Draw each segment with its styling
                let currentX = startX;
                for (const seg of lineSegments) {
                    ctx.font = segmentFont(seg, style);
                    ctx.textAlign = 'left';

                    if (!extraGap) {
                        currentX += await renderTextWithEmoji(seg.text, currentX, lineY, fontSize, fontFamily);
                        continue;
                    }
                    for (const [w, word] of seg.text.split(' ').entries()) {
                        if (w > 0) currentX += ctx.measureText(' ').width + extraGap;
                        if (word) currentX += await renderTextWithEmoji(word, currentX, lineY, fontSize, fontFamily);
                    }
                }
            }
        };

        await renderLines();
    }
}
