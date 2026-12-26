// The Worker for development and tests. It runs the real code in worker/ with in-memory storage and a pretend
// Buffer, so it behaves like the live one without touching the team's presets or publishing anything.
// Everything is forgotten when the dev server restarts.
import { AsyncLocalStorage } from 'node:async_hooks';
import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import worker from '../worker/cors-proxy.js';

export const FAKE_PASSWORD = 'test';
const PREFIX = '/__fake-worker';
const SERVICES = ['twitter', 'bluesky', 'instagram'];
// ok: accepted, then sent · rejected: Buffer refuses the post · disconnected: no such channel in Buffer ·
// publish-error: Buffer accepts the post, then fails to publish it · image-late: Buffer cannot read the picture at first
export const BEHAVIOURS = ['ok', 'rejected', 'disconnected', 'publish-error', 'image-late'];

// Cloudflare has this on crypto.subtle; Node does not
crypto.subtle.timingSafeEqual ??= (a, b) => timingSafeEqual(new Uint8Array(a), new Uint8Array(b));

// The Worker calls the global fetch. While a fake Worker handles a request, those calls go to its own pretend
// internet; every other fetch in this process is untouched.
const activeWorker = new AsyncLocalStorage();
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
    const instance = activeWorker.getStore();
    return instance ? instance.outgoingFetch(new Request(input, init)) : realFetch(input, init);
};

const memoryKV = () => {
    const entries = new Map();
    const read = (key, type) => {
        const value = entries.get(key)?.value ?? null;
        return type === 'json' && value !== null ? JSON.parse(value) : value;
    };
    return {
        get: async (key, type) => read(key, type),
        getWithMetadata: async (key, type) => ({ value: read(key, type), metadata: entries.get(key)?.metadata ?? null }),
        put: async (key, value, { metadata, expirationTtl } = {}) => { entries.set(key, { value, metadata, expirationTtl }); },
        list: async ({ prefix, limit }) => ({ keys: [...entries.keys()].filter(k => k.startsWith(prefix)).sort().slice(0, limit).map(name => ({ name })) }),
        entries,
    };
};

// `images`: 'live' downloads pictures for ?url= from the internet; 'offline' always answers with a test picture
export function createFakeWorker({ images = 'live' } = {}) {
    let env, behaviour, posts, imageErrors;

    const reset = () => {
        env = { PRESETS: memoryKV(), MEDIA: memoryKV(), POST_PASSWORD: FAKE_PASSWORD, BUFFER_API_KEY: 'fake', RETRY_SECOND_MS: 5 };
        imageErrors = 0;
        behaviour = Object.fromEntries(SERVICES.map(s => [s, 'ok']));
        posts = [];
    };
    reset();

    const buffer = ({ query, variables = {} }) => {
        if (query.includes('createPost')) {
            const { input } = variables;
            if (behaviour[input.channelId] === 'rejected') {
                return { createPost: { __typename: 'InvalidInputError', message: 'Invalid post: rejected by the fake Buffer' } };
            }
            if (behaviour[input.channelId] === 'image-late' && imageErrors++ < 2) {
                return { createPost: { __typename: 'InvalidInputError', message: 'Invalid post: Image could not be read from its URL.' } };
            }
            const post = { id: `fake-${posts.length + 1}`, input, checks: 0 };
            posts.push(post);
            return { createPost: { __typename: 'PostActionSuccess', post: { id: post.id, status: input.dueAt ? 'scheduled' : 'sending', dueAt: input.dueAt ?? null } } };
        }
        if (query.includes('channels(')) {
            return { channels: SERVICES.map(s => ({ id: s, service: s, isDisconnected: behaviour[s] === 'disconnected' })) };
        }
        if (query.includes('account')) return { account: { organizations: [{ id: 'fake-org' }] } };
        const post = posts.find(p => p.id === variables.id);
        if (!post) throw new Error('Post not found');
        post.checks += 1; // the first check still says "sending", like the real Buffer
        const status = post.input.dueAt ? 'scheduled' : post.checks < 2 ? 'sending' : behaviour[post.input.channelId] === 'publish-error' ? 'error' : 'sent';
        return { post: {
            id: post.id, status, sentAt: null,
            externalLink: status === 'sent' ? `https://example.com/${post.id}` : null,
            error: status === 'error' ? { message: 'The fake Buffer could not publish this post' } : null,
        } };
    };

    const outgoingFetch = async (request) => {
        const { hostname } = new URL(request.url);
        if (hostname === 'api.buffer.com') {
            try {
                return Response.json({ data: buffer(await request.json()) });
            } catch (err) {
                return Response.json({ errors: [{ message: err.message }] });
            }
        }
        if (hostname.endsWith('.workers.dev')) throw new Error('The fake Worker never contacts a live Worker');
        if (images === 'offline') {
            return new Response(await readFile(new URL('../tests/e2e/fixtures/photo-wide.png', import.meta.url)), { headers: { 'Content-Type': 'image/png' } });
        }
        return realFetch(request);
    };

    const setBehaviour = (changes) => {
        for (const [service, value] of Object.entries(changes)) {
            if (!SERVICES.includes(service) || !BEHAVIOURS.includes(value)) throw new Error(`Unknown setting ${service}: ${value}`);
            behaviour[service] = value;
        }
    };

    const instance = {
        outgoingFetch, reset, setBehaviour,
        get env() { return env; },
        get posts() { return posts.map(p => p.input); },
        fetch: (request) => activeWorker.run(instance, () => worker.fetch(request, env)),
    };
    return instance;
}

// Serves a fake Worker from the Vite dev server at /__fake-worker. Its settings:
//   GET  /__fake-worker/__settings          what it has received
//   POST /__fake-worker/__settings          {"instagram": "rejected"} changes how a channel behaves
//   POST /__fake-worker/__settings?reset    forgets everything
export function fakeWorkerPlugin() {
    return {
        name: 'fake-worker',
        apply: 'serve',
        configureServer(server) {
            const fake = createFakeWorker({ images: process.env.FAKE_WORKER_IMAGES });
            server.middlewares.use(PREFIX, async (req, res) => {
                try {
                    const chunks = [];
                    for await (const chunk of req) chunks.push(chunk);
                    const body = chunks.length ? Buffer.concat(chunks) : undefined;
                    let response;
                    if (req.url.startsWith('/__settings')) {
                        if (req.method === 'POST') {
                            if (req.url.includes('?reset')) fake.reset();
                            if (body) fake.setBehaviour(JSON.parse(body));
                        }
                        response = Response.json({ posts: fake.posts });
                    } else {
                        // https, like the live Worker: it only accepts https picture links when sending
                        response = await fake.fetch(new Request(new URL(req.url, 'https://fake-worker.test'), { method: req.method, headers: req.headers, body }));
                    }
                    res.writeHead(response.status, Object.fromEntries(response.headers));
                    res.end(Buffer.from(await response.arrayBuffer()));
                } catch (err) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ error: `Fake Worker: ${err.message}` }));
                }
            });
        },
    };
}
