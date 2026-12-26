// Sends the post to Buffer and follows what happens on every platform.
//
// state.rows[service] = { state, text, link, error }
//   waiting · uploading · sending · checking   on its way
//   publishing                                  Buffer has it
//   posted · scheduled                          done
//   refused     Buffer never accepted it, so trying again is safe
//   failed      Buffer has the post but could not publish it: only Buffer may retry it
//   unknown     the connection dropped and we could not find out: check Buffer first
import { useCallback, useEffect, useRef, useState } from 'react';
import { newId } from '../model/post';
import { instagramCaption, isPhotoOnly, postsToSend } from '../model/social';
import { canvasToBlob, drawSlide } from '../drawing/drawSlide';
import { getAsset } from '../storage/assets';
import { checkPassword, compressPicture, fetchPostStatuses, fetchSent, rememberPassword, sendPosts, uploadImage } from '../utils/bufferClient';

const POLL_EVERY = 4000;
const POLL_TIMES = 45;
// How long the Worker may still be busy with a request whose connection dropped: it retries slow pictures for a minute
const CHECK_WAITS = [2, 8, 20, 25, 25];
const wait = (seconds) => new Promise(resolve => setTimeout(resolve, seconds * 1000 * (window.__publishSpeed ?? 1)));

const drawPicture = async (post, picture) => {
    if (picture.type === 'asset') return compressPicture(getAsset(picture.assetId).image);
    const slide = post.slides.find(s => s.id === picture.slideId);
    const photo = isPhotoOnly(picture, slide) && getAsset(slide.photo.assetId);
    return compressPicture(photo ? photo.image : await drawSlide(post, slide, { hidden: picture.hidden }));
};

export const isDone = (rows) => Object.values(rows).every(r => ['posted', 'scheduled', 'refused', 'failed', 'unknown'].includes(r.state));

export function usePublish() {
    const [state, setState] = useState(null); // null until something is sent: { rows, dueAt }
    const [error, setError] = useState('');
    const run = useRef({ sendId: newId(), uploaded: new Map() }).current; // one per opened preview
    const mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

    const setRows = useCallback((services, row) => setState(s => (s ? { ...s, rows: { ...s.rows, ...Object.fromEntries(services.map(id => [id, typeof row === 'function' ? row(id) : row])) } } : s)), []);

    const follow = useCallback(async (sent, password) => {
        let pending = Object.entries(sent);
        for (let i = 0; i < POLL_TIMES && pending.length && mounted.current; i++) {
            await wait(POLL_EVERY / 1000);
            const posts = await fetchPostStatuses(pending.map(([, r]) => r.postId), password).catch(() => []);
            for (const [service, r] of pending) {
                const post = posts.find(p => p.id === r.postId);
                if (post?.status === 'sent') setRows([service], { state: 'posted', link: post.link });
                if (post?.status === 'error') setRows([service], { state: 'failed', error: post.error || 'Buffer gave no reason' });
            }
            pending = pending.filter(([, r]) => !['sent', 'error'].includes(posts.find(p => p.id === r.postId)?.status));
        }
        setRows(pending.map(([service]) => service), { state: 'posted', text: 'Sent to Buffer, not confirmed yet' });
    }, [setRows]);

    const showResults = useCallback((services, results, dueAt, password) => {
        setRows(services, (service) => {
            const r = results[service];
            if (!r?.ok) return { state: 'refused', error: r?.error || 'The post didn’t arrive' };
            return dueAt ? { state: 'scheduled' } : { state: 'publishing' };
        });
        const accepted = Object.fromEntries(services.filter(s => results[s]?.ok).map(s => [s, results[s]]));
        if (!dueAt && Object.keys(accepted).length) follow(accepted, password);
    }, [setRows, follow]);

    // After a dropped connection: asks the Worker what it recorded before anyone may try again
    const check = useCallback(async (services, dueAt, password) => {
        setRows(services, { state: 'checking' });
        let results = null;
        for (const seconds of CHECK_WAITS) {
            await wait(seconds);
            results = await fetchSent(run.sendId, password).catch(() => results);
            if (results && services.every(s => results[s])) break;
        }
        if (results) showResults(services, results, dueAt, password);
        else setRows(services, { state: 'unknown' });
    }, [run, setRows, showResults]);

    const publish = useCallback(async (post, { services, dueAt, password }) => {
        const threadServices = services.filter(s => s !== 'instagram');
        const thread = threadServices.length ? postsToSend(post) : [];
        const threadPictures = thread.flatMap(p => p.pictures);
        const withInstagram = services.includes('instagram');
        setError('');
        setState(s => ({ dueAt, rows: { ...s?.rows, ...Object.fromEntries(services.map(id => [id, { state: 'waiting' }])) } }));

        const upload = async (key, draw) => {
            if (!run.uploaded.has(key)) run.uploaded.set(key, await uploadImage(await draw(), password));
            return run.uploaded.get(key);
        };
        // Pictures are described by their content, so changing something between two tries uploads a new picture
        const slideKey = (id) => JSON.stringify([post.size, post.eventLogo, post.slides.find(s => s.id === id)]);
        const pictureKey = (p) => JSON.stringify(p) + (p.type === 'slide' ? slideKey(p.slideId) : '');
        const instagramPictures = [];
        try {
            await checkPassword(password);
            for (const [i, picture] of threadPictures.entries()) {
                setRows(threadServices, { state: 'uploading', text: `Uploading image ${i + 1} of ${threadPictures.length}` });
                await upload(pictureKey(picture), () => drawPicture(post, picture));
            }
            if (threadServices.length) setRows(threadServices, { state: 'waiting' });
            if (withInstagram) {
                for (const [i, slide] of post.slides.entries()) {
                    setRows(['instagram'], { state: 'uploading', text: `Uploading image ${i + 1} of ${post.slides.length}` });
                    instagramPictures.push(await upload(`instagram${slideKey(slide.id)}`, async () => canvasToBlob(await drawSlide(post, slide), 'image/jpeg', 0.92)));
                }
            }
        } catch (err) {
            // Nothing was sent yet
            if (err.status === 401) { setState(null); setError(err.message); } else setRows(services, { state: 'refused', error: err.message });
            return;
        }
        rememberPassword(password);
        setRows(services, { state: 'sending' });
        try {
            const { results } = await sendPosts({
                sendId: run.sendId, services, dueAt,
                thread: thread.map(p => ({ text: p.text, images: p.pictures.map(pic => run.uploaded.get(pictureKey(pic))) })),
                ...(withInstagram && { instagram: { caption: instagramCaption(post).text, images: instagramPictures } }),
                log: { name: post.name, slides: post.slides.length, images: new Set([...threadPictures.map(pictureKey), ...instagramPictures]).size, uploadedSecondsAgo: 0 },
            }, password);
            showResults(services, results, dueAt, password);
        } catch (err) {
            if (err.body?.results) showResults(services, err.body.results, dueAt, password);
            else if (err.status >= 400 && err.status < 500) setRows(services, { state: 'refused', error: err.message });
            else await check(services, dueAt, password); // no answer: it may have been sent
        }
    }, [run, setRows, showResults, check]);

    return { state, error, publish, check, dismiss: () => setState(null) };
}
