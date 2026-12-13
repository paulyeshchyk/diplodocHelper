// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { addFootnoteToDictionary } = require('../utils/dictionary.footnotes.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { runGeneration } = require('./terms.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/** 
 *  @param {{}} opts
*/
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    const filePath = options.filePath;
    if (!filePath) throw new Error('term.addFootnote: filePath is required');

    const langDir = options.langDir || getLanguageRoot(filePath);
    if (!langDir || !fs.existsSync(langDir)) {
        throw new Error('term.addFootnote: не удалось определить корень языка');
    }

    const fileText =
        options.fileText != null ? String(options.fileText) : fs.readFileSync(filePath, 'utf8');

    const cursorOffset =
        typeof options.cursorOffset === 'number' ? options.cursorOffset : undefined;
    const termKey = options.termKey ? String(options.termKey) : undefined;
    const footnoteContent =
        options.footnoteContent != null ? String(options.footnoteContent).trim() : '';

    if (!footnoteContent) {
        throw new Error('term.addFootnote: footnoteContent is required');
    }
    if (cursorOffset === undefined && !termKey) {
        throw new Error('term.addFootnote: cursorOffset или termKey обязателен');
    }

    const result = addFootnoteToDictionary({
        fileText,
        termKey,
        cursorOffset,
        footnoteContent,
        keyField: 'term',
        defField: 'definition',
    });

    // Применение правки: через callback (VSCode) или напрямую на диск (CLI).
    if (typeof options.applyEdits === 'function') {
        const edits = [{ index: 0, length: fileText.length, replacement: result.newFileText }];
        const ok = await options.applyEdits(edits);
        if (!ok) return { action: 'noop' };
    } else {
        fs.writeFileSync(filePath, result.newFileText, 'utf8');
    }

    if (typeof options.saveDocument === 'function') {
        await options.saveDocument();
    }

    // Перегенерация index.md
    const docsRoot = path.dirname(langDir);
    try {
        const gen = runGeneration(docsRoot);
        if (gen.failed.length > 0) {
            ui.warn(
                `[term.addFootnote] индекс не пересобран для: ${gen.failed.join(', ') || '—'}`
            );
        }
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ui.warn(`[term.addFootnote] ошибка пересборки индекса: ${msg}`);
    }

    ui.info(`[term.addFootnote] добавлена сноска [^${result.newNumber}] к "${result.termKey}"`);

    return {
        action: 'added',
        newNumber: result.newNumber,
        termKey: result.termKey,
    };
}

module.exports = { run };