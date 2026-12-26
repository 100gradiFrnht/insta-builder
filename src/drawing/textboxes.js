import { parseMarkdown } from '../utils/markdown';
import { transformTextCase } from '../utils/textTransform';
import { applyListDots } from '../utils/socialPosts';

const displayText = (el, slide) => (el.dotted ? applyListDots(el.text, slide.listDots, el.dotFirstLine) : el.text);

// Known bug, kept on purpose until it is fixed on its own: box heights are measured with a different list of text
// cases than the one used for drawing. Title and sentence case can therefore leave a gap under the banner, and
// "capitalize" changes the height but not the text.
const measuredTextCase = (text, textCase) => {
    switch (textCase) {
        case 'uppercase': return text.toUpperCase();
        case 'lowercase': return text.toLowerCase();
        case 'capitalize': return text.replace(/\b\w/g, l => l.toUpperCase());
        default: return text;
    }
};

// Space under the lowest textbox
export const bottomMargin = (size) => (size === '9:16' ? 106 : 31);

// Heights of all textboxes, from the lowest up. The banner sits on top of them.
export function measureTextboxes(ctx, post, slide) {
    const {
        fontSize: globalFontSize, fontFamily: globalFontFamily, fontWeight: globalFontWeight,
        fontStyle: globalFontStyle, textCase: globalTextCase,
    } = post.textStyle;
    const textBoxHeights = [];

    slide.textElements.forEach((el) => {
        // Use global settings if not using custom settings
        const rawFontSize = el.useCustomSettings ? el.fontSize : globalFontSize;
        const fontSize = (typeof rawFontSize === 'number' && !isNaN(rawFontSize) && rawFontSize > 0) ? rawFontSize : 40;
        const fontFamily = el.useCustomSettings ? (el.fontFamily || 'Helvetica Neue') : globalFontFamily;
        const fontStyle = el.useCustomSettings ? (el.fontStyle || 'normal') : globalFontStyle;
        const fontWeight = el.useCustomSettings ? (el.fontWeight || 'normal') : globalFontWeight;
        const textCase = el.useCustomSettings ? (el.textCase || 'default') : globalTextCase;

        // Skip calculation if fontSize is invalid
        if (typeof rawFontSize !== 'number' || isNaN(rawFontSize) || rawFontSize <= 0) {
            textBoxHeights.push({ height: 0, marginBottom: 0 });
            return;
        }

        ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
        const lineHeight = fontSize * 1.2;
        const paddingVertical = 40;

        const transformedText = measuredTextCase(displayText(el, slide), textCase);
        const textMargin = 30;
        const availableTextWidth = 965 - (textMargin * 2);

        const wrapText = (text, maxWidth) => {
            const paragraphs = text.split('\n');
            const allLines = [];
            paragraphs.forEach(paragraph => {
                if (paragraph.trim() === '') {
                    allLines.push('');
                    return;
                }
                const mdSegs = parseMarkdown(paragraph);
                let lineWidth = 0;
                let lineHasWords = false;
                const flushLine = () => { allLines.push('x'); lineWidth = 0; lineHasWords = false; };
                for (const seg of mdSegs) {
                    const segWeight = seg.bold ? 'bold' : fontWeight;
                    const segStyle = seg.italic ? 'italic' : fontStyle;
                    ctx.font = `${segStyle} ${segWeight} ${fontSize}px ${fontFamily}`;
                    for (const word of seg.text.split(' ')) {
                        if (word === '') continue;
                        const prefix = lineHasWords ? ' ' : '';
                        const w = ctx.measureText(prefix + word).width;
                        if (lineHasWords && lineWidth + w > maxWidth) {
                            flushLine();
                            lineWidth = ctx.measureText(word).width;
                            lineHasWords = true;
                        } else {
                            lineWidth += w;
                            lineHasWords = true;
                        }
                    }
                }
                if (lineHasWords) flushLine();
            });
            return allLines;
        };

        const lines = wrapText(transformedText, availableTextWidth);
        const totalTextHeight = lines.length * lineHeight;
        const rectHeight = totalTextHeight + paddingVertical * 2;

        textBoxHeights.push({
            height: rectHeight,
            marginBottom: post.textBoxMargin
        });
    });

    return textBoxHeights;
}

