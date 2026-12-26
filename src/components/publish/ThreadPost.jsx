import { useState } from 'react';
import { ChevronDown, Copy, Ellipsis, ImagePlus, Images, Info, Pencil, RefreshCw, RotateCcw, SmilePlus, Trash2 } from 'lucide-react';
import { useEditor } from '../../hooks/useEditor';
import { slideEmoji } from '../../model/post';
import { isPhotoOnly } from '../../model/social';
import { LIMITS, MAX_IMAGES_PER_POST, countBluesky, countX, stripMarkdown } from '../../utils/socialPosts';
import { getAsset } from '../../storage/assets';
import { Button, Checkbox, IconButton, Segmented, cx, fieldClass } from '../ui/controls';
import { Menu, Popover } from '../ui/Menu';
import { useToast } from '../ui/Toast';
import { AutoTextarea } from '../editor/TextPanel';
import { SlideThumbnail } from '../editor/SlideCanvas';

export function PostPicture({ picture, width }) {
    const { post } = useEditor();
    const slide = post.slides.find(s => s.id === picture.slideId);
    const asset = getAsset(picture.type === 'asset' ? picture.assetId : isPhotoOnly(picture, slide) ? slide.photo.assetId : null);
    if (asset) return <img src={asset.url} alt="" style={{ width }} className="max-h-25 rounded object-contain" />;
    return <SlideThumbnail slide={slide} width={width} hidden={picture.hidden} />;
}

// Shown under a text that someone changed here
export function EditedNote({ edited, stale, onReset }) {
    if (!edited) return null;
    if (stale) {
        return (
            <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-gray-700 px-2.5 py-1.5 text-xs">
                <span className="flex items-center gap-1.5"><Info className="size-4 text-yellow-300" aria-hidden />The slide text has changed since your edit</span>
                <Button variant="link" icon={RefreshCw} onClick={onReset}>Use slide text</Button>
            </div>
        );
    }
    return (
        <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5"><Pencil className="size-3.5" aria-hidden />Edited</span>
            <Button variant="link" icon={RotateCcw} onClick={onReset}>Reset to slide text</Button>
        </div>
    );
}

export function EmojiPicker({ slide, presets }) {
    const { dispatch } = useEditor();
    const [typed, setTyped] = useState('');
    const emoji = slideEmoji(slide), own = slide.banner.preset.emoji;
    const set = (value) => dispatch({ type: 'setEmoji', slideId: slide.id, emoji: value });
    const suggestions = [...new Map(presets.filter(p => p.match).map(p => [p.match, p.name]))];
    return (
        <div className="flex items-center gap-2">
            {!emoji && slide.emoji === null && <span className="text-xs text-yellow-300 max-lg:hidden">No emoji yet</span>}
            <Popover
                align="end" width={300}
                trigger={props => (emoji
                    ? <Button small aria-label={`Emoji: ${emoji}`} {...props}>{emoji}<ChevronDown className="size-4 text-gray-300" aria-hidden /></Button>
                    : <Button small variant="outline" icon={SmilePlus} className={cx(slide.emoji === null && 'border-yellow-300!')} {...props}>Pick emoji</Button>)}
            >
                {close => (
                    <div className="space-y-2">
                        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) set(typed.trim()); setTyped(''); close(); }}>
                            <input data-autofocus aria-label="Type or paste an emoji" placeholder="Type or paste an emoji" value={typed} onChange={e => setTyped(e.target.value)} className={fieldClass} />
                            <Button type="submit" disabled={!typed.trim()}>Use</Button>
                        </form>
                        <div className="grid max-h-50 grid-cols-6 gap-1 overflow-y-auto">
                            {suggestions.map(([e, name]) => <button key={e} type="button" title={name} aria-label={name} onClick={() => { set(e === own ? null : e); close(); }} className={cx('size-10 max-lg:size-11 rounded-lg text-lg hover:bg-gray-700', e === emoji && 'bg-gray-700')}>{e}</button>)}
                        </div>
                        <Button small className="w-full" onClick={() => { set(''); close(); }}>No emoji</Button>
                    </div>
                )}
            </Popover>
        </div>
    );
}

// How a chosen picture looks on X and Bluesky
function PictureOptions({ picture, onChange, onRemove }) {
    const { post } = useEditor();
    const slide = picture.type === 'slide' && post.slides.find(s => s.id === picture.slideId);
    const remove = <IconButton small label="Remove this picture from the post" icon={Trash2} variant="dangerOutline" onClick={onRemove} />;
    if (!slide) return <div className="flex items-center justify-between gap-3 rounded-lg bg-gray-800 p-3"><span className="truncate">{getAsset(picture.assetId)?.name}</span>{remove}</div>;
    const photoOnly = isPhotoOnly(picture, slide);
    const boxes = slide.textboxes.map((t, i) => ({ ...t, name: `Textbox ${i + 1}` }));
    const hidden = boxes.filter(t => picture.hidden.includes(t.id));
    const names = hidden.length > 1 ? `${hidden.slice(0, -1).map(t => t.name).join(', ')} and ${hidden.at(-1).name}` : hidden[0]?.name;
    return (
        <div className="space-y-1 rounded-lg bg-gray-800 p-3">
            <div className="flex gap-2">
                <Segmented label="Picture" className="flex-1" value={photoOnly} disabled={!slide.photo.assetId} onChange={next => onChange({ photoOnly: next })} options={[{ value: false, label: 'Full slide' }, { value: true, label: 'Photo only' }]} />
                {remove}
            </div>
            {!photoOnly && boxes.map(t => (
                <Checkbox key={t.id} label={t.name} hint={stripMarkdown(t.text)} checked={!picture.hidden.includes(t.id)} onChange={on => onChange({ hidden: on ? picture.hidden.filter(h => h !== t.id) : [...picture.hidden, t.id] })} />
            ))}
            <p className="text-xs text-gray-400">
                {photoOnly ? 'The original photo, without text or logos. Instagram still shows the slide.'
                    : hidden.length ? `${names} ${hidden.length > 1 ? 'are' : 'is'} hidden on this picture. Instagram still shows ${hidden.length > 1 ? 'them' : 'it'}.` : 'Untick text you don’t want on this picture.'}
            </p>
        </div>
    );
}

