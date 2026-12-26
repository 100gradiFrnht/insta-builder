import { beforeEach, describe, expect, test } from 'vitest';
import { createFakeWorker, FAKE_PASSWORD } from '../../dev/fake-worker';
import { WORKER_URL } from '../../src/config';

let fake;
beforeEach(() => { fake = createFakeWorker({ images: 'offline' }); });

const call = async (path, { method = 'GET', body, password = FAKE_PASSWORD, type } = {}) => {
    const headers = { 'X-Post-Password': password, ...(type && { 'Content-Type': type }) };
    return fake.fetch(new Request(`https://fake-worker.test${path}`, { method, headers, body: body && !type ? JSON.stringify(body) : body }));
};
const json = async (...args) => (await call(...args)).json();
const send = (more) => json('/buffer/send', { method: 'POST', body: {
    sendId: 'send-0001', services: ['twitter', 'bluesky', 'instagram'],
    thread: [{ text: 'Hello', images: [] }], instagram: { caption: 'Hello', images: ['https://fake-worker.test/media/a.jpg'] }, ...more,
} });

test('development and tests do not use the live Worker', () => expect(WORKER_URL).toBe('/__fake-worker'));

test('refuses to contact a live Worker', async () => {
    const res = await createFakeWorker().fetch(new Request('https://fake-worker.test/?url=https://example.workers.dev/presets'));
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('never contacts a live Worker');
});

test('?url= returns a picture', async () => {
    const res = await call('/?url=https://cdn.example.com/a.jpg');
    expect([res.status, res.headers.get('content-type')]).toEqual([200, 'image/png']);
});

test('presets are saved, and a save based on an old version is refused', async () => {
    const put = (baseVersion) => call('/presets', { method: 'PUT', body: { baseVersion, presets: [{ id: 'custom' }] } });
    expect(await json('/presets')).toMatchObject({ version: 0, presets: null });
    expect((await put(0)).status).toBe(200);
    expect((await put(0)).status).toBe(409);
    expect(await json('/presets')).toMatchObject({ version: 1, presets: [{ id: 'custom' }] });
});

test('pictures can be uploaded and read back', async () => {
    const { url } = await json('/media', { method: 'POST', type: 'image/png', body: new Uint8Array([1, 2, 3]) });
    const res = await call(new URL(url).pathname);
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 3]);
});

describe('publishing', () => {
    test('needs the password', async () => {
        expect((await call('/buffer/check')).status).toBe(200);
        expect((await call('/buffer/check', { password: 'wrong' })).status).toBe(401);
    });
    test('success: accepted, then sent', async () => {
        const { results } = await send();
        expect(Object.values(results).map(r => r.ok)).toEqual([true, true, true]);
        const path = `/buffer/status?ids=${results.twitter.postId}`;
        expect((await json(path)).posts[0].status).toBe('sending');
        expect((await json(path)).posts[0]).toMatchObject({ status: 'sent', link: expect.stringContaining('https://') });
    });
    test('a rejected post and a disconnected channel fail on their own', async () => {
        fake.setBehaviour({ twitter: 'rejected', instagram: 'disconnected' });
        const { results } = await send();
        expect(results.twitter).toMatchObject({ ok: false, error: expect.stringContaining('rejected') });
        expect(results.instagram).toMatchObject({ ok: false, error: expect.stringContaining('No connected instagram channel') });
        expect(results.bluesky.ok).toBe(true);
    });
    test('Buffer can accept a post and then fail to publish it', async () => {
        fake.setBehaviour({ bluesky: 'publish-error' });
        const { results } = await send({ services: ['bluesky'] });
        const path = `/buffer/status?ids=${results.bluesky.postId}`;
        await json(path);
        expect((await json(path)).posts[0]).toMatchObject({ status: 'error', error: expect.any(String) });
    });
    test('the same send is never posted twice', async () => {
        await send();
        expect((await send()).results.twitter.duplicate).toBe(true);
        expect(fake.posts).toHaveLength(3);
    });
});

describe('when things go wrong while publishing', () => {
    test('a picture Buffer cannot read yet is tried again', async () => {
        fake.setBehaviour({ instagram: 'image-late' });
        expect((await send({ services: ['instagram'] })).results.instagram.ok).toBe(true);
        expect(fake.posts).toHaveLength(1);
    });
    test('an editor that lost its connection can ask what was sent', async () => {
        fake.setBehaviour({ instagram: 'rejected' });
        await send();
        expect(Object.keys((await json('/buffer/sent?sendId=send-0001')).results).sort()).toEqual(['bluesky', 'twitter']);
        expect((await json('/buffer/sent?sendId=send-9999')).results).toEqual({});
    });
    test('a post that was created counts as sent, even when it cannot be recorded', async () => {
        fake.env.MEDIA.put = async () => { throw new Error('storage is down'); };
        expect((await send({ services: ['twitter'] })).results.twitter.ok).toBe(true);
    });
});