// Draws the textboxes from the bottom of the slide up
export async function drawTextboxes(ctx, dimensions, post, slide, { renderTextWithEmoji, measureTextWithEmoji }) {
    const {
        fontSize: globalFontSize, color: globalColor, fontFamily: globalFontFamily, fontWeight: globalFontWeight,
        fontStyle: globalFontStyle, textAlign: globalTextAlign, textCase: globalTextCase,
    } = post.textStyle;
    const { textElements, showBanner } = slide;
    let currentBottomY = dimensions.height - bottomMargin(post.size);

    for (let index = 0; index < textElements.length; index++) {
        const el = textElements[index];
        // Use global settings if not using custom settings
        const rawFontSize = el.useCustomSettings ? el.fontSize : globalFontSize;
        const fontSize = (typeof rawFontSize === 'number' && !isNaN(rawFontSize) && rawFontSize > 0) ? rawFontSize : 40;
        const fontFamily = el.useCustomSettings ? (el.fontFamily || 'Helvetica Neue') : globalFontFamily;
        const fontStyle = el.useCustomSettings ? (el.fontStyle || 'normal') : globalFontStyle;
        const fontWeight = el.useCustomSettings ? (el.fontWeight || 'normal') : globalFontWeight;
        const textCase = el.useCustomSettings ? (el.textCase || 'default') : globalTextCase;
        const textAlign = el.useCustomSettings ? (el.textAlign || 'left') : globalTextAlign;
        const color = el.useCustomSettings ? (el.color || '#ffffff') : globalColor;

        // Skip rendering if fontSize is invalid
        if (typeof rawFontSize !== 'number' || isNaN(rawFontSize) || rawFontSize <= 0) {
            continue;
        }

        ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
        const lineHeight = fontSize * 1.2;
        const paddingVertical = 40; // Top and bottom padding
        const textMargin = 30; // Margin inside the textbox for text

        // Apply text case transformation
        const transformedText = transformTextCase(displayText(el, slide), textCase);

        const wrapMarkdownSegments = (text, maxWidth) => {
            const paragraphs = text.split('\n');
            const allLines = [];
            paragraphs.forEach(paragraph => {
                if (paragraph.trim() === '') {
                    allLines.push([{ text: '', bold: false, italic: false }]);
                    return;
                }
                const mdSegs = parseMarkdown(paragraph);
                let lineSegs = [];
                let lineWidth = 0;
                const flushLine = () => { allLines.push(lineSegs); lineSegs = []; lineWidth = 0; };
                for (const seg of mdSegs) {
                    const segWeight = seg.bold ? 'bold' : fontWeight;
                    const segStyle = seg.italic ? 'italic' : fontStyle;
                    ctx.font = `${segStyle} ${segWeight} ${fontSize}px ${fontFamily}`;
                    for (const word of seg.text.split(' ')) {
                        if (word === '') continue;
                        const hasContent = lineWidth > 0 || lineSegs.length > 0;
                        const prefix = hasContent ? ' ' : '';
                        const w = ctx.measureText(prefix + word).width;
                        if (hasContent && lineWidth + w > maxWidth) {
                            flushLine();
                            lineSegs = [{ text: word, bold: seg.bold, italic: seg.italic }];
                            lineWidth = ctx.measureText(word).width;
                        } else {
                            const last = lineSegs[lineSegs.length - 1];
                            if (last && last.bold === seg.bold && last.italic === seg.italic) {
                                last.text += prefix + word;
                            } else {
                                lineSegs.push({ text: prefix + word, bold: seg.bold, italic: seg.italic });
                            }
                            lineWidth += ctx.measureText(prefix + word).width;
                        }
                    }
                }
                if (lineSegs.length > 0) flushLine();
            });
            return allLines;
        };

        // Calculate available width for text (textbox width minus margins)
        const availableTextWidth = 965 - (textMargin * 2);
        const mdLines = wrapMarkdownSegments(transformedText, availableTextWidth);

        // Calculate text block dimensions
        const totalTextHeight = mdLines.length * lineHeight;

        // Set fixed width to 965px
        let textBoxWidth = 965;

        // Rectangle dimensions
        const rectHeight = totalTextHeight + paddingVertical * 2;

        // Calculate stacked position from bottom to top
        const rectX = dimensions.width / 2 - textBoxWidth / 2;
        const rectY = currentBottomY - rectHeight;

        // Update currentBottomY for next textbox (add margin)
        currentBottomY = rectY - post.textBoxMargin;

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
        const isTopTextbox = index === textElements.length - 1;
        if (showBanner && isTopTextbox) {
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

        if (showBanner && isTopTextbox) {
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
                    const segWeight = seg.bold ? 'bold' : fontWeight;
                    const segStyle = seg.italic ? 'italic' : fontStyle;
                    ctx.font = `${segStyle} ${segWeight} ${fontSize}px ${fontFamily}`;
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

                // Draw each segment with its styling
                let currentX = startX;
                for (const seg of lineSegments) {
                    const segWeight = seg.bold ? 'bold' : fontWeight;
                    const segStyle = seg.italic ? 'italic' : fontStyle;
                    ctx.font = `${segStyle} ${segWeight} ${fontSize}px ${fontFamily}`;
                    ctx.textAlign = 'left';

                    const width = await renderTextWithEmoji(seg.text, currentX, lineY, fontSize, fontFamily);
                    currentX += width;
                }
            }
        };

        await renderLines();
    }
}
