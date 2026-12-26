// The publishing log: every attempt to send something to Buffer, kept for 30 days. Passwords and keys are never logged.
//
// Each attempt has its own key and is written once, so two people publishing at once can't overwrite each other. What
// happened to a post afterwards is stored under that post's own key. Nothing here may ever make publishing fail.
import { json } from './http.js';

const TTL = 60 * 60 * 24 * 30;
const LIST_LIMIT = 100;
const REFRESH_LIMIT = 10; // posts whose state is asked from Buffer when the log is opened

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const count = (value) => (Number.isInteger(value) && value >= 0 && value < 1000 ? value : null);

const quietly = async (work) => {
  try {
    return await work();
  } catch (err) {
    console.error('Publishing log:', err.message);
    return null;
  }
};

export const logAttempt = (env, body, startedAt, results) => quietly(async () => {
  const at = Date.now();
  const about = body.log || {};
  const entry = {
    id: `${body.sendId}-${at}`, sendId: body.sendId, at, startedAt,
    name: text(about.name, 200) || 'Untitled post',
    slides: count(about.slides), images: count(about.images), uploadedAt: count(about.uploadedSecondsAgo) === null ? null : startedAt - about.uploadedSecondsAgo * 1000,
    dueAt: body.dueAt || null,
    results: Object.fromEntries(Object.entries(results).map(([service, r]) => [service, {
      ok: r.ok, postId: r.postId ?? null, error: r.ok ? null : text(r.error, 500), duplicate: !!r.duplicate,
    }])),
  };
  // Newest first: KV lists keys in alphabetical order
  const order = String(9_999_999_999_999 - at).padStart(13, '0');
  await env.MEDIA.put(`log:${order}:${body.sendId}`, JSON.stringify(entry), { expirationTtl: TTL });
});

const isFinal = (status) => status === 'sent' || status === 'error';

export const logPostState = (env, post) => quietly(async () => {
  if (!isFinal(post.status)) return;
  const key = `logstate:${post.id}`;
  if (await env.MEDIA.get(key)) return;
  const at = Date.parse(post.sentAt) || Date.now();
  await env.MEDIA.put(key, JSON.stringify({ status: post.status, at, link: post.link || null, error: post.error || null }), { expirationTtl: TTL });
});

// `getPost(id)` asks Buffer for the current state of a post
export async function readLog(env, getPost) {
  const { keys } = await env.MEDIA.list({ prefix: 'log:', limit: LIST_LIMIT });
  const entries = (await Promise.all(keys.map(({ name }) => env.MEDIA.get(name, 'json')))).filter(Boolean);
  let toRefresh = REFRESH_LIMIT;
  await Promise.all(entries.flatMap(entry => Object.values(entry.results).filter(r => r.postId).map(async (result) => {
    result.state = await env.MEDIA.get(`logstate:${result.postId}`, 'json');
    const isDue = !entry.dueAt || Date.parse(entry.dueAt) < Date.now();
    if (result.state || !isDue || toRefresh-- <= 0) return;
    const post = await getPost(result.postId);
    await logPostState(env, post);
    if (isFinal(post.status)) result.state = { status: post.status, at: Date.parse(post.sentAt) || Date.now(), link: post.link || null, error: post.error || null };
  })));
  return json({ entries });
}
