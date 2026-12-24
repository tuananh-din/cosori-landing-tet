/**
 * Recipe handbook filters: group tabs + device select, live count and empty state.
 * The current filter lives in the section's data attributes; pass only what changes.
 */
export function setRecipeFilter(root, { group, device }) {
  const section = root.querySelector('.sec-recipes');
  if (!section) return;
  if (group !== undefined) section.dataset.group = group;
  if (device !== undefined) {
    section.dataset.device = device;
    const select = section.querySelector('[data-recipe-device]');
    if (select) select.value = device;
  }
  const g = section.dataset.group || '';
  const d = section.dataset.device || '';
  section.querySelectorAll('[data-action="recipe-group"]').forEach((tab) => {
    const on = (tab.dataset.group || '') === g;
    tab.classList.toggle('on', on);
    tab.setAttribute('aria-pressed', String(on));
  });
  let count = 0;
  section.querySelectorAll('[data-recipe]').forEach((card) => {
    const show = (!g || card.dataset.group === g) && (!d || card.dataset.product === d);
    card.hidden = !show;
    if (show) count += 1;
  });
  const counter = section.querySelector('[data-recipe-count]');
  if (counter) counter.textContent = `${count} ${counter.dataset.suffix || ''}`.trim();
  const empty = section.querySelector('[data-recipe-empty]');
  if (empty) empty.hidden = count > 0;
}
