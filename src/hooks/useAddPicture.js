import { useCallback, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { WORKER_URL } from '../config';
import { addAsset } from '../storage/assets';
import { useToast } from '../components/ui/Toast';

const nameFromUrl = (url) => {
    try {
        const last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '').split('@')[0];
        return /\.\w{3,4}$/.test(last) ? last : 'photo.jpg';
    } catch {
        return 'photo.jpg';
    }
};

// Pictures from other sites go through the Worker: browsers don't allow drawing them on a canvas otherwise
export async function addAssetFromUrl(url, name = nameFromUrl(url)) {
    const response = await fetch(`${WORKER_URL}?url=${encodeURIComponent(url)}`).catch(() => null);
    if (!response?.ok) throw new Error('This picture can’t be loaded from its site. Download it and upload it instead.');
    return addAsset(await response.blob(), name);
}

// Opens the file picker and adds the chosen pictures; problems are shown as a message
export function usePickPictures() {
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const pick = useCallback((onAdded, { multiple = false, accept = 'image/*' } = {}) => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
        input.onchange = async () => {
            setBusy(true);
            try {
                const added = [];
                for (const file of input.files) added.push(await addAsset(file, file.name));
                if (added.length) onAdded(multiple ? added : added[0]);
            } catch (err) {
                toast.show(err.message, { icon: TriangleAlert, long: true });
            } finally {
                setBusy(false);
            }
        };
        // Tests need to find the picker
        input.hidden = true;
        document.body.append(input);
        input.click();
        setTimeout(() => input.remove(), 60_000);
    }, [toast]);
    return { pick, busy };
}
