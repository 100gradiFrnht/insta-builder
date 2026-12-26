import { json } from './http.js';

const sha256 = async (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

// The team's posting password. Fails closed if the secret isn't set.
export async function isAuthorized(request, env) {
  const given = request.headers.get('X-Post-Password');
  if (!env.POST_PASSWORD || !given) return false;
  const [a, b] = await Promise.all([sha256(given), sha256(env.POST_PASSWORD)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

export const unauthorized = () => json({ error: 'Wrong or missing posting password' }, 401);
