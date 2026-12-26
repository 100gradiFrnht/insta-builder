import { useCallback, useRef } from 'react';
import { renderSlide } from './renderSlide';

// Draws the open slide on the visible canvas. Each drawing is made off-screen and copied over when it is finished, so
// half-drawn slides never show. One runs at a time: changes made meanwhile are drawn right after, with the newest data.
// `getDrawing` returns renderSlide's arguments after `ctx`.
export function useSlideCanvas(canvasRef, getDrawing) {
    const latest = useRef(getDrawing);
    latest.current = getDrawing;
    const state = useRef({ running: null, again: false, buffer: null });

    return useCallback(() => {
        const s = state.current;
        if (s.running) {
            s.again = true;
            return s.running;
        }
        const run = async () => {
            do {
                s.again = false;
                const visible = canvasRef.current;
                if (!visible) return;
                s.buffer ??= document.createElement('canvas');
                s.buffer.width = visible.width;
                s.buffer.height = visible.height;
                await renderSlide(s.buffer.getContext('2d'), ...latest.current());
                // The size may have changed while drawing; the next round then draws the right one
                if (visible.width !== s.buffer.width || visible.height !== s.buffer.height) continue;
                const ctx = visible.getContext('2d');
                ctx.clearRect(0, 0, visible.width, visible.height);
                ctx.drawImage(s.buffer, 0, 0);
            } while (s.again);
        };
        s.running = run().finally(() => { s.running = null; });
        return s.running;
    }, [canvasRef]);
}
