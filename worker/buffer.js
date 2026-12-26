import { isAuthorized, unauthorized } from './auth.js';
import { CORS_HEADERS, json } from './http.js';
import { logAttempt, logPostState, readLog } from './log.js';

const BUFFER_API = 'https://api.buffer.com';
const MEDIA_TTL = 60 * 60 * 24 * 30; // images must outlive the latest scheduled post
const MEDIA_MAX_BYTES = 10 * 1024 * 1024;
const MEDIA_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const SEND_RECORD_TTL = 60 * 60 * 24 * 7;
const MAX_SCHEDULE_DAYS = 28; // Buffer fetches images at publish time, so posts must go out before they expire
const SEND_ID = /^[\w-]{8,64}$/;
const SERVICES = ['twitter', 'bluesky', 'instagram'];

async function bufferQuery(env, query, variables) {
  const res = await fetch(BUFFER_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.BUFFER_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors?.length) {
    throw new Error(body.errors?.map(e => e.message).join('; ') || `Buffer API HTTP ${res.status}`);
  }
  return body.data;
}

// Maps service → channel id for connected channels
async function getChannels(env) {
  const { account } = await bufferQuery(env, 'query { account { organizations { id } } }');
  const channels = {};
  for (const org of account.organizations) {
    const data = await bufferQuery(
      env,
      'query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id service isDisconnected } }',
      { org: org.id },
    );
    for (const c of data.channels) {
      if (!c.isDisconnected && SERVICES.includes(c.service) && !channels[c.service]) channels[c.service] = c.id;
    }
  }
  return channels;
}

const CREATE_POST = `mutation($input: CreatePostInput!) {
  createPost(input: $input) {
    __typename
    ... on PostActionSuccess { post { id status dueAt } }
    ... on MutationError { message }
  }
}`;

const imageAssets = (urls) => urls.map(url => ({ image: { url } }));

function buildPostInput(service, channelId, payload) {
  const base = {
    channelId,
    schedulingType: 'automatic',
    mode: payload.dueAt ? 'customScheduled' : 'shareNow',
    needsApproval: false,
    ...(payload.dueAt && { dueAt: payload.dueAt }),
  };
  if (service === 'instagram') {
    const { caption, images } = payload.instagram;
    return {
      ...base,
      text: caption,
      assets: imageAssets(images),
      // Buffer has no 'carousel' type for Instagram: a post with several images becomes a carousel
      metadata: { instagram: { type: 'post', shouldShareToFeed: true } },
    };
  }
  // X and Bluesky: every post, including the first, goes in the thread; the top level mirrors the first post
  const thread = payload.thread.map(p => ({ text: p.text, assets: imageAssets(p.images) }));
  return { ...base, text: thread[0].text, assets: thread[0].assets, metadata: { [service]: { thread } } };
}

// Pictures are uploaded moments before Buffer downloads them, and can take up to a minute to reach every region. Buffer
// then refuses the post before creating anything, so trying again is safe.
const IMAGE_RETRY_WAITS = [5, 10, 20, 30];
const isImageError = (message) => /image|media/i.test(message || '') && /read|url|access|download/i.test(message);

async function createPost(env, input) {
  for (let attempt = 0; ; attempt++) {
    const { createPost: r } = await bufferQuery(env, CREATE_POST, { input });
    if (r.__typename === 'PostActionSuccess') return { ok: true, postId: r.post.id, status: r.post.status, dueAt: r.post.dueAt };
    const error = r.message || r.__typename;
    if (!isImageError(error) || attempt >= IMAGE_RETRY_WAITS.length) return { ok: false, error };
    await new Promise(resolve => setTimeout(resolve, IMAGE_RETRY_WAITS[attempt] * (env.RETRY_SECOND_MS ?? 1000)));
  }
}

const sendRecordKey = (sendId, service) => `send:${sendId}:${service}`;

function validateSend(body) {
  if (!SEND_ID.test(body?.sendId || '')) return 'Missing or invalid sendId';
  if (!Array.isArray(body.services) || !body.services.length || body.services.some(s => !SERVICES.includes(s))) return 'Invalid services';
  const isUrlList = (list) => Array.isArray(list) && list.every(u => typeof u === 'string' && u.startsWith('https://'));
  if (body.services.some(s => s !== 'instagram')) {
    if (!Array.isArray(body.thread) || !body.thread.length) return 'Missing thread';
    if (body.thread.some(p => typeof p.text !== 'string' || !isUrlList(p.images) || p.images.length > 4)) return 'Invalid thread post';
    // Buffer rejects empty thread items; never forward one
    const emptyAt = body.thread.findIndex(p => !p.text.trim() && !p.images.length);
    if (emptyAt !== -1) return `Thread post ${emptyAt + 1} is empty: it needs text or an image`;
  }
  if (body.services.includes('instagram')) {
    const ig = body.instagram;
    if (!ig || typeof ig.caption !== 'string' || !isUrlList(ig.images) || !ig.images.length || ig.images.length > 20) return 'Invalid Instagram post';
  }
  if (body.dueAt != null && !(Date.parse(body.dueAt) > Date.now())) return 'Scheduled time must be in the future';
  if (body.dueAt != null && Date.parse(body.dueAt) > Date.now() + MAX_SCHEDULE_DAYS * 86400e3) return `Posts can be scheduled at most ${MAX_SCHEDULE_DAYS} days ahead`;
  return null;
}

