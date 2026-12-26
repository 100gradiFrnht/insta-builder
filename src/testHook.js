// Development only: what the tests in tests/e2e use to load a slide without clicking. main.jsx leaves it out of
// production builds.
import { createPost, createSlide, createTextbox } from './model/post';
import { addAsset } from './storage/assets';
import { drawSlide, drawingReady } from './drawing/drawSlide';
import { DEFAULT_BANNER_PRESETS, presetDots } from './utils/bannerPresets';

window.__editorTest = {
    addAsset, createPost, createSlide, createTextbox, drawSlide, drawingReady, presetDots,
    defaultPresets: DEFAULT_BANNER_PRESETS,
    open: () => {}, // replaced by the editor
};
