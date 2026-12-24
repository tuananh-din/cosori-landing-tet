/**
 * Editor state: the working copy of the draft with undo/redo. Saving, publishing and everything else that involves
 * the server is in admin-draft-sync.mjs. Events: content, change, structure, replace, status.
 */
import { createDraftSync } from './admin-draft-sync.mjs';
import { getAt, setAt } from './admin-object-paths.mjs';
import { createUndoHistory } from './admin-undo-history.mjs';

export function createContentStore(api) {
  const listeners = new Map();
  const history = createUndoHistory();
  const state = {
    content: null, rev: 0, updatedAt: null, published: null, hasUnpublished: false,
    dirty: false, status: 'idle', error: '', conflictRev: null, publishing: false, replacing: false,
  };
  const emit = (event, detail) => listeners.get(event)?.forEach((fn) => fn(detail));
  const { edited, ...server } = createDraftSync({ api, state, history, emit });

  function touched(event, detail) {
    edited();
    emit(event, detail);
    emit('content', state.content);
  }
  /** Undo, redo and import: show another version of the content as an edit. */
  function show(content) {
    if (!content) return;
    state.content = content;
    touched('replace');
  }

  return {
    ...server, // load, save, publish, discard, restore, reload, forceOverwrite
    state,
    get content() { return state.content; },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);
    },
    get: (path) => getAt(state.content, path),
    /** Field edit. Typing into one field coalesces into a single undo step. */
    set(path, value, { structural = false } = {}) {
      if (Object.is(getAt(state.content, path), value)) return;
      history.remember(state.content, structural ? '' : path);
      setAt(state.content, path, value);
      touched(structural ? 'structure' : 'change', { path });
    },
    /** Structural edit (add / remove / reorder…): fn mutates the content in place. */
    mutate(fn, { path = '' } = {}) {
      history.remember(state.content);
      fn(state.content);
      touched('structure', { path });
    },
    importContent: (content) => { history.remember(state.content); show(content); },
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo: () => show(history.undo(state.content)),
    redo: () => show(history.redo(state.content)),
  };
}