// Creates one post per requested service. A service that already succeeded for this sendId is not posted again,
// so retrying after a partial failure only resends what failed.
async function send(request, env) {
  const body = await request.json().catch(() => null);
  const invalid = validateSend(body);
  if (invalid) return json({ error: invalid }, 400);

  const startedAt = Date.now();
  const results = {};
  let channels;
  try {
    channels = await getChannels(env);
  } catch (err) {
    // Buffer can't be reached, so nothing was created
    for (const service of body.services) results[service] = { ok: false, error: err.message };
    await logAttempt(env, body, startedAt, results);
    return json({ error: err.message, results }, 502);
  }
  await Promise.all(body.services.map(async (service) => {
    const recordKey = sendRecordKey(body.sendId, service);
    const previous = await env.MEDIA.get(recordKey, 'json');
    if (previous) {
      results[service] = { ...previous, duplicate: true };
      return;
    }
    if (!channels[service]) {
      results[service] = { ok: false, error: `No connected ${service} channel in Buffer` };
      return;
    }
    try {
      results[service] = await createPost(env, buildPostInput(service, channels[service], body));
    } catch (err) {
      results[service] = { ok: false, error: err.message };
    }
    if (!results[service].ok) return;
    try {
      await env.MEDIA.put(recordKey, JSON.stringify(results[service]), { expirationTtl: SEND_RECORD_TTL });
    } catch (err) {
      // The post exists. Reporting a failure here would invite a retry that posts it twice.
      console.error('Could not record a sent post:', err.message);
    }
  }));
  await logAttempt(env, body, startedAt, results);
  return json({ results });
}

// Which platforms already accepted a send. For an editor that lost its connection while sending.
async function sent(request, env) {
  const sendId = new URL(request.url).searchParams.get('sendId') || '';
  if (!SEND_ID.test(sendId)) return json({ error: 'Missing or invalid sendId' }, 400);
  const found = await Promise.all(SERVICES.map(async service => [service, await env.MEDIA.get(sendRecordKey(sendId, service), 'json')]));
  return json({ results: Object.fromEntries(found.filter(([, record]) => record)) });
}

async function getPost(env, id) {
  try {
    const { post } = await bufferQuery(
      env,
      'query($id: PostId!) { post(input: { id: $id }) { id status sentAt externalLink error { message } } }',
      { id },
    );
    return { id, status: post.status, sentAt: post.sentAt, link: post.externalLink, error: post.error?.message || null };
  } catch (err) {
    return { id, status: 'unknown', error: err.message };
  }
}

async function status(request, env) {
  const ids = (new URL(request.url).searchParams.get('ids') || '').split(',').filter(Boolean).slice(0, 10);
  const posts = await Promise.all(ids.map(id => getPost(env, id)));
  await Promise.all(posts.map(post => logPostState(env, post)));
  return json({ posts });
}

export async function handleBuffer(request, env) {
  if (!(await isAuthorized(request, env))) return unauthorized();
  const { pathname } = new URL(request.url);
  if (pathname === '/buffer/check' && request.method === 'GET') return json({ ok: true });
  if (pathname === '/buffer/send' && request.method === 'POST') return send(request, env);
  if (pathname === '/buffer/sent' && request.method === 'GET') return sent(request, env);
  if (pathname === '/buffer/log' && request.method === 'GET') return readLog(env, (id) => getPost(env, id));
  if (pathname === '/buffer/status' && request.method === 'GET') return status(request, env);
  return json({ error: 'Not found' }, 404);
}

// POST /media uploads an image (password required); GET /media/<id>.<ext> serves it publicly, since Buffer
// only accepts public image URLs
export async function handleMedia(request, env) {
  const url = new URL(request.url);

  // HEAD matters: Buffer checks that an image is reachable with a HEAD request before publishing
  if (request.method === 'GET' || request.method === 'HEAD') {
    const id = url.pathname.match(/^\/media\/([0-9a-f-]{36})\.\w+$/)?.[1];
    const stored = id && (await env.MEDIA.getWithMetadata(`img:${id}`, 'arrayBuffer'));
    if (!stored?.value) return new Response(null, { status: 404, headers: CORS_HEADERS });
    const headers = {
      ...CORS_HEADERS,
      'Content-Type': stored.metadata?.type || 'image/jpeg',
      'Content-Length': String(stored.value.byteLength),
      'Cache-Control': 'public, max-age=2592000, immutable',
    };
    return new Response(request.method === 'HEAD' ? null : stored.value, { headers });
  }

  if (request.method !== 'POST' || url.pathname !== '/media') return json({ error: 'Not found' }, 404);
  if (!(await isAuthorized(request, env))) return unauthorized();
  const type = (request.headers.get('Content-Type') || '').split(';')[0];
  if (!MEDIA_TYPES[type]) return json({ error: 'Only JPEG, PNG and WebP images are accepted' }, 415);
  const data = await request.arrayBuffer();
  if (!data.byteLength || data.byteLength > MEDIA_MAX_BYTES) return json({ error: 'Image is empty or larger than 10 MB' }, 413);

  const id = crypto.randomUUID();
  await env.MEDIA.put(`img:${id}`, data, { expirationTtl: MEDIA_TTL, metadata: { type } });
  return json({ url: `${url.origin}/media/${id}.${MEDIA_TYPES[type]}` });
}
