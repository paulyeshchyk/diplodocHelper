// src/plugins/reindexer/reindexer.footnotes.filters.js
'use strict';
const fs = require('fs');
const path = require('path');

/**
 * Ключ для сравнения путей: абсолютный, NFC (кириллица «й» на macOS), без \ .
 * @param {string} p
 */
function normalizeKey(p) {
  const k = path.resolve(p).normalize('NFC').replace(/\\/g, '/');
  return process.platform === 'win32' ? k.toLowerCase() : k;
}

/** @param {string | {path: string, profile?: string}} entry */
function normalizeEntry(entry) {
  if (typeof entry === 'string') return { path: entry, profile: undefined };
  if (entry && typeof entry.path === 'string') return { path: entry.path, profile: entry.profile };
  return null;
}

/**
 * '/ru/a/b.md' → <docsRoot>/ru/a/b.md
 * @param {string} docsRoot
 * @param {string} p
 */
function resolveDocsPath(docsRoot, p) {
  return path.join(docsRoot, String(p).replace(/^[\\/]+/, ''));
}

/**
 * Предикат «файл в списке».
 * Единственная точка, где живёт сопоставление путей — сюда же добавлять
 * glob-маски и прочие фильтры.
 * @param {string} docsRoot
 * @param {Array<string | {path: string}>} entries
 * @returns {(file: string) => boolean}
 */
function createPathMatcher(docsRoot, entries) {
  const keys = new Set();
  for (const raw of entries || []) {
    const e = normalizeEntry(raw);
    if (e) keys.add(normalizeKey(resolveDocsPath(docsRoot, e.path)));
  }
  return file => keys.has(normalizeKey(file));
}

/**
 * Список включаемых файлов → [{ file, profile }].
 * Оставляет только существующие файлы внутри `langRoot`: модуль запускается
 * по одному языку, и файлы чужого языка (/en/… при обходе /ru) пропускаются молча.
 * @param {string} docsRoot
 * @param {string} langRoot
 * @param {Array<string | {path: string, profile?: string}>} entries
 * @returns {Array<{file: string, profile?: string}>}
 */
function resolveIncludeFiles(docsRoot, langRoot, entries) {
  const rootKey = normalizeKey(langRoot) + '/';
  const out = [];
  for (const raw of entries || []) {
    const e = normalizeEntry(raw);
    if (!e) continue;
    const file = resolveDocsPath(docsRoot, e.path);
    if (!normalizeKey(file).startsWith(rootKey)) continue;
    if (!fs.existsSync(file)) continue;
    out.push({ file, profile: e.profile });
  }
  return out;
}

module.exports = { createPathMatcher, resolveIncludeFiles, resolveDocsPath, normalizeKey };