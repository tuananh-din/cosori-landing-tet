/**
 * Built-in gift illustrations for the promo section (ported from the demo's inline SVGs).
 * Static, trusted markup — never built from CMS input.
 */

export const GIFT_ICONS = {
  scale:
    '<svg viewBox="0 0 150 130" aria-hidden="true"><g transform="rotate(-9 75 65)"><rect x="21" y="10" width="108" height="110" rx="16" fill="#d5c9bf"/><rect x="21" y="6" width="108" height="110" rx="16" fill="#fff"/><g fill="#dedfdc"><rect x="31" y="18" width="21" height="35" rx="9"/><rect x="98" y="18" width="21" height="35" rx="9"/><rect x="31" y="69" width="21" height="35" rx="9"/><rect x="98" y="69" width="21" height="35" rx="9"/></g><rect x="58" y="17" width="34" height="14" rx="3" fill="#312c29"/><text x="75" y="64" text-anchor="middle" font-size="9">Etekcity</text></g></svg>',
  apron:
    '<svg viewBox="0 0 150 130" aria-hidden="true"><path d="M56 35 Q75 -20 94 35" fill="none" stroke="#96412d" stroke-width="7"/><path d="M55 26H95Q94 57 117 59L122 120H28L33 59Q56 57 55 26" fill="#354c3d"/><rect x="50" y="77" width="50" height="29" rx="4" fill="#536955"/><text x="75" y="60" fill="white" text-anchor="middle" font-size="12">COSORI</text></svg>',
  gift:
    '<svg viewBox="0 0 150 130" aria-hidden="true"><rect x="30" y="54" width="90" height="64" rx="8" fill="#cb2602"/><rect x="24" y="38" width="102" height="22" rx="6" fill="#e0452a"/><rect x="68" y="38" width="14" height="80" fill="#ffd59e"/><path d="M75 38c-10-22-38-22-34-6 3 9 22 7 34 6zm0 0c10-22 38-22 34-6-3 9-22 7-34 6z" fill="none" stroke="#ffd59e" stroke-width="6"/></svg>',
};

/** Options shown in the admin select (value → label). */
export const GIFT_ICON_OPTIONS = [
  { value: 'scale', label: 'Cân thông minh' },
  { value: 'apron', label: 'Tạp dề' },
  { value: 'gift', label: 'Hộp quà' },
  { value: 'none', label: 'Không dùng icon' },
];
