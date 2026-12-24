/**
 * Everything the editor does with the server: autosave, publish, discard / restore, and the choice between two
 * versions when the draft was changed somewhere else. Works on the state of admin-content-store.mjs.
 */
const AUTOSAVE_MS = 2500;
const RETRY_MS = 10000;

/** True unless the server clearly said no (4xx): it may have done the work although the answer got lost. */
const mayBeDone = (err) => !(err.status >= 400 && err.status < 500);
const refusal = (status, message, data) => Object.assign(new Error(message), { status, data });

export function createDraftSync({ api, state, history, emit }) {
  const editor = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`; // this open admin page
  let seq = 0;
  let changeCount = 0;
  let timer = null;
  let requests = Promise.resolve();
  let waitingSave = null;

  function setStatus(status, error = '') {
    state.status = status;
    state.error = error;
    emit('status', state);
  }
  function schedule(ms = AUTOSAVE_MS) {
    clearTimeout(timer);
    timer = setTimeout(() => save().catch(() => {}), ms);
  }
  /** After a server call: show the given status, or save again soon when there is unsaved text. */
  function settle(status, ms) {
    setStatus(state.dirty ? 'dirty' : status);
    if (state.dirty) schedule(ms);
  }
  /** Sent with every write: which version it starts from and whose it is. The server decides (nextDraft in content-store.mjs). */
  function from() {
    seq += 1;
    return { baseRev: state.rev, editor, seq };
  }
  /** Server calls run one after another, so each one starts from the revision the previous one returned. */
  function inOrder(task) {
    const run = requests.then(task);
    requests = run.catch(() => {});
    return run;
  }
  /** Nothing is written while the owner still has to choose between two versions. */
  function stopInConflict() {
    if (state.status === 'conflict') throw refusal(409, 'Hãy xử lý xung đột phiên bản trước.', { currentRev: state.conflictRev });
  }
  function failed(err) {
    if (err.status === 409) {
      state.conflictRev = err.data?.currentRev ?? null;
      state.dirty = true; // the server has another version than the one on the screen
      setStatus('conflict', err.message);
    } else if (err.status === 401) {
      setStatus('dirty'); // the login form opens by itself and the app saves again right after it
    } else {
      setStatus('error', err.message);
      if (mayBeDone(err)) schedule(RETRY_MS); // trouble with the network or the server: try again by itself
    }
  }

  /** Every edit of the content on the screen ends up here. */
  function edited() {
    changeCount += 1;
    state.dirty = true;
    if (state.status !== 'conflict') setStatus('dirty');
    schedule();
  }
  /** Put a version from the server on the screen. */
  function show(server, { keepHistory }) {
    if (keepHistory) history.remember(state.content);
    else history.clear();
    Object.assign(state, {
      content: server.draft.content, rev: server.draft.rev, updatedAt: server.draft.updatedAt,
      published: server.published, hasUnpublished: server.hasUnpublishedChanges, dirty: false, conflictRev: null, replacing: false,
    });
    changeCount += 1;
    clearTimeout(timer);
    setStatus('saved');
    emit('replace');
    emit('content', state.content);
  }

  /** Save the draft if something changed. Calls made while a save is still waiting share that one. */
  function save() {
    waitingSave ??= inOrder(() => {
      waitingSave = null;
      return sendDraft();
    });
    return waitingSave;
  }
  async function sendDraft() {
    clearTimeout(timer);
    if (!state.dirty || state.status === 'conflict') return;
    const sent = changeCount;
    setStatus('saving');
    try {
      const res = await api.saveDraft(state.content, from());
      Object.assign(state, { rev: res.rev, updatedAt: res.updatedAt, published: res.published, hasUnpublished: res.hasUnpublishedChanges });
      state.dirty = changeCount !== sent;
      settle('saved');
    } catch (err) {
      failed(err);
      throw err;
    }
  }

  /** Publish the page exactly as it is at the click. Text typed while the request waits stays a draft. */
  async function publish() {
    if (state.replacing) throw refusal(423, 'Đang đổi sang phiên bản khác, chờ xong rồi bấm lại.');
    state.publishing = true; // from the click on, so a second click cannot publish twice
    const [content, at] = [structuredClone(state.content), changeCount];
    emit('status', state);
    return inOrder(() => sendPublish(content, at));
  }
  async function sendPublish(content, at) {
    clearTimeout(timer);
    try {
      stopInConflict();
      setStatus('publishing');
      const res = await api.publish(content, from());
      Object.assign(state, { rev: res.draft.rev, updatedAt: res.draft.updatedAt, published: res.published, publishing: false });
      state.dirty = changeCount !== at;
      state.hasUnpublished = state.dirty;
      settle('published');
      return res;
    } catch (err) {
      state.publishing = false;
      if (mayBeDone(err)) state.dirty = true; // the next save puts the draft right and tells which version is live
      if (err.status === 409) failed(err);
      else settle('saved');
      throw err;
    }
  }

  /** Show another version. Until it is there nothing can be published: it would be the version that is about to go. */
  function replace(load, onError) {
    state.replacing = true;
    emit('status', state);
    return inOrder(async () => {
      try {
        await load();
      } catch (err) {
        state.replacing = false;
        onError(err);
        throw err;
      }
    });
  }
  /** Discard and restore. No answer counts as not done: the text on the screen, maybe the only copy left, is saved again. */
  const replaceDraft = (call) => replace(async () => {
    stopInConflict();
    show(await call(from()), { keepHistory: true });
  }, (err) => {
    if (mayBeDone(err)) state.dirty = true;
    if (err.status === 409) failed(err);
    else settle('saved', RETRY_MS);
  });

  return {
    edited,
    load: (server) => show(server, { keepHistory: false }),
    save,
    publish,
    discard: () => replaceDraft((version) => api.discard(version)),
    restore: (id) => replaceDraft((version) => api.restoreRevision(id, version)),
    /** Conflict resolution "load the newest". If that fails, the question is still open. */
    reload: () => replace(async () => show(await api.getContent(), { keepHistory: false }), () => emit('status', state)),
    /** Conflict resolution "keep mine": replace the version the question was about, and only that one. */
    forceOverwrite() {
      const { conflictRev } = state;
      return inOrder(async () => {
        state.rev = conflictRev ?? (await api.getContent()).draft.rev;
        state.conflictRev = null;
        state.dirty = true;
        setStatus('dirty');
        await sendDraft(); // not save(): that would wait for this very task
      });
    },
  };
}
