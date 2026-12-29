// A plain color behind the photo: typed, suggested from the photo, or picked by clicking on the photo
import { useMemo, useRef, useState } from 'react';
import { ASPECT_RATIOS } from '../../utils/constants';
import { photoColors } from '../../utils/photoColors';
import { useEditor } from '../../hooks/useEditor';
import { getAsset } from '../../storage/assets';
import { Button, ColorField, cx } from '../ui/controls';
import { usePlacement } from './Stage';

function PickFromPhoto({ asset, colors, onPick }) {
    const [pointer, setPointer] = useState(null); // { x, y, color }
    const step = useRef(0);
    const follow = (e, pick) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)), y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
        const color = colors.at(x, y);
        setPointer(color && { x, y, color });
        if (pick && color) onPick(color, step.current);
    };
    return (
        <div>
            <div className="mb-1.5 text-xs text-gray-200">Click or drag on the photo to pick a color</div>
            <div className="flex justify-center rounded-lg bg-gray-900">
                <div
                    data-testid="pick-from-photo"
                    className="relative cursor-crosshair touch-none select-none"
                    onPointerDown={(e) => {
                        if (e.pointerType === 'mouse' && e.button !== 0) return;
                        e.preventDefault();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        step.current++; // a whole drag is one step to undo
                        follow(e, true);
                    }}
                    onPointerMove={e => follow(e, e.currentTarget.hasPointerCapture(e.pointerId))}
                    onPointerUp={(e) => { if (e.pointerType !== 'mouse') setPointer(null); }}
                    onPointerCancel={() => setPointer(null)}
                    onPointerLeave={() => setPointer(null)}
                >
                    <img src={asset.url} alt="The photo, to pick a color from" draggable={false} className="block max-h-52 max-lg:max-h-44 max-w-full rounded-lg" />
                    {pointer && (
                        // Above the pointer, so a finger doesn't cover it
                        <span
                            aria-hidden
                            className="pointer-events-none absolute size-10 -translate-x-1/2 -translate-y-[calc(100%+0.75rem)] rounded-full border-3 border-white shadow-lg shadow-black/60"
                            style={{ left: `${pointer.x * 100}%`, top: `${pointer.y * 100}%`, background: pointer.color }}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

export const FALLBACK_COLOR = '#1c2a4a'; // for slides without a photo
export const usePhotoColors = (asset) => useMemo(() => (asset ? photoColors(asset.image) : null), [asset]);

export function BackgroundColor({ colors, onChange }) {
    const { post, slide, dispatchWithUndo } = useEditor();
    const { photo, background } = slide;
    const asset = getAsset(photo.assetId);
    const { fit } = usePlacement('photo');
    const { width, height } = ASPECT_RATIOS[post.size];
    const sameShape = asset && Math.abs((asset.width / asset.height) / (width / height) - 1) < 0.01;
    const covered = asset && photo.zoom >= 1 && !photo.x && !photo.y;
    return (
        <>
            <div className="flex items-end gap-3">
                <ColorField label="Background color" className="flex-1" value={background.color ?? FALLBACK_COLOR} onChange={color => onChange(color, 'typed')} />
                {post.slides.length > 1 && <Button className="px-3" onClick={() => dispatchWithUndo({ type: 'useBackgroundEverywhere', slideId: slide.id }, 'Background used on all slides')}>Use on all slides</Button>}
            </div>
            {colors?.common.length > 0 && (
                <div role="group" aria-label="Colors from the photo" className="flex flex-wrap gap-2">
                    {colors.common.map(color => (
                        <button
                            key={color} type="button" aria-label={color.toUpperCase()} title={color.toUpperCase()} aria-pressed={color === background.color} onClick={() => onChange(color)}
                            className={cx('size-10 max-lg:size-11 rounded-lg border', color === background.color ? 'border-white ring-2 ring-blue-300' : 'border-gray-500 hover:border-gray-300')} style={{ background: color }}
                        />
                    ))}
                </div>
            )}
            {colors && <PickFromPhoto asset={asset} colors={colors} onPick={(color, step) => onChange(color, `pick-${step}`)} />}
            {covered && (
                <p className="text-xs text-gray-300">
                    The photo fills the slide and hides the color. {sameShape ? 'Zoom out to see it.' : <>Zoom out or <button type="button" onClick={fit} className="font-medium text-blue-300 hover:text-blue-200">fit the photo</button> to see it.</>}
                </p>
            )}
        </>
    );
}
