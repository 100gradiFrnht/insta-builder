// The unfinished post, kept in this browser. Pictures are stored once each, next to the post data.
import { assetIds } from '../model/post';
import { addAsset, getAsset } from './assets';

const DAY = 24 * 60 * 60 * 1000;
let opening;

const open = () => {
    opening ??= new Promise((resolve, reject) => {
        const request = indexedDB.open('escdiscord', 1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore('drafts');
            request.result.createObjectStore('assets');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        // Browsers sometimes never answer. The app waits for the draft, so give up at some point.
        setTimeout(() => reject(new Error('The browser storage does not answer')), 5000);
    });
    opening.catch(() => { opening = null; }); // try again next time
    return opening;
};

const inTransaction = async (mode, work) => {
    const db = await open();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(['drafts', 'assets'], mode);
        const result = work(tx.objectStore('drafts'), tx.objectStore('assets'));
        tx.oncomplete = () => resolve(result);
        tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage failed'));
    });
};
const read = async (store, key) => {
    const db = await open();
    return new Promise((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
};

const saved = new Set(); // asset ids already in storage

export async function saveDraft(post, currentSlideId) {
    const added = [...assetIds(post)].filter(id => !saved.has(id) && getAsset(id));
    // As plain bytes: Safari can't store Blobs in private windows
    const bytes = await Promise.all(added.map(id => getAsset(id).blob.arrayBuffer()));
    await inTransaction('readwrite', (drafts, files) => {
        added.forEach((id, i) => {
            const { blob, name } = getAsset(id);
            files.put({ data: bytes[i], type: blob.type, name, addedAt: Date.now() }, id);
        });
        drafts.put({ post, currentSlideId }, 'current');
    });
    added.forEach(id => saved.add(id));
}

export async function loadDraft() {
    const draft = await read('drafts', 'current');
    if (!draft) return null;
    const missing = [];
    await Promise.all([...assetIds(draft.post)].map(async (id) => {
        try {
            const { data, type, name } = await read('assets', id);
            await addAsset(new Blob([data], { type }), name, id);
            saved.add(id);
        } catch {
            missing.push(id);
        }
    }));
    return { ...draft, missing: missing.length };
}

export const clearDraft = () => inTransaction('readwrite', (drafts) => { drafts.delete('current'); });

// Removes old pictures the draft no longer uses. Recent ones stay: another tab may still be using them.
export const cleanUpAssets = (post) => {
    const used = assetIds(post);
    return inTransaction('readwrite', (drafts, files) => {
        files.openCursor().onsuccess = ({ target: { result: cursor } }) => {
            if (!cursor) return;
            if (!used.has(cursor.key) && Date.now() - cursor.value.addedAt > 2 * DAY) cursor.delete();
            cursor.continue();
        };
    });
};
