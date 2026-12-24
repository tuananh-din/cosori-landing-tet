/**
 * Decorative motion: reveal-on-scroll and the "magnet" button. Both respect prefers-reduced-motion
 * and can be called again whenever the admin preview re-renders a section.
 */
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const magnets = new WeakSet();
let revealObserver = null;

export function setupReveal(root) {
  revealObserver?.disconnect();
  const targets = root.querySelectorAll('[data-animate]:not(.seen)');
  if (!('IntersectionObserver' in window)) { targets.forEach((t) => t.classList.add('seen')); return; }
  revealObserver = new IntersectionObserver((entries, observer) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('seen');
    observer.unobserve(entry.target);
  }));
  targets.forEach((t) => revealObserver.observe(t));
}

export function setupMagnet(root) {
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches || reducedMotion.matches) return;
  root.querySelectorAll('.magnet').forEach((magnet) => {
    if (magnets.has(magnet)) return;
    magnets.add(magnet);
    magnet.addEventListener('pointermove', (e) => {
      const r = magnet.getBoundingClientRect();
      magnet.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.05}px,${(e.clientY - r.top - r.height / 2) * 0.12}px)`;
    });
    magnet.addEventListener('pointerleave', () => { magnet.style.transform = ''; });
  });
}
