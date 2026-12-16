// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');

/**
 * YFM include:
 *   {% include [title](./path.md) %}
 *   {% include [title](path.md) %}
 *   {% include "./path.md" %}
 *   {% include './path.md' %}
 *   {% include path/to/file.md %}
 *
 * Возвращает относительные пути как в исходнике (без изменений текста MD).
 * @param {string} text
 * @returns {string[]}
 */
function extractYfmIncludePaths(text) {
  const out = [];
  if (!text) return out;

  // {% include [label](path) %}  — path в скобках ссылки
  const reLink = /\{%\s*include\s+\[[^\]]*\]\(([^)\s]+)\)\s*%\}/gi;
  // {% include "path" %} / {% include 'path' %}
  const reQuoted = /\{%\s*include\s+(['"])([^'"]+)\1\s*%\}/gi;
  // {% include path %} — без кавычек и без []()
  const reBare = /\{%\s*include\s+(?!\[)([^\s%'"]+?)\s*%\}/gi;

  let m;
  while ((m = reLink.exec(text)) !== null) {
    const p = (m[1] || '').trim();
    if (p) out.push(p);
  }
  while ((m = reQuoted.exec(text)) !== null) {
    const p = (m[2] || '').trim();
    if (p) out.push(p);
  }
  while ((m = reBare.exec(text)) !== null) {
    const p = (m[1] || '').trim();
    // отсечь уже пойманные link-формы на всякий случай
    if (p && !p.startsWith('[')) out.push(p);
  }

  return [...new Set(out)];
}

/**
 * Копирует один файл; создаёт каталог назначения.
 * @param {string} fromAbs
 * @param {string} toAbs
 * @param {boolean} dryRun
 */
function copyFile(fromAbs, toAbs, dryRun) {
  if (dryRun) return;
  fs.mkdirSync(path.dirname(toAbs), { recursive: true });
  fs.copyFileSync(fromAbs, toAbs);
}

/**
 * Рекурсивно копирует MD + YFM includes.
 * Include-пути в тексте MD не переписываются — файлы кладутся зеркально
 * относительно destination (тот же relative path, что и у source).
 *
 * @param {{
 *   sourceAbs: string,
 *   destinationAbs: string,
 *   dryRun?: boolean,
 *   ui?: { warn: Function, info: Function },
 *   visited?: Set<string>,
 * }} opts
 * @returns {{ copied: string[], includesCopied: string[], missing: string[] }}
 */
function copyMarkdownWithIncludes(opts) {
  const {
    sourceAbs,
    destinationAbs,
    dryRun = false,
    ui = { warn: console.warn, info: () => { } },
    visited = new Set(),
  } = opts;

  /** @type {string[]} */
  const copied = [];
  /** @type {string[]} */
  const includesCopied = [];
  /** @type {string[]} */
  const missing = [];

  const srcKey = path.resolve(sourceAbs);
  if (visited.has(srcKey)) {
    return { copied, includesCopied, missing };
  }
  visited.add(srcKey);

  if (!fs.existsSync(sourceAbs) || !fs.statSync(sourceAbs).isFile()) {
    ui.warn(`[mdcopier] файл не найден: ${sourceAbs}`);
    missing.push(sourceAbs);
    return { copied, includesCopied, missing };
  }

  copyFile(sourceAbs, destinationAbs, dryRun);
  copied.push(destinationAbs);

  let text = '';
  try {
    text = fs.readFileSync(sourceAbs, 'utf8');
  } catch (err) {
    ui.warn(`[mdcopier] не прочитать ${sourceAbs}: ${err.message}`);
    return { copied, includesCopied, missing };
  }

  const includeRels = extractYfmIncludePaths(text);
  const sourceDir = path.dirname(sourceAbs);
  const destDir = path.dirname(destinationAbs);

  for (const rel of includeRels) {
    // только локальные относительные / простые пути; http(s) пропускаем
    if (/^[a-z][a-z0-9+.-]*:/i.test(rel)) {
      ui.warn(`[mdcopier] include с URI пропущен: ${rel}`);
      continue;
    }

    const includeSrcAbs = path.resolve(sourceDir, rel);
    const includeDestAbs = path.resolve(destDir, rel);

    if (!fs.existsSync(includeSrcAbs) || !fs.statSync(includeSrcAbs).isFile()) {
      ui.warn(`[mdcopier] include не найден: ${rel} (от ${sourceAbs})`);
      missing.push(includeSrcAbs);
      continue;
    }

    const nested = copyMarkdownWithIncludes({
      sourceAbs: includeSrcAbs,
      destinationAbs: includeDestAbs,
      dryRun,
      ui,
      visited,
    });
    // первый уровень считаем includesCopied; вложенные тоже
    includesCopied.push(includeDestAbs, ...nested.includesCopied);
    copied.push(...nested.copied.filter(p => p !== includeDestAbs));
    missing.push(...nested.missing);
  }

  return {
    copied: [...new Set(copied)],
    includesCopied: [...new Set(includesCopied)],
    missing: [...new Set(missing)],
  };
}

/**
 * Корни destination для wipe: уникальные dirname по group items
 * на глубине «папка модуля» — берём path до первого сегмента после Registry
 * проще: уникальные parent directories всех destinationAbs.
 *
 * @param {import('./mdcopier.types.ts').ResolvedItem[]} resolved
 * @param {boolean} dryRun
 * @param {{ warn: Function, info: Function }} ui
 */
function wipeDestinationRoots(resolved, dryRun, ui) {
  /** @type {Set<string>} */
  const roots = new Set();
  for (const r of resolved) {
    // родитель файла (module17/) — безопаснее не трогать весь Registry
    roots.add(path.dirname(r.destinationAbs));
  }
  for (const dir of roots) {
    if (!fs.existsSync(dir)) continue;
    ui.info(`[mdcopier] wipeDestination: ${dir}`);
    if (!dryRun) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}

/**
 * @param {{
 *   resolved: import('./mdcopier.types.ts').ResolvedItem[],
 *   wipeDestination?: boolean,
 *   dryRun?: boolean,
 *   ui?: { warn: Function, info: Function },
 * }} opts
 */
function copyItems(opts) {
  const {
    resolved,
    wipeDestination = false,
    dryRun = false,
    ui = { warn: console.warn, info: console.log },
  } = opts;

  if (wipeDestination && resolved.length > 0) {
    wipeDestinationRoots(resolved, dryRun, ui);
  }

  /** @type {string[]} */
  const copied = [];
  /** @type {string[]} */
  const includesCopied = [];
  /** @type {string[]} */
  const missing = [];
  const visited = new Set();

  for (const item of resolved) {
    const result = copyMarkdownWithIncludes({
      sourceAbs: item.sourceAbs,
      destinationAbs: item.destinationAbs,
      dryRun,
      ui,
      visited,
    });
    copied.push(...result.copied);
    includesCopied.push(...result.includesCopied);
    missing.push(...result.missing);
    ui.info(
      `[mdcopier] copied ${path.basename(item.sourceAbs)} → ${item.destinationRel}` +
      (result.includesCopied.length
        ? ` (+${result.includesCopied.length} include)`
        : ''),
    );
  }

  return {
    copied: [...new Set(copied)],
    includesCopied: [...new Set(includesCopied)],
    missing: [...new Set(missing)],
  };
}

module.exports = {
  extractYfmIncludePaths,
  copyMarkdownWithIncludes,
  copyItems,
  wipeDestinationRoots,
};