describe('publishing log', () => {
    test('needs the password', async () => expect((await call('/buffer/log', { password: 'wrong' })).status).toBe(401));
    test('records successes and failures, newest first, and follows what happens next', async () => {
        fake.setBehaviour({ twitter: 'rejected', bluesky: 'publish-error' });
        await send({ log: { name: 'Rehearsals day 1', slides: 2, images: 3, uploadedSecondsAgo: 4 } });
        await new Promise(r => setTimeout(r, 3));
        await send({ sendId: 'send-0002', services: ['instagram'], dueAt: new Date(Date.now() + 3600e3).toISOString() });
        await json('/buffer/log');
        const { entries } = await json('/buffer/log');
        expect(entries.map(e => e.name)).toEqual(['Untitled post', 'Rehearsals day 1']);
        expect(entries[0].dueAt).toBeTruthy();
        expect(entries[1]).toMatchObject({ slides: 2, images: 3, results: {
            twitter: { ok: false, error: expect.stringContaining('rejected') },
            bluesky: { ok: true, state: { status: 'error', error: expect.any(String) } },
            instagram: { ok: true, state: { status: 'sent', link: expect.any(String) } },
        } });
    });
    test('records that Buffer could not be reached', async () => {
        fake.outgoingFetch = async () => { throw new Error('Buffer is down'); };
        expect((await call('/buffer/send', { method: 'POST', body: { sendId: 'send-0003', services: ['twitter'], thread: [{ text: 'a', images: [] }] } })).status).toBe(502);
        expect((await json('/buffer/log')).entries[0].results.twitter.error).toBe('Buffer is down');
    });
    test('keeps entries for 30 days, never the password, and never blocks publishing', async () => {
        await send();
        const stored = [...fake.env.MEDIA.entries].filter(([key]) => key.startsWith('log:'));
        expect(stored[0][1].expirationTtl).toBe(30 * 24 * 60 * 60);
        expect(JSON.stringify([...fake.env.MEDIA.entries])).not.toContain(`"${FAKE_PASSWORD}"`);
        const put = fake.env.MEDIA.put;
        fake.env.MEDIA.put = async (key, ...rest) => { if (key.startsWith('log')) throw new Error('no log'); return put(key, ...rest); };
        expect((await send({ sendId: 'send-0004' })).results.twitter.ok).toBe(true);
    });
});

describe('event logos', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const logo = { id: 'a', name: 'Eurovision 2027', group: 'Eurovision', flag: '', scale: 1, file: { id: 'x.png' } };
    const put = (body, password) => call('/logos', { method: 'PUT', body, password });
    test('anyone can read, only people with the password can change', async () => {
        expect(await json('/logos')).toMatchObject({ version: 0, logos: null });
        expect((await put({ baseVersion: 0, logos: [logo] }, 'wrong')).status).toBe(401);
        expect((await call('/logos/files', { method: 'POST', type: 'image/png', body: png, password: 'wrong' })).status).toBe(401);
        expect((await put({ baseVersion: 0, logos: [logo] })).status).toBe(200);
        expect((await json('/logos', { password: '' })).logos).toEqual([logo]);
    });
    test('a save based on an old version is refused, and earlier versions are kept', async () => {
        await put({ baseVersion: 0, logos: [logo] });
        expect((await put({ baseVersion: 0, logos: [] })).status).toBe(409);
        await put({ baseVersion: 1, logos: [] });
        expect((await json('/logos?history'))[0].logos).toEqual([logo]);
    });
    test('files are kept without an expiry date, and SVGs are refused whatever they claim to be', async () => {
        const { id } = await json('/logos/files', { method: 'POST', type: 'image/png', body: png });
        const res = await call(`/logos/files/${id}`, { password: '' });
        expect([res.status, res.headers.get('content-type')]).toEqual([200, 'image/png']);
        expect(fake.env.MEDIA.entries.get(`logo:${id}`).expirationTtl).toBeUndefined();
        expect((await call('/logos/files', { method: 'POST', type: 'image/png', body: '<svg onload="alert(1)"/>' })).status).toBe(415);
    });
});
