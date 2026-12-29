// The open slide, large. Dragging and pinching move and zoom the photo or the background.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Expand, Grid3x3, RotateCw, Shrink, ZoomIn } from 'lucide-react';
import { ASPECT_RATIOS } from '../../utils/constants';
import { useSlideCanvas } from '../../drawing/useSlideCanvas';
import { useEditor } from '../../hooks/useEditor';
import { getAsset } from '../../storage/assets';
import { Button, Segmented, Slider, cx } from '../ui/controls';

export const ZOOM = { min: 0.1, max: 3 };
const clampZoom = (z) => Math.min(ZOOM.max, Math.max(ZOOM.min, z));

// What zoom, rotate, drag and pinch change: `target` is 'photo' or 'background'
export function usePlacement(target) {
    const { post, slide, dispatch } = useEditor();
    const usesPicture = slide.background.on && slide.background.source === 'picture' && slide.background.assetId;
    const active = target === 'background' && slide.background.on && slide.background.source !== 'color' ? 'background' : 'photo';
    const placement = slide[active];
    const asset = getAsset(active === 'photo' || !usesPicture ? slide.photo.assetId : slide.background.assetId);
    const set = (changes, group = `place-${slide.id}-${active}-${Object.keys(changes)}`) => dispatch({
        type: active === 'photo' ? 'setPhoto' : 'setBackground', slideId: slide.id, changes, group,
    });
    const fit = () => {
        if (!asset) return;
        // At zoom 1 the picture covers the slide; to fit, its longer side has to shrink to the slide
        const { width, height } = ASPECT_RATIOS[post.size];
        const ratio = (asset.width / asset.height) / (width / height);
        set({ zoom: clampZoom(Math.min(ratio, 1 / ratio)), x: 0, y: 0 }, null);
    };
    return {
        active, placement, asset, set, fit,
        fill: () => set({ zoom: 1, x: 0, y: 0 }, null),
        rotate: () => set({ rotation: (placement.rotation + 90) % 360 }, null),
        // The switch is always offered in "Fine-tune position"; next to the slide only when there are two pictures
        hasTwoPictures: !!usesPicture,
    };
}

function useGestures(element, scale, { placement, set, asset }) {
    const latest = useRef();
    latest.current = { scale, placement, set, asset };
    useEffect(() => {
        const el = element.current;
        const pointers = new Map();
        let start = null, step = 0;
        const middle = () => {
            const all = [...pointers.values()];
            return {
                x: all.reduce((n, p) => n + p.x, 0) / all.length, y: all.reduce((n, p) => n + p.y, 0) / all.length,
                distance: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0,
            };
        };
        const restart = () => { start = pointers.size ? { ...middle(), placement: latest.current.placement } : null; };
        const down = (e) => {
            if (!latest.current.asset || (e.pointerType === 'mouse' && e.button !== 0)) return;
            e.preventDefault();
            el.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.size === 1) step++; // everything until the last finger lifts is one step to undo
            restart();
        };
        const move = (e) => {
            if (!pointers.has(e.pointerId)) return;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const now = middle();
            const { scale: s, set: change } = latest.current;
            change({
                x: Math.round(start.placement.x + (now.x - start.x) / s),
                y: Math.round(start.placement.y + (now.y - start.y) / s),
                ...(start.distance > 0 && { zoom: clampZoom(start.placement.zoom * now.distance / start.distance) }),
            }, `gesture-${step}`);
        };
        const up = (e) => { if (pointers.delete(e.pointerId)) restart(); };
        const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
        Object.entries(events).forEach(([name, handler]) => el.addEventListener(name, handler));
        return () => Object.entries(events).forEach(([name, handler]) => el.removeEventListener(name, handler));
    }, [element]);
}

