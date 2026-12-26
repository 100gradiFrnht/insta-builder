import { useState } from 'react';
import { Info, TriangleAlert, Upload } from 'lucide-react';
import { newId } from '../../model/post';
import { isPhotoOnly, slidePicture } from '../../model/social';
import { useEditor } from '../../hooks/useEditor';
import { addAssetFromUrl, usePickPictures } from '../../hooks/useAddPicture';
import { getAsset } from '../../storage/assets';
import { MAX_IMAGES_PER_POST } from '../../utils/socialPosts';
import { Button, cx } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { useToast } from '../ui/Toast';
import { PostPicture } from './ThreadPost';

// `thread` is the list of posts as shown, with their numbers
export function AddPictures({ entry, number, thread, onClose }) {
    const { post, dispatch } = useEditor();
    const { pick } = usePickPictures();
    const toast = useToast();
    const [chosen, setChosen] = useState([]); // keys, in the order they were ticked
    const [uploads, setUploads] = useState([]);
    const [busy, setBusy] = useState(false);
    const space = MAX_IMAGES_PER_POST - entry.pictures.length;

    const slideOf = (p) => post.slides.find(s => s.id === p.slideId);
    const has = (p) => entry.pictures.some(q => (p.type === 'slide' ? q.slideId === p.slideId
        // The photo of a slide that is here as "Photo only" is the same picture
        : q.assetId === p.assetId || (q.type === 'slide' && isPhotoOnly(q, slideOf(q)) && slideOf(q).photo.assetId === p.assetId)));
    const slides = post.slides.map((slide, i) => {
        const at = thread.find(t => t.pictures.some(p => p.slideId === slide.id));
        const picture = at?.pictures.find(p => p.slideId === slide.id) ?? slidePicture(slide.id);
        return { key: slide.id, name: `Slide ${i + 1}`, slide, picture, on: at && at.key !== entry.key && !at.removed ? at.number : null };
    });
    const photos = [
        ...post.slides.flatMap((s, i) => (s.photo.assetId && post.slides.findIndex(o => o.photo.assetId === s.photo.assetId) === i ? [{ assetId: s.photo.assetId, hint: `From slide ${i + 1}` }] : [])),
        ...uploads.map(a => ({ assetId: a.id, hint: 'Uploaded' })),
    ].map(({ assetId, hint }, i) => ({ key: assetId, name: `Photo ${i + 1}`, hint, src: getAsset(assetId).url, picture: { type: 'asset', assetId } }));
    const imported = post.imported.map((p, i) => ({ key: p.url, name: `Import ${i + 1}`, hint: 'From Bluesky', src: p.thumb, url: p.url }));
    const all = [...slides, ...photos, ...imported];

    const toggle = (key) => setChosen(c => (c.includes(key) ? c.filter(k => k !== key) : c.length < space ? [...c, key] : c));
    const add = async () => {
        setBusy(true);
        const pictures = [];
        for (const item of chosen.map(key => all.find(i => i.key === key))) {
            try {
                pictures.push(item.url ? { id: newId(), type: 'asset', assetId: (await addAssetFromUrl(item.url, 'bluesky-photo.jpg')).id } : { ...item.picture, id: item.picture.id ?? newId() });
            } catch (err) {
                toast.show(err.message, { icon: TriangleAlert });
            }
        }
        if (pictures.length) dispatch({ type: 'setPictures', key: entry.key, pictures: [...entry.pictures, ...pictures] });
        onClose();
    };

    const tile = ({ key, name, hint, picture, slide, src, on }) => {
        const added = picture && has(picture), ticked = added || chosen.includes(key);
        return (
            <label key={key} className={cx('w-26 space-y-1', added && 'opacity-60')}>
                <span className={cx('flex h-32 items-center justify-center overflow-hidden rounded-lg border-2 p-[3px]', ticked ? 'border-blue-300' : 'border-gray-600')}>
                    {slide ? <PostPicture picture={picture} width={post.size === '9:16' && !isPhotoOnly(picture, slide) ? 68 : 94} /> : <img src={src} alt="" className="max-h-full max-w-full rounded object-contain" />}
                </span>
                <span className="flex items-center gap-1.5 min-h-8"><input type="checkbox" checked={ticked} disabled={added || (!ticked && chosen.length >= space)} onChange={() => toggle(key)} className="size-5 accent-blue-600" /><span className="font-medium">{name}</span></span>
                <span className="block text-xs text-gray-400">{added ? 'Already added' : on ? `Now on post ${on}` : hint}</span>
            </label>
        );
    };
    const moving = slides.filter(s => s.on && chosen.includes(s.key));
    return (
        <Dialog
            title={`Add pictures to post ${number}`} subtitle={`Up to ${MAX_IMAGES_PER_POST} per post`} width={560} mobile="full" onClose={onClose}
            footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!chosen.length || busy} onClick={add}>{busy ? 'Adding…' : `Add ${chosen.length || ''} picture${chosen.length === 1 ? '' : 's'}`.replace('  ', ' ')}</Button></>}
        >
            <div className="space-y-5">
                <section><h3 className="mb-3 font-semibold">Your slides</h3><div className="flex flex-wrap gap-4">{slides.map(tile)}</div></section>
                <section>
                    <h3 className="mb-3 font-semibold">Photos</h3>
                    <div className="flex flex-wrap gap-4">
                        {[...photos, ...imported].map(tile)}
                        <button type="button" onClick={() => pick((added) => { setUploads(u => [...u, ...added]); setChosen(c => [...c, ...added.map(a => a.id)].slice(0, space)); }, { multiple: true })} className="flex h-32 w-26 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-gray-500 font-medium text-blue-300 hover:bg-gray-700"><Upload className="size-5" aria-hidden />Upload</button>
                    </div>
                </section>
                {moving.map(s => <p key={s.key} className="flex gap-2 text-xs text-gray-200"><Info className="size-4 shrink-0 text-gray-300" aria-hidden />{s.name} will move here from post {s.on}, so it isn’t posted twice.</p>)}
            </div>
        </Dialog>
    );
}
