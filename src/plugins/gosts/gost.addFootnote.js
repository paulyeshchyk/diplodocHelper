// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { getGostDictionaryPath, migrateEntryFootnotes } = require('./gosts.dictionary.js');
const {
  reindexEntryFootnotes,
  getEntryFootnoteBase,
} = require('../utils/dictionary.footnotes.global.js');
const {
  findFieldAtCursor,
  computeCursorInDefinition,
  findBlockByOffset,
  sanitizeFootnote,
} = require('../utils/dictionary.footnotes.js');
const { formatGostEntry } = require('./gosts.dictionary.writer.js');
const { serializeDictionaryFile, extractHeader } = require('../utils/dictionary.serializer.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const GOST_CFG = require('./gosts.dictionary.config.js');

const ALLOWED_FN_FIELDS = GOST_CFG.allowedFootnoteFields || ['code', 'title', 'description'];

/**
 * Поля, допускающие сноски, в том порядке, в котором они идут в YAML-записи
 * (порядок ключей объекта после yaml.load = порядок в файле).
 * Недостающие разрешённые поля — в конец.
 * @param {any} entry
 * @param {string[]} allowed
 */
function getFootnoteFieldOrder(entry, allowed) {
  const inFile = Object.keys(entry).filter(k => allowed.includes(k));
  return [...inFile, ...allowed.filter(k => !inFile.includes(k))];
}

/**
 * @param {{
 *   filePath?: string,
 *   dictPath?: string,
 *   langDir?: string,
 *   fileText?: string,
 *   gostCode?: string,
 *   cursorOffset?: number,
 *   footnoteContent: string,
 *   fieldName?: 'code'|'type'|'title'|'description',
 *   applyEdits?: Function,
 *   saveDocument?: Function,
 *   runGeneration?: Function,
 *   uiMode?: string,
 * }} opts
 */
async function run(opts) {
  const options = opts || {};
  const ui = resolveModuleUi(options);

  const filePath = options.filePath;
  if (!filePath) throw new Error('gost.addFootnote: filePath is required');

  const langDir = options.langDir || getLanguageRoot(filePath);
  if (!langDir || !fs.existsSync(langDir)) {
    throw new Error('gost.addFootnote: не удалось определить корень языка');
  }

  const dictPath = options.dictPath || getGostDictionaryPath(langDir);
  const dictText = options.fileText != null
    ? String(options.fileText)
    : (fs.existsSync(dictPath) ? fs.readFileSync(dictPath, 'utf8') : '');

  const cursorOffset = typeof options.cursorOffset === 'number' ? options.cursorOffset : undefined;
  const termKey = options.gostCode ? String(options.gostCode) : undefined;
  const footnoteContent = options.footnoteContent != null
    ? String(options.footnoteContent).trim()
    : '';

  if (!footnoteContent) throw new Error('gost.addFootnote: footnoteContent is required');
  if (cursorOffset === undefined && !termKey) {
    throw new Error('gost.addFootnote: cursorOffset или gostCode обязателен');
  }

  // 1. Parse + migrate to new format
  let rawEntries;
  try { rawEntries = yaml.load(dictText); }
  catch (err) { throw new Error(`gost.addFootnote: YAML parse error: ${err.message}`); }
  if (!Array.isArray(rawEntries)) {
    throw new Error('gost.addFootnote: dictionary must be a YAML array');
  }
  const entries = rawEntries.map(migrateEntryFootnotes);

  // 2. Determine field
  let field;
  if (options.fieldName) {
    field = options.fieldName;
  } else if (typeof cursorOffset === 'number') {
    field = findFieldAtCursor(dictText, cursorOffset, 'code', ALLOWED_FN_FIELDS);
    if (!field) {
      throw new Error(
        `gost.addFootnote: курсор не в поле, куда разрешено ставить сноску ` +
        `(разрешено: ${ALLOWED_FN_FIELDS.join(', ')}; запрещено: date, status).`
      );
    }
  } else {
    field = 'code';
  }

  // 3. Find entry
  let resolvedKey = termKey;
  if (!resolvedKey && typeof cursorOffset === 'number') {
    const block = findBlockByOffset(dictText, cursorOffset, 'code');
    resolvedKey = block ? block.termKey : undefined;
  }
  if (!resolvedKey) throw new Error('gost.addFootnote: не удалось определить запись');

  const cleanCode = s => String(s || '').replace(/\[\^\d+\]/g, '').trim();

  const entryIdx = entries.findIndex(
    e => e && cleanCode(e.code) === cleanCode(resolvedKey)
  );
  if (entryIdx === -1) {
    throw new Error(`gost.addFootnote: "${resolvedKey}" не найден`);
  }
  const entry = entries[entryIdx];

  // 4. Нумерация сквозная: у записи свой диапазон base … base+len-1.
  //    Новая сноска получает следующий свободный номер диапазона
  //    (если сносок ещё нет — 1; сквозной номер выставит реиндексатор при сборке).
  if (!Array.isArray(entry.footNotes)) entry.footNotes = [];
  const fieldOrder = getFootnoteFieldOrder(entry, ALLOWED_FN_FIELDS);
  const base = getEntryFootnoteBase(entry, fieldOrder) ?? 1;
  const newLocalN = base + entry.footNotes.length;

  // 5. Вставить [^newLocalN] в поле
  const fieldText = String(entry[field] || '');
  let insertAt = fieldText.length;
  if (typeof cursorOffset === 'number') {
    const block = findBlockByOffset(dictText, cursorOffset, 'code');
    if (block) {
      const defCursor = computeCursorInDefinition(
        dictText, cursorOffset, block.blockStart, block.blockEnd, field
      );
      if (defCursor >= 0) {
        insertAt = Math.min(defCursor, fieldText.length);
      }
    }
  }
  entry[field] = fieldText.slice(0, insertAt) + `[^${newLocalN}]` + fieldText.slice(insertAt);

  // 6. Добавить сноску (временный номер = последний), затем переиндексировать
  //    все сноски записи по порядку полей: выше в YAML → меньше номер.
  entry.footNotes.push(sanitizeFootnote(footnoteContent));
  const { map: oldToNew } = reindexEntryFootnotes(entry, fieldOrder); // диапазон остаётся на месте
  const finalN = oldToNew.get(newLocalN) || newLocalN;

  // 7. Сериализация
  const header = extractHeader(dictText, 'code');
  const newFileText = serializeDictionaryFile(
    entries,
    header,
    { keyField: 'code', defField: 'title' },
    formatGostEntry,
  );

  if (typeof options.applyEdits === 'function') {
    const edits = [{ index: 0, length: dictText.length, replacement: newFileText }];
    const ok = await options.applyEdits(edits);
    if (!ok) return { action: 'noop' };
  } else {
    fs.mkdirSync(path.dirname(dictPath), { recursive: true });
    fs.writeFileSync(dictPath, newFileText, 'utf8');
  }

  if (typeof options.saveDocument === 'function') await options.saveDocument();

  if (typeof options.runGeneration === 'function') {
    try { options.runGeneration(path.dirname(langDir)); }
    catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      ui.warn(`[gost.addFootnote] индекс не пересобран: ${m}`);
    }
  }

  ui.info(
    `[gost.addFootnote] добавлена сноска [^${finalN}] ` +
    `к "${resolvedKey}" в поле "${field}"`
  );
  return {
    action: 'added',
    localNumber: finalN,
    termKey: resolvedKey,
    fieldName: field,
  };
}

module.exports = { run };