export function Stage({ target, setTarget, safeArea, setSafeArea, compact }) {
    const { post, slide, slideIndex, assetsVersion } = useEditor();
    const { width, height } = ASPECT_RATIOS[post.size];
    const box = useRef(null);
    const canvas = useRef(null);
    const [space, setSpace] = useState({ width: 0, height: 0 });
    useLayoutEffect(() => {
        const measure = () => setSpace({ width: box.current.clientWidth, height: box.current.clientHeight });
        const observer = new ResizeObserver(measure);
        observer.observe(box.current);
        measure();
        return () => observer.disconnect();
    }, [compact]);
    const scale = Math.max(0.05, Math.min(space.width / width, space.height / height));
    const placement = usePlacement(target);
    // Drawn at the size it is shown, which looks sharper than letting the browser shrink it
    const pixels = Math.min(width, Math.round(width * scale * window.devicePixelRatio));
    useSlideCanvas(canvas, post, slide, { safeArea, redrawKey: `${assetsVersion} ${pixels}` });
    useGestures(canvas, scale, placement);

    const picture = (
        <canvas
            ref={canvas}
            data-width={pixels}
            role="img"
            aria-label={`Slide ${slideIndex + 1}`}
            style={{ width: width * scale, height: height * scale }}
            className={cx('slide-canvas bg-black rounded-lg touch-none select-none', placement.asset && 'cursor-grab active:cursor-grabbing')}
        />
    );
    if (compact) {
        // As tall as a portrait slide on a phone; wide slides take less, so the settings get more room
        return (
            <div ref={box} className="flex justify-center px-4" style={{ height: `min(290px, 36dvh, calc((100vw - 2rem) * ${height / width}))` }}>{picture}</div>
        );
    }
    const { active, placement: { zoom } } = placement;
    // With little room the buttons only show their icons, and then the slider gets shorter
    const label = (text) => <span className={placement.hasTwoPictures ? '@max-[870px]:sr-only' : '@max-[640px]:sr-only'}>{text}</span>;
    const roomy = placement.hasTwoPictures && '@max-[600px]:hidden';
    return (
        <main className="@container flex min-w-0 flex-1 flex-col items-center justify-center gap-5 bg-gray-900 p-6">
            <div ref={box} className="flex w-full min-h-0 items-center justify-center" style={{ flex: `0 1 min(100%, calc((100vw - 32.5rem) * ${height / width}))` }}>{picture}</div>
            <div className="flex h-12 shrink-0 items-center gap-4 rounded-xl border border-gray-700 bg-gray-800 px-4 max-w-full" role="toolbar" aria-label="Picture position">
                {placement.hasTwoPictures && (
                    <Segmented label="What to move" value={active} onChange={setTarget} className="-ml-2.5 shrink-0 [&>button]:px-6 @max-[870px]:[&>button]:px-3" options={[{ value: 'photo', label: 'Photo' }, { value: 'background', label: 'Background' }]} />
                )}
                <div className={cx('flex min-w-0 items-center gap-4', !placement.asset && 'opacity-40')}>
                    <ZoomIn className={cx('size-[18px] shrink-0 text-gray-300', roomy)} aria-hidden />
                    <Slider hideLabel label="Zoom" min={ZOOM.min} max={ZOOM.max} step={0.01} value={zoom} display={`${Math.round(zoom * 100)}%`} onChange={z => set({ zoom: z })} className="w-40 min-w-12 shrink" />
                    <span className={cx('w-9 shrink-0 text-xs tabular-nums text-gray-200', roomy)} aria-hidden>{Math.round(zoom * 100)}%</span>
                </div>
                <div className="flex shrink-0 -mr-2.5">
                    <Button small variant="ghost" title="Fit" icon={Shrink} disabled={!placement.asset} onClick={placement.fit}>{label('Fit')}</Button>
                    <Button small variant="ghost" title="Fill" icon={Expand} disabled={!placement.asset} onClick={placement.fill}>{label('Fill')}</Button>
                    <Button small variant="ghost" title="Rotate" icon={RotateCw} disabled={!placement.asset} onClick={placement.rotate}>{label('Rotate')}</Button>
                    <Button small variant="ghost" title="Safe area" icon={Grid3x3} aria-pressed={safeArea} onClick={() => setSafeArea(!safeArea)} className={cx(safeArea && 'bg-blue-600! text-white')}>{label('Safe area')}</Button>
                </div>
            </div>
        </main>
    );
    function set(changes) { placement.set(changes); }
}
