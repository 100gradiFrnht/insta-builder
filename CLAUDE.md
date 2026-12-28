# escdiscord

A React 18 + Vite app that draws Instagram, X and Bluesky slides on a canvas for a Eurovision community and publishes
them through Buffer. A Cloudflare Worker in `worker/` stores shared presets, hosts pictures and talks to Buffer.
Plain JavaScript, no state library, no UI framework.

## Safety

- The live Worker holds the team's data. `PUT /presets` changes everyone's presets without a password, and
  `POST /buffer/send` publishes real posts. Never call either on the live Worker.
- `npm run dev` and all tests use a fake Worker. Production builds use the live one, **including `npm run preview`**.
- Never ask for, print, log or commit the posting password or the Buffer key.
- Two versions are live, sharing one Worker: the old one at `/insta-builder/`, pinned to a commit in
  `.github/workflows/deploy.yml`, and `main` at `/insta-builder/new/`.
- A push to `main` deploys the live site. Do not commit, push, merge, run `npm run deploy` or deploy the Worker unless
  asked. The Worker must keep working with the site that is live.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | The app with the fake Worker. Posting password: `test` |
| `npm test` | All tests |
| `npm run test:unit` | Vitest: post data, texts and the Worker |
| `npm run test:e2e` | Playwright: reference pictures and everything people do in the app |
| `npm run test:e2e:update` | Saves new reference pictures. Only for a change that is meant to look different |
| `npx playwright install chromium webkit` | Needed once per computer, and after updating Playwright |

`VITE_WORKER_URL` overrides the Worker address.

## Layout

- `src/App.jsx`: puts the bars, the slide, the settings and the windows together
- `src/model/`: the post as plain data (`post.js`), every change to it (`reducer.js`), undo (`history.js`) and the texts and
  pictures that get posted (`social.js`). Change post data only through reducer actions. Positions are in canvas units
- `src/storage/`: pictures (`assets.js`, referenced by id), the draft in IndexedDB, project files. `readPost` in
  `projectFile.js` rebuilds drafts and files field by field: **a new field has to be added there too, or it gets lost**
- `src/drawing/`: draws a slide. `renderSlide` uses only its arguments. `drawSlide` gives every drawing its own canvas
- `src/hooks/`: `useEditor` (the open post, for all components), exporting, publishing, team logos
- `src/components/`: by area. `ui/` has the shared controls, windows, menus and messages
- `src/utils/builtInLogos.js`: the official logos in `public/logos`, for everyone. The team's own logos are on the Worker, and
  so are its changes to official ones: an entry with the same id replaces it, `hidden` removes it. Never rename or reuse an id
- `src/utils/`: hashtags, dots and character counting, banner presets, calls to the Worker. The address is in `src/config.js`
- `worker/`: the Worker. `cors-proxy.js` routes to presets, logos and Buffer; `log.js` is the publishing log
- `dev/fake-worker.js`: runs the code in `worker/` with in-memory storage and a pretend Buffer
- `tests/e2e/cases.js`: every slide with a reference picture, in canvas units. `editor.js` loads a case into the app;
  when the app's data changes, change `editor.js` and keep the cases and pictures

## Rules that are easy to break

- A post must never be sent twice: a post Buffer has accepted is only retried inside Buffer, one `sendId` is used per
  opened preview, and a dropped connection is checked before anyone may retry (`usePublish.js`)
- A post keeps its own copy of its banner preset and event logo, so changes by the team never alter existing posts
- Uploaded SVG logos are converted to PNG in the browser. The Worker never stores or serves SVGs
- A failing publishing log must never make publishing fail

## Fake Worker

Make a channel fail, while `npm run dev` is running:

```bash
curl -X POST localhost:5173/__fake-worker/__settings -d '{"instagram": "rejected"}'
```

Values: `ok`, `rejected`, `disconnected`, `publish-error` (accepted by Buffer, then not published),
`image-late` (Buffer can't read the picture at first). Channels:
`twitter`, `bluesky`, `instagram`. `POST /__fake-worker/__settings?reset` starts over.

## Reference pictures

Compared pixel by pixel, and saved per operating system because each draws text differently. Only macOS pictures exist.
Tests run without internet: emoji and fonts come from `tests/e2e/fixtures`. A case with a new emoji needs its Twemoji
picture there.
