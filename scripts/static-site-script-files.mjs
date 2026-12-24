/**
 * The static export names its scripts ".js": many hosts do not know ".mjs" and send it with a
 * content type that browsers refuse to run, which would leave the menu, dialogs and filters dead.
 */
export const toJsName = (fileName) => fileName.replace(/\.mjs$/, '.js');

/** Point the relative import statements of a module at the renamed files. */
export const renameImports = (source) => source.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\.mjs\2/g, '$1$2$3.js$2');
