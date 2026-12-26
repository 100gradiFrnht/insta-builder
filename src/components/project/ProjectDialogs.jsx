import { useState } from 'react';
import { Check, CircleAlert, FileUp, Info, Save, X } from 'lucide-react';
import { ASPECT_RATIOS } from '../../utils/constants';
import { isUntouched } from '../../model/post';
import { useEditor } from '../../hooks/useEditor';
import { downloadBlob } from '../../hooks/useExport';
import { createProjectFile, openProjectFile, projectFileName } from '../../storage/projectFile';
import { Button, TextField, cx } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { useToast } from '../ui/Toast';
import { SlideThumbnail } from '../editor/SlideCanvas';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function RenameDialog({ onClose }) {
    const { post, dispatch } = useEditor();
    const [name, setName] = useState(post.name);
    const save = (e) => {
        e.preventDefault();
        if (name.trim()) dispatch({ type: 'rename', name: name.trim() });
        onClose();
    };
    return (
        <Dialog title="Rename post" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="rename">Rename</Button></>}>
            <form id="rename" onSubmit={save}><TextField label="Name" value={name} onChange={setName} autoFocus onFocus={e => e.target.select()} maxLength={100} /></form>
        </Dialog>
    );
}

export function SaveProjectDialog({ presets, onClose }) {
    const { post } = useEditor();
    const toast = useToast();
    const [name, setName] = useState(projectFileName(post.name));
    const [busy, setBusy] = useState(false);
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const fileName = name.trim().replace(/\.json$/i, '') || 'post';
            downloadBlob(await createProjectFile(post, presets), `${fileName}.json`);
            toast.show('Project file saved', { icon: Check });
            onClose();
        } catch (err) {
            console.error(err);
            toast.show('The project file couldn’t be saved', { icon: CircleAlert });
            setBusy(false);
        }
    };
    const count = post.slides.length;
    const row = (Icon, text, color) => <li key={text} className="flex items-center gap-2.5 min-h-7"><Icon className={cx('size-4', color)} aria-hidden />{text}</li>;
    return (
        <Dialog
            title="Save project file"
            subtitle="Everything needed to keep editing, in one file"
            mobile="sheet"
            onClose={onClose}
            footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={Save} type="submit" form="save-project" disabled={busy}>{busy ? 'Saving…' : 'Save file'}</Button></>}
        >
            <form id="save-project" onSubmit={save} className="space-y-4">
                <TextField label="File name" value={name} onChange={setName} />
                <div>
                    <h3 className="font-semibold mb-1">Included</h3>
                    <ul>
                        {[
                            count === 1 ? 'The slide, with its photo' : count === 2 ? 'Both slides, with their photos' : `All ${count} slides, with their photos`,
                            'Text, banner and logo settings', 'Banner presets used in this post', 'Photo credit and More link', 'Texts you edited in the preview',
                        ].map(t => row(Check, t, 'text-blue-300'))}
                    </ul>
                </div>
                <div>
                    <h3 className="font-semibold mb-1">Not included</h3>
                    <ul>{['Posting password', 'Undo history'].map(t => row(X, t, 'text-gray-400'))}</ul>
                </div>
            </form>
        </Dialog>
    );
}

function DropZone({ onFile }) {
    const [over, setOver] = useState(false);
    const choose = () => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true });
        input.onchange = () => input.files[0] && onFile(input.files[0]);
        document.body.append(input);
        input.click();
        setTimeout(() => input.remove(), 60_000);
    };
    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]); }}
            className={cx('flex h-50 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-gray-900', over ? 'border-blue-300' : 'border-gray-500')}
        >
            <FileUp className="size-7 text-blue-300" aria-hidden />
            <span className="font-semibold">Drop the file here</span>
            <Button onClick={choose}>Choose file</Button>
        </div>
    );
}

