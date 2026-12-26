import { isAuthorized, unauthorized } from './auth.js';
import { CORS_HEADERS, json } from './http.js';

// Event logos shared by the team: { version, updatedAt, logos }. logos is null until someone first saves.
// Reading is open; changing needs the posting password. Files have no expiry date and are never deleted, so an
// earlier version of the list can always be restored.
const LIST_KEY = 'logos';
const HISTORY_KEY = 'logos:history';
const HISTORY_LIMIT = 20;
const MAX_LIST_BYTES = 200_000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

// The type comes from the first bytes, not from what the sender says. SVGs can contain scripts and are not accepted.
const fileType = (bytes) => {
  const text = (from, to) => String.fromCharCode(...bytes.slice(from, to));
  if (text(1, 4) === 'PNG' && bytes[0] === 0x89) return { type: 'image/png', ext: 'png' };
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  return null;
};

const isLogo = (l) => l && typeof l === 'object' && [l.id, l.name, l.group].every(v => typeof v === 'string' && v)
  && typeof l.scale === 'number' && typeof l.file?.id === 'string';

async function list(request, env) {
  const current = (await env.PRESETS.get(LIST_KEY, 'json')) || { version: 0, updatedAt: null, logos: null };
  if (request.method === 'GET') {
    return json(new URL(request.url).searchParams.has('history') ? (await env.PRESETS.get(HISTORY_KEY, 'json')) || [] : current);
  }
  if (request.method !== 'PUT') return json({ error: 'Method not allowed' }, 405);
  if (!(await isAuthorized(request, env))) return unauthorized();

  const raw = await request.text();
  if (raw.length > MAX_LIST_BYTES) return json({ error: 'Logo list too large' }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  if (!Array.isArray(body?.logos) || !body.logos.every(isLogo)) return json({ error: 'Invalid logo list' }, 400);
  // Reject saves based on a stale copy so concurrent editors don't silently overwrite each other
  if (body.baseVersion !== current.version) return json({ error: 'conflict', ...current }, 409);

  const next = { version: current.version + 1, updatedAt: new Date().toISOString(), logos: body.logos };
  if (current.logos) {
    const history = (await env.PRESETS.get(HISTORY_KEY, 'json')) || [];
    await env.PRESETS.put(HISTORY_KEY, JSON.stringify([current, ...history].slice(0, HISTORY_LIMIT)));
  }
  await env.PRESETS.put(LIST_KEY, JSON.stringify(next));
  return json(next);
}

async function files(request, env, pathname) {
  if (request.method === 'GET') {
    const id = pathname.match(/^\/logos\/files\/([0-9a-f-]{36}\.(?:png|webp))$/)?.[1];
    const stored = id && (await env.MEDIA.getWithMetadata(`logo:${id}`, 'arrayBuffer'));
    if (!stored?.value) return new Response(null, { status: 404, headers: CORS_HEADERS });
    return new Response(stored.value, {
      headers: { ...CORS_HEADERS, 'Content-Type': stored.metadata.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' },
    });
  }
  if (request.method !== 'POST' || pathname !== '/logos/files') return json({ error: 'Not found' }, 404);
  if (!(await isAuthorized(request, env))) return unauthorized();
  const data = await request.arrayBuffer();
  if (!data.byteLength || data.byteLength > MAX_FILE_BYTES) return json({ error: 'The logo is empty or larger than 5 MB' }, 413);
  const file = fileType(new Uint8Array(data, 0, Math.min(16, data.byteLength)));
  if (!file) return json({ error: 'Only PNG and WebP logos are accepted' }, 415);
  const id = `${crypto.randomUUID()}.${file.ext}`;
  await env.MEDIA.put(`logo:${id}`, data, { metadata: { type: file.type } });
  return json({ id });
}

export const handleLogos = (request, env) => {
  const { pathname } = new URL(request.url);
  return pathname === '/logos' ? list(request, env) : files(request, env, pathname);
};
