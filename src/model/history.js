// Undo and redo around the post reducer. Actions may carry `group`: actions with the same group close together, such as
// typing in one field or one drag, are undone in one go. `silent` changes (a preset edited by a teammate) are not steps.
import { postReducer } from './reducer';

const LIMIT = 100;
const GROUP_PAUSE = 1000;

export const createHistory = (post) => ({ past: [], post, future: [], group: null, at: 0 });

export const historyReducer = (state, { now = Date.now(), group = null, silent, ...action }) => {
    if (action.type === 'undo') {
        if (!state.past.length) return state;
        return { past: state.past.slice(0, -1), post: state.past.at(-1), future: [state.post, ...state.future], group: null, at: 0 };
    }
    if (action.type === 'redo') {
        if (!state.future.length) return state;
        return { past: [...state.past, state.post], post: state.future[0], future: state.future.slice(1), group: null, at: 0 };
    }
    if (action.type === 'restore') return createHistory(action.post); // a saved draft: nothing to undo yet
    const post = postReducer(state.post, action);
    if (post === state.post) return state;
    if (silent) return { ...state, post };
    const sameStep = group && group === state.group && now - state.at < GROUP_PAUSE && state.past.length;
    return { past: sameStep ? state.past : [...state.past, state.post].slice(-LIMIT), post, future: [], group, at: now };
};