export function OpenProjectDialog({ onClose, onGoToPresets }) {
    const { post, dispatchWithUndo, selectSlide } = useEditor();
    const [file, setFile] = useState(null); // { name, post, savedAt }
    const [error, setError] = useState(null);
    const [mode, setMode] = useState('replace');
    const [busy, setBusy] = useState(false);
    const hasWork = !isUntouched(post);

    const read = async (chosen) => {
        setBusy(true);
        setError(null);
        try {
            setFile({ name: chosen.name, ...(await openProjectFile(chosen)) });
        } catch (err) {
            setFile(null);
            setError(err);
        }
        setBusy(false);
    };
    const open = () => {
        if (!hasWork || mode === 'replace') {
            dispatchWithUndo({ type: 'replacePost', post: file.post }, 'Project opened');
            selectSlide(file.post.slides[0].id);
        } else {
            dispatchWithUndo({ type: 'appendPost', post: file.post }, `${plural(file.post.slides.length, 'slide')} added`);
        }
        onClose();
    };

    if (!file) {
        return (
            <Dialog title="Open project file" subtitle="Pick a .json saved from this editor" width={520} onClose={onClose}>
                {busy ? <p role="status" className="py-10 text-center text-gray-300">Opening…</p> : error ? (
                    <div className="space-y-4">
                        <div role="alert" className="flex gap-3 rounded-lg border border-red-300 p-3">
                            <CircleAlert className="size-5 shrink-0 text-red-300" aria-hidden />
                            <div><div className="font-semibold">{error.title ?? 'This file can’t be opened'}</div><p className="mt-1 text-gray-200">{error.message}</p></div>
                        </div>
                        <div className="flex gap-2 *:flex-1">
                            <Button onClick={() => setError(null)}>Choose another file</Button>
                            {error.kind === 'presets' && <Button onClick={onGoToPresets}>Go to Banner presets</Button>}
                            {error.kind === 'newer' && <Button onClick={() => window.location.reload()}>Refresh the page</Button>}
                        </div>
                    </div>
                ) : <DropZone onFile={read} />}
            </Dialog>
        );
    }
    const { post: other, savedAt } = file;
    const option = (value, title, hint) => (
        <label className={cx('flex items-center gap-3 rounded-lg border px-3 py-3', mode === value ? 'border-blue-600' : 'border-gray-600')}>
            <input type="radio" name="open-mode" checked={mode === value} onChange={() => setMode(value)} className="size-5 accent-blue-300" />
            <span><span className="block font-medium">{title}</span><span className="block text-xs text-gray-400">{hint}</span></span>
        </label>
    );
    return (
        <Dialog
            title="Open project file"
            subtitle="Check it’s the right one before it opens"
            width={520}
            mobile="sheet"
            onClose={onClose}
            footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={open}>Open project</Button></>}
        >
            <div className="space-y-4">
                <div className="flex items-center gap-3.5 rounded-lg border border-gray-600 bg-gray-900 p-3">
                    <SlideThumbnail post={other} slide={other.slides[0]} width={58} className="shrink-0" />
                    <div className="min-w-0 flex-1 space-y-0.5 text-xs text-gray-300">
                        <div className="truncate text-sm font-medium text-gray-100">{file.name}</div>
                        <div>{plural(other.slides.length, 'slide')} · {other.size} {ASPECT_RATIOS[other.size].name}</div>
                        {!Number.isNaN(savedAt.getTime()) && <div>Saved {formatDateTime(savedAt)}</div>}
                    </div>
                    <Button small onClick={() => setFile(null)}>Change</Button>
                </div>
                {hasWork && (
                    <fieldset className="space-y-2">
                        <legend className="mb-2 font-semibold">You already have a post open</legend>
                        {option('replace', 'Replace it', 'You can undo this right after')}
                        {option('append', 'Add the slides after mine', 'Keeps your post and its order')}
                    </fieldset>
                )}
                <p className="flex gap-2 text-xs text-gray-200"><Info className="size-4 shrink-0 text-gray-300" aria-hidden />This file brings its own banner presets. Your team’s shared list won’t change.</p>
            </div>
        </Dialog>
    );
}

export const formatDateTime = (date) => `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
