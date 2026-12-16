// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

/** Default frontmatter keys for toc `name` (priority order). */
const DEFAULT_TITLE_FIELDS = ['pureTitle', 'title'];

/**
 * Простой разбор YAML frontmatter в начале MD.
 * @param {string} text
 * @returns {Record<string, unknown>}
 */
function parseFrontmatter(text) {
  if (!text || !text.startsWith('---')) return {};
  const end = text.indexOf('\n---', 3);
  if (end === -1) return {};
  const block = text.slice(3, end).replace(/^\r?\n/, '');
  try {
    const data = yaml.load(block);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

/**
 * Имя для toc: item.title → frontmatter[titleFields] → sanitized source basename.
 * @param {{
 *   itemTitle?: string,
 *   mdText?: string,
 *   sourceAbs?: string,
 *   titleFields?: string[],
 * }} opts
 */
function resolveEntryName(opts) {
  const {
    itemTitle,
    mdText = '',
    sourceAbs = '',
    titleFields = DEFAULT_TITLE_FIELDS,
  } = opts;

  if (itemTitle && String(itemTitle).trim()) {
    return String(itemTitle).trim();
  }

  const fm = parseFrontmatter(mdText);
  for (const key of titleFields) {
    const v = fm[key];
    if (v != null && String(v).trim()) return String(v).trim();
  }

  const base = path.basename(sourceAbs || 'item', path.extname(sourceAbs || ''));
  // оставить буквы/цифры любых алфавитов, склеить остальное
  const cleaned = base
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/^\d+/, '') || base.replace(/[^\w\u0400-\u04FF]+/g, '') || 'item';
  return cleaned;
}

/**
 * Нормализация href для сравнения: \ → /, без ведущего ./, lower-case на win-подобных.
 * @param {string} href
 */
function normalizeHref(href) {
  return String(href || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/\/+/g, '/')
    .toLowerCase();
}

/**
 * href от каталога toc-файла до destination-файла.
 * @param {string} tocAbs
 * @param {string} destinationAbs
 */
function hrefFromToc(tocAbs, destinationAbs) {
  const rel = path.relative(path.dirname(tocAbs), destinationAbs).replace(/\\/g, '/');
  return rel;
}

/**
 * Каталог модуля относительно toc (первый сегмент href или dirname).
 * module17/index.md → module17
 * @param {string} href
 */
function moduleDirFromHref(href) {
  const parts = href.replace(/\\/g, '/').split('/').filter(Boolean);
  if (parts.length <= 1) return '';
  return parts[0];
}

/**
 * Минимальный toc модуля рядом с index.md.
 * @param {string} moduleTocAbs
 * @param {string} entryName
 * @param {string} indexHref relative to module toc (обычно index.md)
 * @param {boolean} dryRun
 */
function writeModuleToc(moduleTocAbs, entryName, indexHref, dryRun) {
  const body = {
    title: entryName,
    href: indexHref,
  };
  const text = yaml.dump(body, { lineWidth: -1, noRefs: true });
  if (!dryRun) {
    fs.mkdirSync(path.dirname(moduleTocAbs), { recursive: true });
    fs.writeFileSync(moduleTocAbs, text, 'utf8');
  }
  return moduleTocAbs;
}

/**
 * Найти индекс items[] с тем же href (после normalize).
 * @param {any[]} items
 * @param {string} href
 */
function findItemIndexByHref(items, href) {
  const target = normalizeHref(href);
  return items.findIndex(
    it => it && typeof it === 'object' && normalizeHref(it.href) === target,
  );
}

/**
 * Загрузить существующий toc или создать каркас.
 * @param {string} tocAbs
 * @param {string} rootTitle
 */
function loadOrCreateToc(tocAbs, rootTitle) {
  if (fs.existsSync(tocAbs)) {
    try {
      const raw = fs.readFileSync(tocAbs, 'utf8');
      const data = yaml.load(raw);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        if (!Array.isArray(data.items)) data.items = [];
        if (data.title == null && rootTitle) data.title = rootTitle;
        return { data, existed: true };
      }
    } catch (err) {
      // упадём в create
    }
  }
  return {
    data: {
      title: rootTitle || 'Registry',
      href: 'index.yaml',
      items: [],
    },
    existed: false,
  };
}

