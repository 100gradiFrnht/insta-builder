import { useState } from 'react';
import { addAssetFromUrl } from '../../hooks/useAddPicture';
import { Button, TextField } from '../ui/controls';
import { Dialog } from '../ui/Dialog';

export function PhotoFromLink({ title = 'Add photo from a link', onAdd, onClose }) {
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const add = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            onAdd(await addAssetFromUrl(url.trim()));
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    };
    return (
        <Dialog
            title={title}
            onClose={onClose}
            footer={<>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="primary" type="submit" form="photo-link" disabled={busy || !/^https?:\/\/\S+/.test(url.trim())}>{busy ? 'Adding…' : 'Add photo'}</Button>
            </>}
        >
            <form id="photo-link" onSubmit={add}>
                <TextField label="Image link" type="url" placeholder="https://…" value={url} onChange={setUrl} autoFocus />
                {error && <p role="alert" className="mt-3 text-red-300">{error}</p>}
            </form>
        </Dialog>
    );
}
