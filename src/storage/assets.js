// Pictures used in posts, kept apart from the post data: { id, name, blob, url, image, width, height }.
// They never change after they are added, so undo and drafts can share them.
import { newId } from '../model/post';

const assets = new Map();
const listeners = new Set();

export const getAsset = (id) => assets.get(id) ?? null;
export const onAssetsChange = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const decode = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
};

// Throws when the file is not a picture this browser can read
export async function addAsset(blob, name, id = newId()) {
    if (assets.has(id)) return assets.get(id);
    const url = URL.createObjectURL(blob);
    try {
        const image = await decode(url);
        const asset = { id, name, blob, url, image, width: image.naturalWidth, height: image.naturalHeight };
        assets.set(id, asset);
        listeners.forEach(l => l());
        return asset;
    } catch {
        URL.revokeObjectURL(url);
        throw new Error(`“${name}” can’t be opened. Try a JPEG or PNG.`);
    }
}
