// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { getGostDictionaryPath } = require('./gosts.dictionary.js');
const { addFootnoteToDictionary } = require('../utils/dictionary.footnotes.js');
const { keyField, footnoteFields } = require('../utils/dict.config.js');
const { formatGostEntry } = require('./gosts.dictionary.writer.js');
const { serializeDictionaryFile } = require('../utils/dictionary.serializer.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const GOST_CFG = require('./gosts.dictionary.config.js');

/**
 * Добавляет сноску к ГОСТ-записи.
 * Поле по умолчанию — `code` (по заданию). Можно переопределить: `options.fieldName`.
 * @param {{
 *   filePath?: string,
 *   dictPath?: string,
 *   langDir?: string,
 *   fileText?: string,
 *   gostCode?: string,
 *   cursorOffset?: number,
 *   footnoteContent: string,
 *   fieldName?: 'code' | 'description',
 *   applyEdits?: (edits: Array<{ index:number, length:number, replacement:string }>) => Promise<boolean>,
 *   saveDocument?: () => Promise<boolean>,
 *   runGeneration?: (docsRoot: string) => void,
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

  const preferredField = options.fieldName || 'code';

  const r = addFootnoteToDictionary({
    fileText: dictText,
    termKey,
    cursorOffset,
    footnoteContent,
    keyField: keyField(GOST_CFG).name,
    footnoteFields: footnoteFields(GOST_CFG),
    preferredField,
    returnEntries: true,
  });

  // gost-схема сериализуется своим formatter’ом — плоское YAML его не сохранит
  const newFileText = serializeDictionaryFile(
    r.entries,
    r.header,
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

  if (typeof options.saveDocument === 'function') {
    await options.saveDocument();
  }

  if (typeof options.runGeneration === 'function') {
    const docsRoot = path.dirname(langDir);
    try { options.runGeneration(docsRoot); }
    catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      ui.warn(`[gost.addFootnote] индекс не пересобран: ${m}`);
    }
  }

  ui.info(
    `[gost.addFootnote] добавлена сноска [^${r.newNumber}] ` +
    `к "${r.termKey}" в поле "${r.fieldName}"`
  );
  return {
    action: 'added',
    newNumber: r.newNumber,
    termKey: r.termKey,
    fieldName: r.fieldName,
  };
}

module.exports = { run };