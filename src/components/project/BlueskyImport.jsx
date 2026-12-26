import { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { bannerFromPreset, createSlide, createTextbox } from '../../model/post';
import { useEditor } from '../../hooks/useEditor';
import { addAssetFromUrl, usePickPictures } from '../../hooks/useAddPicture';
import { findPresetForText, presetDots } from '../../utils/bannerPresets';
import { findThread, withoutLeadingEmoji } from '../../utils/bluesky';
import { Button, Segmented, TextField, cx } from '../ui/controls';
import { Dialog } from '../ui/Dialog';

export function BlueskyImport({ presets, onClose }) {
    const { slide, dispatchWithUndo, selectSlide } = useEditor();
    const { pick } = usePickPictures();
    const [link, setLink] = useState('');
    const [found, setFound] = useState(null);
    const [choice, setChoice] = useState(null); // index of a picture in the thread, or an uploaded asset
    const [layout, setLayout] = useState('slides');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const pictures = found?.posts.flatMap(p => p.pictures) ?? [];
    const find = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        setFound(null);
        try {
            const thread = await findThread(link);
            setFound(thread);
            setChoice(thread.posts.some(p => p.pictures.length) ? 0 : null);
        } catch (err) {
            setError(err.message);
        }
        setBusy(false);
    };

    const importThread = async () => {
        setBusy(true);
        setError('');
        const used = new Set();
        let failed = false;
        const assetOf = async (picture) => {
            if (!picture) return null;
            used.add(picture.url);
            try {
                return (await addAssetFromUrl(picture.url, 'bluesky-photo.jpg')).id;
            } catch {
                failed = true;
                return null;
            }
        };
        const chosen = typeof choice === 'number' ? pictures[choice] : null;
        const firstPhoto = chosen ? await assetOf(chosen) : choice?.id ?? null;

        const makeSlide = (posts, assetId) => {
            const blank = createSlide({ logo: slide.logo });
            // The first emoji picks the banner preset; without one it is the plain "Custom" banner
            const preset = findPresetForText(presets, posts[0].text) ?? presets.find(p => p.id === 'custom');
            const texts = posts.map(p => withoutLeadingEmoji(p.text)).filter(Boolean);
            return {
                ...blank,
                photo: { ...blank.photo, assetId },
                banner: preset ? bannerFromPreset(blank.banner, preset, presetDots(preset)) : blank.banner,
                textboxes: texts.map(t => createTextbox(t, slide.textboxes[0]?.style)),
            };
        };
        let slides;
        if (layout === 'one') {
            slides = [makeSlide(found.posts, firstPhoto)];
        } else {
            slides = [];
            for (const [i, p] of found.posts.entries()) {
                // The chosen photo goes on the first slide; the others get the picture of their own post
                const own = p.pictures.find(pic => !used.has(pic.url) && pic !== chosen);
                slides.push(makeSlide([p], i === 0 ? firstPhoto : await assetOf(own)));
            }
        }
        dispatchWithUndo({ type: 'importSlides', slideId: slide.id, slides, moreLink: found.moreLink, imported: pictures.filter(p => !used.has(p.url)) },
            failed ? 'Imported, but a photo couldn’t be loaded' : 'Imported from Bluesky');
        selectSlide(slides[0].id);
        onClose();
    };

    const tile = 'size-18 rounded-lg overflow-hidden border-2 p-0.5';
    return (
        <Dialog
            title="Import from Bluesky"
            subtitle="Fills your slides with the text and photo of a post"
            width={520}
            mobile="sheet"
            onClose={onClose}
            footer={<>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="primary" disabled={!found || busy} onClick={importThread}>{busy && found ? 'Importing…' : layout === 'one' || found?.posts.length === 1 ? 'Import as one slide' : 'Import as slides'}</Button>
            </>}
        >
            <div className="space-y-4">
                <form onSubmit={find} className="flex items-end gap-2">
                    <TextField label="Link to the post" placeholder="https://bsky.app/profile/…/post/…" value={link} onChange={setLink} className="flex-1" autoFocus />
                    <Button type="submit" disabled={busy || !link.trim()}>{busy && !found ? 'Finding…' : 'Find'}</Button>
                </form>
                {error && <p role="alert" className="text-red-300">{error}</p>}
                {found && (
                    <>
                        <div>
                            <h3 className="mb-2 font-semibold">Choose a photo</h3>
                            <div className="flex flex-wrap gap-2.5">
                                {pictures.map((p, i) => (
                                    <button key={p.url} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={choice === i} onClick={() => setChoice(choice === i ? null : i)} className={cx(tile, choice === i ? 'border-blue-300' : 'border-transparent')}>
                                        <img src={p.thumb} alt="" className="size-full rounded object-cover" />
                                    </button>
                                ))}
                                {choice?.url && <button type="button" aria-label="Your photo" aria-pressed className={cx(tile, 'border-blue-300')} onClick={() => setChoice(null)}><img src={choice.url} alt="" className="size-full rounded object-cover" /></button>}
                                <button type="button" aria-label="Upload another photo" onClick={() => pick(setChoice)} className="flex size-18 items-center justify-center rounded-lg border border-dashed border-gray-500 text-blue-300 hover:bg-gray-700"><ImagePlus className="size-5" aria-hidden /></button>
                            </div>
                        </div>
                        <div>
                            <h3 className="mb-2 font-semibold">{found.posts.length} post{found.posts.length === 1 ? '' : 's'} found</h3>
                            <ol className="space-y-2">
                                {found.posts.map((p, i) => (
                                    <li key={i} className="flex gap-3 rounded-lg bg-gray-900 px-3 py-3"><span className="text-xs leading-5 text-gray-400">{i + 1}</span><span className="line-clamp-3 min-w-0 break-words">{p.text || 'Photo only'}</span></li>
                                ))}
                            </ol>
                        </div>
                        {found.posts.length > 1 && (
                            <Segmented label="How to import" value={layout} onChange={setLayout} options={[{ value: 'slides', label: 'A slide for each post' }, { value: 'one', label: 'All on one slide' }]} />
                        )}
                    </>
                )}
            </div>
        </Dialog>
    );
}
