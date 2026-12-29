import { useState } from 'react';
import { ImagePlus, Link, Upload } from 'lucide-react';
import { useEditor } from '../../hooks/useEditor';
import { usePickPictures } from '../../hooks/useAddPicture';
import { getAsset } from '../../storage/assets';
import { maxEventLogoScale } from '../../drawing/logo';
import { isDarkLogo } from '../../utils/builtInLogos';
import { Button, Collapse, Field, Heading, NumberInput, Section, Segmented, Slider, Switch, TextField, cx } from '../ui/controls';
import { BackgroundColor, FALLBACK_COLOR, usePhotoColors } from './BackgroundColor';
import { PhotoFromLink } from './PhotoFromLink';
import { ZOOM, usePlacement } from './Stage';

const NO_PLACEMENT = { zoom: 1, x: 0, y: 0, rotation: 0 };

function Picture({ asset, emptyText, onAdd, onRemove, aside, linkTitle }) {
    const { pick, busy } = usePickPictures();
    const [linkOpen, setLinkOpen] = useState(false);
    return (
        <div className="flex gap-3">
            {asset
                ? <img src={asset.url} alt="" className="size-18 shrink-0 rounded-lg object-cover bg-gray-900" />
                : <button type="button" aria-label="Upload a picture" onClick={() => pick(onAdd)} className="flex size-18 shrink-0 items-center justify-center rounded-lg border border-dashed border-gray-500 text-gray-300 hover:bg-gray-700"><ImagePlus className="size-5" aria-hidden /></button>}
            <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div className="flex min-h-7 items-center justify-between gap-2">
                    <span className={cx('truncate', !asset && 'text-gray-400')}>{asset?.name ?? emptyText}</span>
                    {aside}
                </div>
                <div className="flex gap-2">
                    <Button small icon={Upload} disabled={busy} onClick={() => pick(onAdd)}>{asset ? 'Replace' : 'Upload'}</Button>
                    <Button small icon={Link} onClick={() => setLinkOpen(true)}>Paste URL</Button>
                </div>
            </div>
            {linkOpen && <PhotoFromLink title={linkTitle} onAdd={(added) => { onAdd(added); setLinkOpen(false); }} onClose={() => setLinkOpen(false)} />}
        </div>
    );
}

