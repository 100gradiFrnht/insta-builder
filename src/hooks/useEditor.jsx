// The open post for the whole app: its data, undo, the slide on screen and the draft.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Check, History, TriangleAlert } from 'lucide-react';
import { createHistory, historyReducer } from '../model/history';
import { createPost, isUntouched } from '../model/post';
import { cleanUpAssets, loadDraft, saveDraft } from '../storage/drafts';
import { readPost } from '../storage/projectFile';
import { getAsset, onAssetsChange } from '../storage/assets';
import { useToast } from '../components/ui/Toast';

const EditorContext = createContext(null);
export const useEditor = () => useContext(EditorContext);

const SAVE_DELAY = 500;

// draftState: 'none' (nothing to save), 'saving', 'saved' or 'failed'
function useDraft(history, dispatch, slideId, setSlideId, newPost) {
    const toast = useToast();
    const [ready, setReady] = useState(false);
    const [state, setState] = useState('none');
    const { post } = history;
    const latest = useRef();
    latest.current = { post, slideId };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const draft = await loadDraft();
                if (cancelled) return;
                if (draft) {
                    const restored = readPost(draft.post, id => !!getAsset(id));
                    dispatch({ type: 'restore', post: restored });
                    setSlideId(draft.currentSlideId);
                    if (!isUntouched(restored)) {
                        setState('saved');
                        toast.show(draft.missing ? 'Your draft is back, but a picture is missing' : 'Your draft is back, as you left it', {
                            icon: draft.missing ? TriangleAlert : History, long: true, action: { label: 'Start fresh', onClick: newPost },
                        });
                    }
                }
                cleanUpAssets(latest.current.post).catch(() => {});
            } catch (err) {
                console.error('Could not open the draft:', err);
            }
            if (!cancelled) setReady(true);
        })();
        return () => { cancelled = true; };
        // Only once, when the app opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const untouched = useMemo(() => isUntouched(post), [post]);
    const failedBefore = useRef(false);
    const save = useCallback(async () => {
        const saving = latest.current;
        try {
            await saveDraft(saving.post, saving.slideId);
            failedBefore.current = false;
            if (latest.current.post === saving.post) setState(isUntouched(saving.post) ? 'none' : 'saved');
        } catch (err) {
            console.error('Could not save the draft:', err);
            setState('failed');
            if (!failedBefore.current) toast.show('Your draft can’t be saved in this browser. Save a project file to keep your work.', { icon: TriangleAlert, long: true });
            failedBefore.current = true;
        }
    }, [toast]);

    useEffect(() => {
        if (!ready) return;
        setState(s => (s === 'failed' ? s : 'saving'));
        const timer = setTimeout(save, SAVE_DELAY);
        return () => clearTimeout(timer);
    }, [ready, post, slideId, save]);

    // The browser asks before a refresh. Saving at the same moment covers people who leave anyway.
    useEffect(() => {
        if (untouched) return;
        const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
        const leave = () => { if (document.visibilityState === 'hidden') save(); };
        window.addEventListener('beforeunload', warn);
        document.addEventListener('visibilitychange', leave);
        return () => {
            window.removeEventListener('beforeunload', warn);
            document.removeEventListener('visibilitychange', leave);
        };
    }, [untouched, save]);

    return { ready, draftState: untouched && state !== 'failed' ? 'none' : state };
}

export function EditorProvider({ children }) {
    const toast = useToast();
    const [history, dispatch] = useReducer(historyReducer, null, () => createHistory(createPost()));
    const { post } = history;
    const [slideId, setSlideId] = useState(post.slides[0].id);
    const [assetsVersion, setAssetsVersion] = useState(0);
    useEffect(() => onAssetsChange(() => setAssetsVersion(v => v + 1)), []);

    // After undoing or deleting, the open slide may be gone: stay at the same place in the row
    const lastIndex = useRef(0);
    const found = post.slides.findIndex(s => s.id === slideId);
    const slideIndex = found >= 0 ? found : Math.min(lastIndex.current, post.slides.length - 1);
    lastIndex.current = slideIndex;
    const slide = post.slides[slideIndex];

    const undo = useCallback(() => dispatch({ type: 'undo' }), []);
    const redo = useCallback(() => dispatch({ type: 'redo' }), []);
    // For changes that remove or replace something: does it and offers to undo
    const dispatchWithUndo = useCallback((action, message) => {
        dispatch(action);
        toast.show(message, { icon: Check, action: { label: 'Undo', onClick: undo } });
    }, [toast, undo]);

    // A new post keeps the event logo of the last one
    const eventLogo = useRef();
    eventLogo.current = post.eventLogo;
    const newPost = useCallback(() => dispatchWithUndo({ type: 'replacePost', post: createPost({ eventLogo: eventLogo.current }) }, 'New post started'), [dispatchWithUndo]);

    const { ready, draftState } = useDraft(history, dispatch, slide.id, setSlideId, newPost);

    const value = useMemo(() => ({
        post, slide, slideIndex, selectSlide: setSlideId, dispatch, dispatchWithUndo, newPost, draftState, ready, assetsVersion,
        undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0,
    }), [post, slide, slideIndex, dispatchWithUndo, newPost, draftState, ready, assetsVersion, undo, redo, history.past.length, history.future.length]);

    useEffect(() => {
        const onKey = (e) => {
            if (!(e.metaKey || e.ctrlKey) || e.altKey || document.querySelector('dialog[open]')) return;
            const key = e.key.toLowerCase();
            if (key !== 'z' && key !== 'y') return;
            e.preventDefault();
            if (key === 'y' || e.shiftKey) redo(); else undo();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [undo, redo]);

    useEffect(() => {
        if (import.meta.env.DEV && window.__editorTest) {
            window.__editorTest.open = (next) => dispatch({ type: 'replacePost', post: next });
            window.__editorTest.post = post;
        }
    });

    return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}
