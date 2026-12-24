/**
 * Landing behaviours: mobile menu, dialogs, video + stories and dataLayer tracking (recipe filters
 * and motion effects live in their own modules). Uses event delegation so the admin live preview
 * can re-render any section without re-binding listeners (call refreshLanding after a render).
 */
import { renderStoryPov } from '../shared/landing-sections-video-recipes.mjs';
import {
  compareDialogHtml, contactDialogHtml, recipeDialogHtml, storyDialogHtml, storyProductsDialogHtml,
} from './landing-dialog-templates.mjs';
import { reducedMotion, setupMagnet, setupReveal } from './landing-motion-effects.mjs';
import { setRecipeFilter } from './landing-recipe-filter.mjs';

const state = { data: null, root: document, preview: false, bound: false, videoVisible: false, videoStopped: false };
const boundElements = new WeakSet();
let videoObserver = null;

export function track(event, payload = {}) {
  (window.dataLayer = window.dataLayer || []).push({ event, ...payload });
}

/** First call binds global listeners; later calls (preview re-renders) only re-hydrate. */
export function initLanding({ data, root = document, preview = false } = {}) {
  Object.assign(state, { data, root, preview });
  if (!state.bound) {
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    state.bound = true;
  }
  hydrate();
}

export function refreshLanding(data) {
  state.data = data;
  hydrate();
}

function hydrate() {
  setupReveal(state.root);
  setupMainVideo();
  setupMagnet(state.root);
  const dialog = dialogEl();
  if (dialog && !boundElements.has(dialog)) {
    boundElements.add(dialog);
    dialog.addEventListener('close', () => {
      if (dialog.open) return; // the event is async: another dialog may already be showing
      dialog.querySelector('[data-dialog-body]')?.replaceChildren();
      syncMainVideo();
    });
  }
}

const $ = (selector) => state.root.querySelector(selector);
const dialogEl = () => $('[data-landing-dialog]');
const filterRecipes = (filter) => setRecipeFilter(state.root, filter);

function openDialog(html) {
  const dialog = dialogEl();
  if (!dialog || !html) return;
  dialog.querySelector('[data-dialog-body]').innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  syncMainVideo();
}

function closeDialog() {
  const dialog = dialogEl();
  if (dialog?.open) dialog.close();
}

const ACTIONS = {
  menu(el) {
    const nav = el.closest('.site-header')?.querySelector('.site-nav');
    const open = nav?.classList.toggle('open');
    el.setAttribute('aria-expanded', String(Boolean(open)));
  },
  'recipe-group': (el) => filterRecipes({ group: el.dataset.group || '' }),
  'recipe-reset': () => filterRecipes({ group: '', device: '' }),
  recipe: (el) => openDialog(recipeDialogHtml(state.data, Number(el.dataset.index))),
  compare: () => openDialog(compareDialogHtml(state.data)),
  contact: () => openDialog(contactDialogHtml(state.data)),
  'dialog-close': () => closeDialog(),
  story: (el) => pickStory(Number(el.dataset.index), true),
  'story-recipes': (el) => { closeDialog(); filterRecipes({ group: el.dataset.group || '', device: '' }); },
  'story-products': (el) => openDialog(storyProductsDialogHtml(state.data, Number(el.dataset.index))),
  'video-toggle': () => {
    const video = $('[data-main-video]');
    if (!video) return;
    state.videoStopped = !video.paused;
    if (!state.videoStopped) state.videoVisible = true;
    syncMainVideo();
  },
  'video-mute': () => {
    const video = $('[data-main-video]');
    if (!video) return;
    video.muted = !video.muted;
    updateVideoControls(video);
  },
};

function onClick(event) {
  const dialog = dialogEl();
  if (dialog && event.target === dialog) closeDialog(); // click on the backdrop
  if (event.target.closest('.site-nav a')) event.target.closest('.site-nav').classList.remove('open');
  const actionEl = event.target.closest('[data-action]');
  if (actionEl && ACTIONS[actionEl.dataset.action]) ACTIONS[actionEl.dataset.action](actionEl, event);
  trackClick(event.target);
}

function onChange(event) {
  if (event.target.matches('[data-recipe-device]')) filterRecipes({ device: event.target.value });
}

function pickStory(index, open) {
  const stories = state.data?.stories;
  const story = stories?.items?.[index];
  if (!story) return;
  const section = $('.sec-video');
  section?.querySelectorAll('[data-action="story"]').forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  const pov = section?.querySelector('[data-story-pov]');
  if (pov) pov.innerHTML = renderStoryPov(story, index, stories.labels, state.data.recipesAnchor);
  if (!open) return;
  openDialog(storyDialogHtml(state.data, index));
  dialogEl()?.querySelector('video')?.addEventListener('play', () => track('video_play_sec03', { video: story.title }), { once: true });
}

function setupMainVideo() {
  const video = $('[data-main-video]');
  videoObserver?.disconnect();
  if (!video) return;
  if (!boundElements.has(video)) {
    boundElements.add(video);
    state.videoStopped = reducedMotion.matches || state.preview;
    video.addEventListener('play', () => { updateVideoControls(video); track('video_play_sec03', { video: 'Tổng hợp' }); });
    video.addEventListener('pause', () => updateVideoControls(video));
  }
  if (!('IntersectionObserver' in window)) return;
  videoObserver = new IntersectionObserver(([entry]) => {
    state.videoVisible = entry.intersectionRatio >= 0.25;
    syncMainVideo();
  }, { threshold: [0, 0.25] });
  videoObserver.observe(video);
}

function syncMainVideo() {
  const video = $('[data-main-video]');
  if (!video) return;
  if (state.videoVisible && !state.videoStopped && !dialogEl()?.open) video.play().catch(() => {});
  else video.pause();
}

function updateVideoControls(video) {
  const remote = video.closest('.cinema');
  const toggle = remote?.querySelector('[data-action="video-toggle"]');
  const mute = remote?.querySelector('[data-action="video-mute"]');
  if (toggle) {
    toggle.textContent = video.paused ? '▶' : 'Ⅱ';
    toggle.setAttribute('aria-label', video.paused ? 'Phát video' : 'Tạm dừng');
  }
  if (mute) mute.textContent = video.muted ? 'Bật tiếng' : 'Tắt tiếng';
}

/** Same events as the demo: Shopee outbound clicks, hero CTAs, product chooser CTAs. */
function trackClick(target) {
  const el = target.closest('a,button');
  if (!el) return;
  const host = el.hostname || '';
  if (host === 'shopee.vn' || host.endsWith('.shopee.vn')) {
    const placement = el.dataset.placement || el.closest('[data-cms-section]')?.dataset.cmsSection || 'page';
    track('outbound_click', { link_url: el.href, placement });
  } else if (el.closest('.hero')) {
    track('hero_cta_click', { target: el.hash || el.href || '' });
  } else if (el.closest('.sec-products')) {
    track('compare_cta_click', { target: el.href || el.dataset.action || '' });
  }
}

// Public page: data is embedded by the server. The admin preview calls initLanding() itself.
const embedded = document.getElementById('landing_data'); // "_" cannot occur in a section id, so no clash
if (embedded) {
  try {
    initLanding({ data: JSON.parse(embedded.textContent) });
  } catch (err) {
    console.error('[landing] Không khởi tạo được tương tác:', err);
  }
}
