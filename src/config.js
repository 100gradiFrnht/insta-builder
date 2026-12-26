// The live Worker holds the team's shared presets and publishes real posts, so only production builds use it by
// default. Development and tests use the fake Worker that the dev server runs (dev/fake-worker.js).
const LIVE_WORKER_URL = 'https://escdiscord-cors-proxy.100gradifrnht.workers.dev';
const FAKE_WORKER_URL = '/__fake-worker';

export const WORKER_URL = import.meta.env.VITE_WORKER_URL
    || (import.meta.env.PROD ? LIVE_WORKER_URL : FAKE_WORKER_URL);
