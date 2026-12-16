// @ts-nocheck
// src/plugins/reindexer/reindexer.footnotes.adapters.js
'use strict';
const path = require('path');
const yaml = require('js-yaml');

/**
 * Контракт адаптера формата (md, yaml, а позже xml/json …):
 *
 * @typedef {Object} FootnoteAdapter
 * @property {string}   id
 * @property {string[]} extensions   — '.md', '.yaml' …
 * @property {(text: string, ctx: AdapterContext) => AdapterResult} process
 *
 * @typedef {Object} AdapterContext
 * @property {number} startNumber    текущее значение сквозного счётчика
 * @property {string} filePath
 * @property {string} [profile]      подвид формата (для yaml: 'gosts')
 *
 * @typedef {Object} AdapterResult
 * @property {string} newText        === исходному, если менять нечего
 * @property {number} refsCount      сколько ссылок на сноски найдено
 * @property {number} consumed       на сколько сдвинуть сквозной счётчик
 */

/** Реестр адаптеров по расширению файла. */
function createAdapterRegistry(adapters = []) {
  const byExt = new Map();
  const registry = {
    register(adapter) {
      for (const ext of adapter.extensions) byExt.set(ext.toLowerCase(), adapter);
      return registry;
    },
    pick(file) {
      return byExt.get(path.extname(file).toLowerCase()) || null;
    },
  };
  adapters.forEach(a => registry.register(a));
  return registry;
}

// ─────────────────────────────────────────────────────────────────────
// YAML
// ─────────────────────────────────────────────────────────────────────

/**
 * Профили yaml-словарей. Все они устроены как gosts: массив записей,
 * в полях маркеры `[^N]`, тексты в `footNotes` (формат — см.
 * utils/dictionary.footnotes.global.js).
 * Профиль задаёт: ключевые поля, поля со сносками и форматтер записи
 * (им файл пишется обратно). Зависимости подгружаются лениво.
 *
 * ⚠ terms / abbrs — по аналогии с gosts, пути и имена форматтеров проверить.
 */
const YAML_PROFILES = {
  gosts: {
    match: /^gosts\.ya?ml$/i,
    keyField: 'code',
    defField: 'title',
    footnoteFields: ['code', 'title', 'description'],
    load() {
      const dict = require('../gosts/gosts.dictionary.js');
      const writer = require('../gosts/gosts.dictionary.writer.js');
      return { migrate: dict.migrateEntryFootnotes, formatEntry: writer.formatGostEntry };
    },
  },
  terms: {
    match: /^terms\.ya?ml$/i,
    keyField: 'term',
    defField: 'definition',
    footnoteFields: ['term', 'definition', 'description'],
    load() {
      const writer = require('../terms/terms.dictionary.writer.js');
      return { migrate: e => e, formatEntry: writer.formatTermEntry };
    },
  },
  abbrs: {
    match: /^abbreviations\.ya?ml$/i,
    keyField: 'abbr',
    defField: 'full',
    footnoteFields: ['abbr', 'full', 'description'],
    load() {
      const writer = require('../abbrs/abbrs.dictionary.writer.js');
      return { migrate: (/** @type {any} */ e) => e, formatEntry: writer.formatAbbrEntry };
    },
  },
};

/**
 * @param {string} filePath
 * @param {string | number | undefined} explicit
 */
function pickYamlProfile(filePath, explicit) {
  if (explicit) {
    if (!YAML_PROFILES[explicit]) throw new Error(`неизвестный yaml-профиль "${explicit}"`);
    return YAML_PROFILES[explicit];
  }
  const base = path.basename(filePath);
  const found = Object.values(YAML_PROFILES).find(p => p.match.test(base));
  if (!found) throw new Error(`для ${base} не задан yaml-профиль (укажите { path, profile })`);
  return found;
}

/**
 * Поля, допускающие сноски, в порядке ключей записи в файле; недостающие — в конец.
 * @param {{}} entry
 * @param {string[]} allowed
 */
function footnoteFieldOrder(entry, allowed) {
  const inFile = Object.keys(entry).filter(k => allowed.includes(k));
  return [...inFile, ...allowed.filter(k => !inFile.includes(k))];
}

const snapshot = (/** @type {{ [x: string]: any; footNotes?: any; }} */ e, /** @type {any[]} */ fields) => JSON.stringify([
  fields.map(f => e[f]),
  e.footNotes,
  Object.keys(e).filter(k => k.endsWith('FootNotes')),
]);

/**
 * yaml-адаптер со СКВОЗНОЙ нумерацией: записи идут в порядке файла, каждая
 * получает непрерывный диапазон номеров, начиная с текущего значения счётчика;
 * счётчик сдвигается на число сносок. Внутри записи порядок — по полям.
 * Файл перезаписывается только если нумерация реально изменилась.
 * @type {FootnoteAdapter}
 */
const yamlAdapter = {
  id: 'yaml',
  extensions: ['.yaml', '.yml'],
  process(text, ctx) {
    const profile = pickYamlProfile(ctx.filePath, ctx.profile);
    const { migrate, formatEntry } = profile.load();
    const { serializeDictionaryFile, extractHeader } = require('../utils/dictionary.serializer.js');
    const { reindexEntryFootnotes } = require('../utils/dictionary.footnotes.global.js');

    const raw = yaml.load(text);
    if (!Array.isArray(raw)) throw new Error('yaml должен быть массивом записей');

    const fields = profile.footnoteFields;
    const before = raw.map(e => (e && typeof e === 'object' ? snapshot(e, fields) : ''));

    // legacy `xxxFootNotes` → `footNotes` (локальные номера) — до глобализации
    const entries = raw.map(migrate);

    let next = ctx.startNumber;
    for (const e of entries) {
      if (!e || typeof e !== 'object') continue;
      const { count } = reindexEntryFootnotes(e, footnoteFieldOrder(e, fields), next);
      next += count;
    }
    const consumed = next - ctx.startNumber;

    const changed = entries.some((e, i) =>
      e && typeof e === 'object' && snapshot(e, fields) !== before[i]);
    if (!changed) return { newText: text, refsCount: consumed, consumed };

    const header = extractHeader(text, profile.keyField);
    const newText = serializeDictionaryFile(
      entries,
      header,
      { keyField: profile.keyField, defField: profile.defField },
      formatEntry,
    );
    return { newText, refsCount: consumed, consumed };
  },
};

module.exports = { createAdapterRegistry, yamlAdapter, YAML_PROFILES };