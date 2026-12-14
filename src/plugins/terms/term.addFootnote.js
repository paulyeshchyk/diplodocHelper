// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { getTermDictionaryPath } = require('./terms.dictionary.js');
const { addFootnoteToDictionary } = require('../utils/dictionary.footnotes.js');
const { keyField, footnoteFields } = require('../utils/dict.config.js');
const { serializeDictionaryFile } = require('../utils/dictionary.serializer.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const TERM_CFG = require('./terms.dictionary.config.js');
const { runGeneration } = require('./terms.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    const filePath = options.filePath;
    if (!filePath) throw new Error('term.addFootnote: filePath is required');

    const langDir = options.langDir || getLanguageRoot(filePath);
    if (!langDir || !fs.existsSync(langDir)) {
        throw new Error('term.addFootnote: не удалось определить корень языка');
    }

    const dictPath = getTermDictionaryPath(langDir);
    const dictText = options.fileText != null
        ? String(options.fileText)
        : (fs.existsSync(dictPath) ? fs.readFileSync(dictPath, 'utf8') : '');

    const cursorOffset = typeof options.cursorOffset === 'number' ? options.cursorOffset : undefined;
    const termKey = options.termKey ? String(options.termKey) : undefined;
    const footnoteContent = options.footnoteContent != null
        ? String(options.footnoteContent).trim()
        : '';

    if (!footnoteContent) throw new Error('term.addFootnote: footnoteContent is required');
    if (cursorOffset === undefined && !termKey) {
        throw new Error('term.addFootnote: cursorOffset или termKey обязателен');
    }

    const preferredField = options.fieldName || 'definition';

    const r = addFootnoteToDictionary({
        fileText: dictText,
        termKey,
        cursorOffset,
        footnoteContent,
        keyField: keyField(TERM_CFG).name,
        footnoteFields: footnoteFields(TERM_CFG),
        preferredField,
        returnEntries: true,
    });

    const newFileText = serializeDictionaryFile(
        r.entries,
        r.header,
        { keyField: 'term', defField: 'definition' },
        // formatter не передаём — стандартный formatEntry покрывает term-схему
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

    const docsRoot = path.dirname(langDir);
    try {
        const gen = runGeneration(docsRoot);
        if (gen.failed.length > 0) {
            ui.warn(`[term.addFootnote] индекс не пересобран для: ${gen.failed.join(', ') || '—'}`);
        }
    } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        ui.warn(`[term.addFootnote] ошибка пересборки индекса: ${m}`);
    }

    ui.info(`[term.addFootnote] добавлена сноска [^${r.newNumber}] к "${r.termKey}" в поле "${r.fieldName}"`);
    return {
        action: 'added',
        newNumber: r.newNumber,
        termKey: r.termKey,
        fieldName: r.fieldName,
    };
}

module.exports = { run };