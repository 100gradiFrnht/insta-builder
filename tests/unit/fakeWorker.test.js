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