export function ThreadPost({ entry, number, services, startOpen, onAddPictures }) {
    const { post, dispatch } = useEditor();
    const toast = useToast();
    const [openId, setOpenId] = useState(startOpen ? entry.pictures[0]?.id : null);
    const { key, pictures } = entry;
    const x = countX(entry.text), bluesky = countBluesky(entry.text);
    const setPictures = (next, group) => dispatch({ type: 'setPictures', key, pictures: next, group });
    const remove = () => {
        dispatch({ type: 'setPostRemoved', key, removed: true });
        toast.show(`Post ${number} removed from the thread`, { action: { label: 'Undo', onClick: () => dispatch({ type: 'setPostRemoved', key, removed: false }) } });
    };
    if (entry.removed) {
        return (
            <li className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-gray-600 px-3 py-2 text-gray-300">
                <span className="truncate">Removed: {entry.text || 'post without text'}</span>
                <Button variant="link" onClick={() => dispatch({ type: 'setPostRemoved', key, removed: false })}>Put back</Button>
            </li>
        );
    }
    const open = pictures.find(p => p.id === openId);
    const empty = !entry.text.trim() && !pictures.length;
    const onSlides = pictures.filter(p => p.type === 'slide').length;
    const counter = (label, count, limit) => <span className={cx(count > limit && 'text-red-300 font-semibold')}>{label} {count}/{limit}</span>;
    return (
        <li className="space-y-2.5 rounded-xl border border-gray-700 bg-gray-900 p-3" aria-label={`Post ${number}`}>
            <div className="flex items-center gap-2">
                <h4 className="flex-1 font-semibold">Post {number}</h4>
                <span className="text-xs tabular-nums text-gray-400">
                    <span className="max-lg:hidden">{services.includes('twitter') && counter('X', x, LIMITS.x)}{services.length > 1 && ' · '}{services.includes('bluesky') && counter('Bluesky', bluesky, LIMITS.bluesky)}</span>
                    <span className={cx('lg:hidden', x > LIMITS.x && 'text-red-300 font-semibold')}>{x} of {LIMITS.x}</span>
                </span>
                <Menu
                    align="end" width={240}
                    items={[
                        { label: 'Copy text', icon: Copy, onSelect: () => navigator.clipboard.writeText(entry.text).then(() => toast.show('Text copied'), () => toast.show('The text couldn’t be copied')) },
                        { label: 'Remove from thread', icon: Trash2, danger: true, onSelect: remove },
                    ]}
                    trigger={props => <IconButton small label={`Post ${number} options`} icon={Ellipsis} variant="ghost" className="-mr-1.5" {...props} />}
                />
            </div>
            <AutoTextarea aria-label={`Post ${number} text`} minRows={1} className="bg-gray-800!" value={entry.text} onChange={e => dispatch({ type: 'editPostText', key, text: e.target.value, group: `post-${key}` })} />
            <EditedNote edited={entry.edited} stale={entry.stale} onReset={() => dispatch({ type: 'resetPostText', key })} />
            {empty && <p className="text-xs text-yellow-300">Empty posts aren’t sent. Add text or a picture.</p>}
            {pictures.length === 0 ? <Button variant="link" icon={ImagePlus} className="text-sm! min-h-9 max-lg:min-h-11" onClick={onAddPictures}>Add pictures</Button> : (
                <>
                    <div className="flex items-center gap-2 min-h-9">
                        <span className="font-semibold">Pictures</span><span className="flex-1 text-xs text-gray-400">{pictures.length} of {MAX_IMAGES_PER_POST}</span>
                        {post.slides.length > 1 && <Button small icon={Images} disabled={pictures.length >= MAX_IMAGES_PER_POST || onSlides === post.slides.length} onClick={() => dispatch({ type: 'useAllSlides', key })}>Use all slides</Button>}
                    </div>
                    <div className="flex flex-wrap items-stretch gap-1.5">
                        {pictures.map((p, i) => (
                            <button key={p.id} type="button" aria-label={`Picture ${i + 1}, show options`} aria-expanded={p.id === openId} onClick={() => setOpenId(p.id === openId ? null : p.id)} className={cx('flex items-center rounded-lg border-2 p-[3px]', p.id === openId ? 'border-blue-300' : 'border-transparent hover:border-gray-600')}>
                                <PostPicture picture={p} width={64} />
                            </button>
                        ))}
                        {pictures.length < MAX_IMAGES_PER_POST && <button type="button" onClick={onAddPictures} className="flex min-h-22 w-18.5 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-500 text-xs font-medium text-blue-300 hover:bg-gray-700"><ImagePlus className="size-5" aria-hidden />Add</button>}
                    </div>
                    {open && (
                        <PictureOptions
                            picture={open}
                            onChange={changes => setPictures(pictures.map(p => (p === open ? { ...p, ...changes } : p)))}
                            onRemove={() => { setPictures(pictures.filter(p => p !== open)); setOpenId(null); }}
                        />
                    )}
                </>
            )}
        </li>
    );
}