function BackgroundSection({ target, setTarget, isDesktop }) {
    const { post, slide, dispatch, dispatchWithUndo } = useEditor();
    const { background } = slide;
    const set = (changes, group) => dispatch({ type: 'setBackground', slideId: slide.id, changes, group });
    const own = background.source === 'picture';
    const plain = background.source === 'color';
    const photoColors = usePhotoColors(background.on ? getAsset(slide.photo.assetId) : null);
    const picture = own ? getAsset(background.assetId) : null;
    const others = post.slides
        .map((s, i) => ({ id: s.id, number: i + 1, background: s.background }))
        .filter(s => s.id !== slide.id && s.background.on && s.background.source === 'picture' && getAsset(s.background.assetId));
    return (
        <Section>
            <div className="flex items-center justify-between min-h-6">
                <Heading>Background</Heading>
                <Switch label="Background" checked={background.on} onChange={on => set({ on })} />
            </div>
            {background.on && (
                <>
                    <Segmented
                        label="Background type" value={background.source}
                        onChange={source => set({ source, ...(source === 'color' && !background.color && { color: photoColors?.common[0] ?? FALLBACK_COLOR }) })}
                        options={[{ value: 'photo', label: 'Same photo' }, { value: 'picture', label: 'Other picture' }, { value: 'color', label: 'Color' }]}
                    />
                    {plain && <BackgroundColor colors={photoColors} onChange={(color, group) => set({ color }, group && `background-color-${slide.id}-${group}`)} />}
                    {own && (
                        <Picture
                            asset={picture}
                            emptyText="No picture yet"
                            linkTitle="Add background from a link"
                            onAdd={(asset) => { set({ assetId: asset.id, ...NO_PLACEMENT }); setTarget('background'); }}
                            aside={picture && post.slides.length > 1 && (
                                <Button variant="link" onClick={() => dispatchWithUndo({ type: 'useBackgroundEverywhere', slideId: slide.id }, 'Background used on all slides')}>Use on all slides</Button>
                            )}
                        />
                    )}
                    {own && others.length > 0 && (
                        <div>
                            <div className="mb-1.5 text-xs text-gray-200">Take from another slide</div>
                            <div className="flex flex-wrap gap-2">
                                {others.map(({ id, number, background: b }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => { dispatchWithUndo({ type: 'setBackground', slideId: slide.id, changes: { ...b } }, `Background taken from slide ${number}`); setTarget('background'); }}
                                        className={cx('flex items-center gap-2 rounded-lg border bg-gray-900 p-1 pr-3 text-xs font-medium hover:bg-gray-700', JSON.stringify(b) === JSON.stringify(background) ? 'border-blue-300 ring-1 ring-blue-300' : 'border-gray-500')}
                                    >
                                        <img src={getAsset(b.assetId).url} alt="" className="size-9 max-lg:size-11 rounded object-cover" />
                                        Slide {number}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {!plain && <Slider label="Blur strength" min={0} max={250} value={background.blur} onChange={blur => set({ blur }, `blur-${slide.id}`)} />}
                    {!isDesktop && picture && (
                        <div>
                            <div className="mb-1.5 text-xs text-gray-200" aria-hidden>Drag and pinch moves the</div>
                            <Segmented label="Drag and pinch moves the" value={target} onChange={setTarget} options={[{ value: 'photo', label: 'Photo' }, { value: 'background', label: 'Background' }]} />
                        </div>
                    )}
                </>
            )}
        </Section>
    );
}

function FineTune({ target, setTarget, isDesktop }) {
    const { post, slide, dispatch } = useEditor();
    const { active, placement, asset, set, fit, fill, rotate } = usePlacement(target);
    const row = (label, key, min, max, step, toShown = v => v, fromShown = v => v) => (
        <div className="flex items-end gap-3">
            <Slider label={label} min={min} max={max} step={step} value={placement[key]} display="" onChange={v => set({ [key]: v })} className="flex-1" />
            <NumberInput aria-label={label} value={toShown(placement[key])} min={toShown(min)} max={toShown(max)} onChange={v => set({ [key]: fromShown(v) })} className="w-19!" />
        </div>
    );
    const eventLogo = post.eventLogo.on && getAsset(post.eventLogo.assetId);
    const maxScale = eventLogo ? Math.floor(maxEventLogoScale(eventLogo, post.size) * 100 + 0.001) / 100 : 1;
    const logoScale = Math.min(post.eventLogo.scale, maxScale);
    return (
        <Section>
            <Collapse title="Fine-tune position" hint="Zoom, X, Y, rotation">
                {slide.background.on && slide.background.source !== 'color' && <Segmented label="What to move" value={active} onChange={setTarget} options={[{ value: 'photo', label: 'Photo' }, { value: 'background', label: 'Background' }]} />}
                {row('Zoom (%)', 'zoom', ZOOM.min, ZOOM.max, 0.01, v => Math.round(v * 100), v => v / 100)}
                {row('Left and right', 'x', -1000, 1000, 1)}
                {row('Up and down', 'y', -1000, 1000, 1)}
                {row('Rotation (°)', 'rotation', 0, 359, 1)}
                <div className="flex flex-wrap gap-2">
                    {!isDesktop && <><Button small disabled={!asset} onClick={fit}>Fit</Button><Button small disabled={!asset} onClick={fill}>Fill</Button><Button small disabled={!asset} onClick={rotate}>Rotate</Button></>}
                    <Button small onClick={() => set(NO_PLACEMENT, null)}>Reset position</Button>
                    {slide.photo.assetId && <Button small variant="dangerOutline" onClick={() => dispatch({ type: 'setPhoto', slideId: slide.id, changes: { assetId: null, ...NO_PLACEMENT } })}>Remove photo</Button>}
                </div>
                {eventLogo && (
                    <Slider label="Event logo size" min={0.5} max={maxScale} step={0.01} value={logoScale} display={`${Math.round(logoScale * 100)}%`} onChange={scale => dispatch({ type: 'setEventLogo', changes: { scale }, group: 'logo-size' })} />
                )}
            </Collapse>
        </Section>
    );
}

export function ImagePanel({ target, setTarget, onChooseLogo, isDesktop }) {
    const { post, slide, dispatch } = useEditor();
    const { eventLogo } = post;
    const logoAsset = getAsset(eventLogo.assetId);
    return (
        <>
            <Section>
                <Heading>Photo</Heading>
                <Picture
                    asset={getAsset(slide.photo.assetId)}
                    emptyText="No photo yet"
                    linkTitle="Add photo from a link"
                    onAdd={(asset) => { dispatch({ type: 'setPhoto', slideId: slide.id, changes: { assetId: asset.id, ...NO_PLACEMENT } }); setTarget('photo'); }}
                />
            </Section>
            <BackgroundSection target={target} setTarget={setTarget} isDesktop={isDesktop} />
            <Section>
                <Heading>Our logo</Heading>
                <Segmented label="Our logo" value={slide.logo} onChange={logo => dispatch({ type: 'setLogo', slideId: slide.id, logo })} options={[{ value: 'white', label: 'White' }, { value: 'black', label: 'Black' }, { value: 'off', label: 'Off' }]} />
            </Section>
            <Section>
                <div className="flex items-center justify-between min-h-6">
                    <Heading>Event logo</Heading>
                    <Switch
                        label="Event logo"
                        checked={eventLogo.on}
                        onChange={(on) => { if (on && !logoAsset) onChooseLogo(); else dispatch({ type: 'setEventLogo', changes: { on } }); }}
                    />
                </div>
                {eventLogo.on && logoAsset && (
                    <div className="flex items-center gap-3 rounded-lg border border-gray-600 bg-gray-900 p-2.5">
                        <img src={logoAsset.url} alt="" className={cx('h-11 w-22 shrink-0 rounded-md object-contain p-1', isDarkLogo(eventLogo.logoId) ? 'bg-gray-200' : 'bg-gray-600')} />
                        <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{eventLogo.name}</div>
                            <div className="text-xs text-gray-400">On all slides</div>
                        </div>
                        <Button small onClick={onChooseLogo}>Change</Button>
                    </div>
                )}
            </Section>
            <Section>
                <TextField label="Photo credit" placeholder="e.g. © Corinne Cumming / EBU" value={slide.photo.credit} onChange={credit => dispatch({ type: 'setPhoto', slideId: slide.id, changes: { credit }, group: `credit-${slide.id}` })} />
            </Section>
            <FineTune target={target} setTarget={setTarget} isDesktop={isDesktop} />
        </>
    );
}
