/** Dot-path helpers ("sections.3.data.title") and deep string utilities for the content JSON. */

export const splitPath = (path) => (path ? String(path).split('.') : []);
export const joinPath = (...parts) => parts.filter((p) => p !== '' && p !== undefined && p !== null).join('.');
export const parentPath = (path) => splitPath(path).slice(0, -1).join('.');

export function getAt(obj, path) {
  let value = obj;
  for (const key of splitPath(path)) {
    if (value === null || value === undefined) return undefined;
    value = value[key];
  }
  return value;
}

const PROTOTYPE_KEYS = ['__proto__', 'constructor', 'prototype'];

/**
 * Set a value, creating missing objects/arrays on the way (numeric key → array). A container of the wrong
 * kind (from a hand-edited backup) is replaced: JSON drops named keys of an array, so the text would be lost.
 */
export function setAt(obj, path, value) {
  const keys = splitPath(path);
  if (keys.some((key) => PROTOTYPE_KEYS.includes(key))) throw new Error(`Đường dẫn không hợp lệ: ${path}`);
  const last = keys.pop();
  let target = obj;
  keys.forEach((key, i) => {
    const needsArray = /^\d+$/.test(keys[i + 1] ?? last);
    const fits = target[key] !== null && typeof target[key] === 'object' && Array.isArray(target[key]) === needsArray;
    if (!fits) target[key] = needsArray ? [] : {};
    target = target[key];
  });
  target[last] = value;
}

/** Every string value inside a JSON value (deep). */
export function collectStrings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}

/** Rewrite string values in place: fn(string) returns the replacement (or the same string). */
export function rewriteStrings(value, fn) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    if (typeof value[key] === 'string') value[key] = fn(value[key]);
    else rewriteStrings(value[key], fn);
  }
  return value;
}
