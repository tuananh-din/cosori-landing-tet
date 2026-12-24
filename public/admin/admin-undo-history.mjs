/** Undo/redo steps of the editor: JSON snapshots of the whole content, kept in memory only. */
const LIMIT = 80;
const COALESCE_MS = 900;

export function createUndoHistory() {
  let undoSteps = [];
  let redoSteps = [];
  let lastEdit = { path: '', at: 0 };

  /** Take the newest step of `from` and keep the current content in `to`. Null when there is no step left. */
  function travel(from, to, content) {
    if (!from.length) return null;
    to.push(JSON.stringify(content));
    lastEdit = { path: '', at: 0 };
    return JSON.parse(from.pop());
  }

  return {
    /** Call before an edit. Quick edits of one field (same path within COALESCE_MS) share one step. */
    remember(content, path = '') {
      const now = Date.now();
      if (path && path === lastEdit.path && now - lastEdit.at < COALESCE_MS) { lastEdit.at = now; return; }
      undoSteps.push(JSON.stringify(content));
      if (undoSteps.length > LIMIT) undoSteps.shift();
      redoSteps = [];
      lastEdit = { path, at: now };
    },
    clear() {
      undoSteps = [];
      redoSteps = [];
      lastEdit = { path: '', at: 0 };
    },
    canUndo: () => undoSteps.length > 0,
    canRedo: () => redoSteps.length > 0,
    undo: (content) => travel(undoSteps, redoSteps, content),
    redo: (content) => travel(redoSteps, undoSteps, content),
  };
}
