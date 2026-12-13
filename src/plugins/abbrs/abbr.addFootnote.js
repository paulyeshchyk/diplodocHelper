// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { addFootnoteToDictionary } = require('../utils/dictionary.footnotes.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { runGeneration } = require('./abbrs.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    const filePath = options.filePath;
    if (!filePath) throw new Error('abbr.addFootnote: filePath is required');

    const langDir = options.langDir || getLanguageRoot(filePath);
    if (!langDir || !fs.existsSync(langDir)) {
        throw new Error('abbr.addFootnote: не удалось определить корень языка');
    }

    const fileText =
        options.fileText != null ? String(options.fileText) : fs.readFileSync(filePath, 'utf8');

    const cursorOffset =
        typeof options.cursorOffset === 'number' ? options.cursorOffset : undefined;
    const termKey = options.abbrKey ? String(options.abbrKey) : undefined;
    const footnoteContent =
        options.footnoteContent != null ? String(options.footnoteContent).trim() : '';

    if (!footnoteContent) {
        throw new Error('abbr.addFootnote: footnoteContent is required');
    }
    if (cursorOffset === undefined && !termKey) {
        throw new Error('abbr.addFootnote: cursorOffset или abbrKey обязателен');
    }

    const result = addFootnoteToDictionary({
        fileText,
        termKey,
        cursorOffset,
        footnoteContent,
        keyField: 'abbr',
        defField: 'full',
    });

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

    const docsRoot = path.dirname(langDir);
    try {
        const gen = runGeneration(docsRoot);
        if (gen.failed.length > 0) {
            ui.warn(
                `[abbr.addFootnote] индекс не пересобран для: ${gen.failed.join(', ') || '—'}`
            );
        }
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ui.warn(`[abbr.addFootnote] ошибка пересборки индекса: ${msg}`);
    }

    ui.info(
        `[abbr.addFootnote] добавлена сноска [^${result.newNumber}] к "${result.termKey}"`
    );

    return {
        action: 'added',
        newNumber: result.newNumber,
        termKey: result.termKey,
    };
}

module.exports = { run };