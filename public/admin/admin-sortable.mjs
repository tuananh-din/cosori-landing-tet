/**
 * Drag-and-drop reordering of a container's `.sortable-item` children (HTML5 DnD).
 * Dragging only starts from the item's `.drag-handle`, so inputs inside items keep working.
 */
export function makeSortable(container, { onMove, itemSelector = '.sortable-item', handleSelector = '.drag-handle' }) {
  let dragIndex = -1;
  const items = () => [...container.children].filter((el) => el.matches(itemSelector));
  const ownItem = (target) => {
    const item = target?.closest?.(itemSelector);
    return item && item.parentElement === container ? item : null;
  };
  const clearMarks = () => container.querySelectorAll(':scope > .drop-before, :scope > .drop-after')
    .forEach((el) => el.classList.remove('drop-before', 'drop-after'));
  const reset = () => {
    dragIndex = -1;
    clearMarks();
    items().forEach((el) => { el.classList.remove('dragging'); el.draggable = false; });
  };

  container.addEventListener('pointerdown', (event) => {
    const item = event.target.closest(handleSelector) && ownItem(event.target);
    if (item) item.draggable = true;
  });
  container.addEventListener('pointerup', () => { if (dragIndex < 0) items().forEach((el) => { el.draggable = false; }); });

  container.addEventListener('dragstart', (event) => {
    const item = ownItem(event.target);
    if (!item || !item.draggable) return;
    event.stopPropagation();
    dragIndex = items().indexOf(item);
    item.classList.add('dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(dragIndex));
  });

  container.addEventListener('dragover', (event) => {
    if (dragIndex < 0) return;
    const over = ownItem(event.target);
    if (!over) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = over.getBoundingClientRect();
    clearMarks();
    over.classList.add(event.clientY > rect.top + rect.height / 2 ? 'drop-after' : 'drop-before');
  });

  container.addEventListener('drop', (event) => {
    if (dragIndex < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const over = ownItem(event.target);
    const list = items();
    let to = over ? list.indexOf(over) : list.length - 1;
    if (over?.classList.contains('drop-after')) to += 1;
    const from = dragIndex;
    if (to > from) to -= 1;
    reset();
    if (to !== from && to >= 0) onMove(from, to);
  });

  container.addEventListener('dragend', reset);
}
