// The team's event logos. Works like the banner presets: changes save by themselves and a version number keeps two
// people from overwriting each other. Changing them needs the posting password.
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLogos, saveLogos, savedPassword } from '../utils/bufferClient';

const SAVE_DELAY = 700;

// status: 'loading' | 'synced' | 'saving' | 'conflict' | 'error' | 'password' (it is missing or wrong)
export function useTeamLogos() {
    const [logos, setLogos] = useState(null);
    const [status, setStatus] = useState('loading');
    const version = useRef(null);
    const pending = useRef(null);
    const saving = useRef(false);
    const timer = useRef(null);
    const latest = useRef(null);

    const show = useCallback((list) => { latest.current = list; setLogos(list); }, []);
    const accept = useCallback((data) => { version.current = data.version; show(data.logos ?? []); }, [show]);

    const refresh = useCallback(async () => {
        try {
            const data = await fetchLogos();
            if (!pending.current) { accept(data); setStatus('synced'); }
        } catch {
            if (!latest.current) show([]); // the built-in logos work without the server
            setStatus('error');
        }
    }, [accept, show]);
    useEffect(() => { refresh(); }, [refresh]);

    const save = useCallback(async () => {
        if (!pending.current || saving.current) return;
        const list = pending.current;
        saving.current = true;
        setStatus('saving');
        try {
            const data = await saveLogos(version.current, list, savedPassword());
            version.current = data.version;
            if (pending.current === list) { pending.current = null; setStatus('synced'); }
        } catch (err) {
            if (err.status === 409) { pending.current = null; accept(err.body); setStatus('conflict'); } else setStatus(err.status === 401 ? 'password' : 'error');
            return;
        } finally {
            saving.current = false;
        }
        if (pending.current) save(); // more changes arrived meanwhile
    }, [accept]);

    const apply = useCallback((change) => {
        const next = change(latest.current);
        pending.current = next;
        show(next);
        setStatus('saving');
        clearTimeout(timer.current);
        timer.current = setTimeout(save, SAVE_DELAY);
    }, [save, show]);
    // `change` gets the current list and returns the new one. If the list could not be loaded before, it is loaded first:
    // saving without it would delete the team's logos.
    const update = useCallback((change) => {
        if (version.current !== null) return apply(change);
        return fetchLogos().then((data) => {
            if (version.current === null) accept(data);
            apply(change);
        }, () => { throw new Error('The team’s logos couldn’t be loaded, so nothing was changed. Try again.'); });
    }, [accept, apply]);

    // Closing the window right after typing must not lose the change
    useEffect(() => () => { clearTimeout(timer.current); save(); }, [save]);

    const retry = useCallback(() => (pending.current ? save() : refresh()), [save, refresh]);
    return { logos, status, update, retry };
}
