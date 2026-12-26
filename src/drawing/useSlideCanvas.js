import { useEffect, useRef } from 'react';
import { drawSlide } from './drawSlide';

// Keeps a visible canvas showing a slide. Every drawing is made off-screen and copied over when it is finished, so
// half-drawn slides never show. One runs at a time: changes made meanwhile are drawn right after, with the newest data.
// `delay` (ms) waits for a pause in the changes, so thumbnails don't slow down dragging.
export function useSlideCanvas(canvasRef, post, slide, { safeArea = false, hidden, redrawKey, delay = 0 } = {}) {
    const latest = useRef();
    latest.current = [post, slide, { safeArea, hidden }];
    const state = useRef({ running: false, again: false });

    useEffect(() => {
        const s = state.current;
        const draw = () => {
            s.again = true;
            if (s.running) return;
            s.running = true;
            (async () => {
                while (s.again) {
                    s.again = false;
                    const drawing = await drawSlide(...latest.current);
                    const visible = canvasRef.current;
                    if (!visible) return;
                    const width = Math.round(Number(visible.dataset.width) || drawing.width);
                    visible.width = width;
                    visible.height = Math.round(width * drawing.height / drawing.width);
                    const ctx = visible.getContext('2d');
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(drawing, 0, 0, visible.width, visible.height);
                }
            })().catch(err => console.error('Could not draw the slide:', err)).finally(() => { s.running = false; });
        };
        if (!delay || !s.drawn) { s.drawn = true; draw(); return; }
        const timer = setTimeout(draw, delay);
        return () => clearTimeout(timer);
    }, [canvasRef, post.size, post.eventLogo, slide, safeArea, hidden?.join(), redrawKey, delay]);
}