/**
 * Запись/merge toc.yaml для всех resolved items.
 *
 * Поведение:
 * - href относительно каталога toc.path
 * - name: item.title → FM titleFields → sanitize(source)
 * - если writeModuleToc: рядом с destination пишется module/toc.yaml
 * - merge: ищем items[].href; нет → append; есть → name не затираем, если уже был
 *   (опция updateName: true — обновить name)
 *
 * @param {{
 *   tocPathRel: string,
 *   tocTitle?: string,
 *   titleFields?: string[],
 *   writeModuleToc?: boolean,
 *   updateName?: boolean,
 *   resolved: import('./mdcopier.types.ts').ResolvedItem[],
 *   baseDir: string,
 *   dryRun?: boolean,
 *   ui?: { warn: Function, info: Function },
 * }} opts
 */
function writeToc(opts) {
  const {
    tocPathRel,
    tocTitle = 'Registry',
    titleFields = DEFAULT_TITLE_FIELDS,
    writeModuleToc: doModuleToc = true,
    updateName = false,
    resolved,
    baseDir,
    dryRun = false,
    ui = { warn: console.warn, info: console.log },
  } = opts;

  if (!tocPathRel || !String(tocPathRel).trim()) {
    ui.warn('[mdcopier] toc.path пуст — пропуск фазы 3');
    return { tocPath: null, added: 0, updated: 0, skipped: 0 };
  }

  const tocAbs = path.resolve(baseDir, tocPathRel);
  const { data, existed } = loadOrCreateToc(tocAbs, tocTitle);
  if (!existed) {
    ui.info(`[mdcopier] toc создаётся: ${tocAbs}`);
  } else {
    ui.info(`[mdcopier] toc merge: ${tocAbs} (items=${data.items.length})`);
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;

  /** Один entry на уникальный href (несколько MD в одну папку → один include-узел). */
  const seenHref = new Set();

  for (const item of resolved) {
    const href = hrefFromToc(tocAbs, item.destinationAbs);
    const hrefKey = normalizeHref(href);
    if (seenHref.has(hrefKey)) {
      skipped += 1;
      continue;
    }
    seenHref.add(hrefKey);

    let mdText = '';
    try {
      if (fs.existsSync(item.sourceAbs)) {
        mdText = fs.readFileSync(item.sourceAbs, 'utf8');
      } else if (fs.existsSync(item.destinationAbs)) {
        mdText = fs.readFileSync(item.destinationAbs, 'utf8');
      }
    } catch {
      /* noop */
    }

    const name = resolveEntryName({
      itemTitle: item.title,
      mdText,
      sourceAbs: item.sourceAbs,
      titleFields,
    });

    const modDir = moduleDirFromHref(href);
    /** @type {Record<string, unknown>} */
    const entry = {
      name,
      href,
    };

    if (modDir && doModuleToc) {
      const moduleTocAbs = path.join(path.dirname(item.destinationAbs), 'toc.yaml');
      const indexHref = path.basename(item.destinationAbs);
      writeModuleToc(moduleTocAbs, name, indexHref, dryRun);
      entry.include = {
        path: `${modDir}/toc.yaml`.replace(/\\/g, '/'),
        mode: 'link',
      };
      ui.info(`[mdcopier] module toc: ${path.relative(baseDir, moduleTocAbs).replace(/\\/g, '/')}`);
    }

    const idx = findItemIndexByHref(data.items, href);
    if (idx === -1) {
      data.items.push(entry);
      added += 1;
      ui.info(`[mdcopier] toc + ${name} → ${href}`);
    } else {
      const prev = data.items[idx];
      if (updateName && name) {
        prev.name = name;
        updated += 1;
      } else {
        skipped += 1;
      }
      // include дописываем, если отсутствовал
      if (!prev.include && entry.include) {
        prev.include = entry.include;
        updated += 1;
      }
      ui.info(`[mdcopier] toc already has href=${href} (name="${prev.name}")`);
    }
  }

  if (!data.title && tocTitle) data.title = tocTitle;
  if (data.href == null) data.href = 'index.yaml';

  const text = yaml.dump(data, {
    lineWidth: -1,
    noRefs: true,
    quotingType: '"',
    forceQuotes: false,
  });

  if (!dryRun) {
    fs.mkdirSync(path.dirname(tocAbs), { recursive: true });
    fs.writeFileSync(tocAbs, text, 'utf8');
  }

  ui.info(
    `[mdcopier] toc done: added=${added}, updated=${updated}, skipped=${skipped}`,
  );

  return { tocPath: tocAbs, added, updated, skipped, existed };
}

module.exports = {
  DEFAULT_TITLE_FIELDS,
  parseFrontmatter,
  resolveEntryName,
  normalizeHref,
  hrefFromToc,
  moduleDirFromHref,
  loadOrCreateToc,
  writeToc,
  writeModuleToc,
  findItemIndexByHref,
};
