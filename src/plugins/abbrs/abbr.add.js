// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { loadAbbrDictionary } = require('./abbrs.dictionary.js');
const { appendAbbrToDictionary } = require('./abbrs.dictionary.writer.js');
const { inferLang } = require('./abbrs.paths.js');
const { runGeneration } = require('./abbrs.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const { buildAbbrMarkup, unwrapAbbrMarkup, resolveAbbrTarget } = require('./abbr.markup.js');

/**
 * @typedef {object} AbbrEdit
 * @property {number} start
 * @property {number} end
 * @property {string} replacement
 */

/**
 * Приводит словарь к plain-массиву для пикера.
 * @param {Map<string, any>} dictionary
 */
function abbrEntries(dictionary) {
    return Array.from(dictionary.values()).map(def => ({
        key: def.abbr,
        description: def.full,
        category: def.category,
    }));
}

/**
 * Основная точка входа. Не зависит от vscode.
 *
 * @param {object} opts
 * @param {string} opts.filePath                 путь к редактируемому файлу
 * @param {string} opts.text                     полный текст документа
 * @param {number} opts.cursorOffset
 * @param {number} [opts.selectionStart]
 * @param {number} [opts.selectionEnd]
 * @param {number} [opts.wordStart]
 * @param {number} [opts.wordEnd]
 * @param {string} [opts.langDir]                если не задан — вычисляется из filePath
 * @param {'create'} [opts.mode]                 принудительное создание записи
 * @param {string} [opts.full]                   неинтерактивный ввод (CLI)
 * @param {string} [opts.category]
 * @param {(edits: AbbrEdit[]) => Promise<boolean>} opts.applyEdits
 * @param {object} [opts.ui]                     UI-колбэки вызывающей стороны
 * @param {Function} [opts.ui.pickAbbr]          ({entries, target}) => {picked, query}
 * @param {Function} [opts.ui.inputFull]         (term) => string|undefined
 * @param {Function} [opts.ui.inputCategory]     () => string|undefined
 * @param {Function} [opts.ui.saveDocument]      () => Promise<boolean>
 * @returns {Promise<{action:string, abbr?:string, wasCreated?:boolean, edits?:AbbrEdit[], regenerated?:any}>}
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const callbacks = options.ui || {};

    const filePath = options.filePath;
    if (!filePath) throw new Error('abbr.add: filePath is required');
    if (typeof options.applyEdits !== 'function') {
        throw new Error('abbr.add: applyEdits callback is required');
    }

    const langDir = options.langDir || getLanguageRoot(filePath);
    if (!langDir || !fs.existsSync(langDir)) {
        throw new Error(translate(nls_ts.plugin.abbr.add.error.notInLanguageFolder));
    }

    const target = resolveAbbrTarget(options);
    if (!target) {
        throw new Error(translate(nls_ts.plugin.abbr.add.error.noSelection));
    }

    if (options.mode === 'create') {
        return await createAbbrAndInsert(target, langDir, options, callbacks, ui);
    }

    const dictionary = loadAbbrDictionary(langDir);
    const entries = abbrEntries(dictionary);

    if (typeof callbacks.pickAbbr !== 'function') {
        // Неинтерактивный режим (CLI / внешнее расширение без UI)
        return await createAbbrAndInsert(target, langDir, options, callbacks, ui);
    }

    const result = await callbacks.pickAbbr({ entries, target });
    if (!result || !result.picked) return { action: 'noop' };

    const picked = result.picked;

    if (picked.action === 'removeMarkup') {
        return await unwrapTarget(target, options);
    }

    if (picked.action === 'use' && picked.def) {
        return await useExistingAbbr(target, picked.def.key, langDir, options, callbacks, ui, false);
    }

    if (picked.action === 'create') {
        const finalTerm = picked.query || result.query || target.lookup;
        return await createAbbrAndInsert(
            { ...target, lookup: finalTerm },
            langDir,
            options,
            callbacks,
            ui
        );
    }

    return { action: 'noop' };
}

/**
 * @param {{ startOffset: any; endOffset: any; visibleText?: string; lookup?: string; alreadyWrapped?: boolean; }} target
 * @param {{ filePath?: string; text: any; cursorOffset?: number; selectionStart?: number | undefined; selectionEnd?: number | undefined; wordStart?: number | undefined; wordEnd?: number | undefined; langDir?: string | undefined; mode?: "create" | undefined; full?: string | undefined; category?: string | undefined; applyEdits: any; ui?: { pickAbbr?: Function | undefined; inputFull?: Function | undefined; inputCategory?: Function | undefined; saveDocument?: Function | undefined; } | undefined; }} options
 */
async function unwrapTarget(target, options) {
    const slice = String(options.text || '').slice(target.startOffset, target.endOffset);
    const inner = unwrapAbbrMarkup(slice);
    if (inner === null) return { action: 'noop' };

    const edits = [{ start: target.startOffset, end: target.endOffset, replacement: inner }];
    const ok = await options.applyEdits(edits);
    return { action: ok ? 'unwrap' : 'noop', edits: ok ? edits : [] };
}

/**
 * @param {{ startOffset: any; endOffset: any; visibleText: any; lookup?: string; alreadyWrapped?: boolean; }} target
 * @param {string } abbrText
 * @param {string} langDir
 * @param {{ filePath?: string; text: any; cursorOffset?: number; selectionStart?: number | undefined; selectionEnd?: number | undefined; wordStart?: number | undefined; wordEnd?: number | undefined; langDir?: string | undefined; mode?: "create" | undefined; full?: string | undefined; category?: string | undefined; applyEdits: any; ui?: { pickAbbr?: Function | undefined; inputFull?: Function | undefined; inputCategory?: Function | undefined; saveDocument?: Function | undefined; } | undefined; }} options
 * @param {{ pickAbbr?: Function | undefined; inputFull?: Function | undefined; inputCategory?: Function | undefined; saveDocument: any; }} callbacks
 * @param {import("../utils/module-ui.js").ModuleUi} ui
 * @param {boolean} wasCreated
 */
async function useExistingAbbr(target, abbrText, langDir, options, callbacks, ui, wasCreated) {
    const markup = buildAbbrMarkup(target.visibleText, abbrText);
    if (!markup) return { action: 'noop' };

    const current = String(options.text || '').slice(target.startOffset, target.endOffset).trim();
    if (current === markup) return { action: 'noop', abbr: abbrText };

    const edits = [{ start: target.startOffset, end: target.endOffset, replacement: markup }];
    const ok = await options.applyEdits(edits);
    if (!ok) return { action: 'noop', abbr: abbrText };

    const regenerated = await saveAndRegenerate(langDir, abbrText, wasCreated, callbacks, ui);
    return { action: 'wrap', abbr: abbrText, wasCreated, edits, regenerated };
}

/**
 * @param {{ startOffset: any; endOffset: any; visibleText: any; lookup: string; alreadyWrapped?: boolean; }} target
 * @param {string} langDir
 * @param {{ filePath?: string; text: any; cursorOffset?: number; selectionStart?: number | undefined; selectionEnd?: number | undefined; wordStart?: number | undefined; wordEnd?: number | undefined; langDir?: string | undefined; mode?: "create" | undefined; full?: string | undefined; category?: string | undefined; applyEdits: any; ui?: { pickAbbr?: Function | undefined; inputFull?: Function | undefined; inputCategory?: Function | undefined; saveDocument?: Function | undefined; } | undefined; }} options
 * @param {{ pickAbbr?: Function | undefined; inputFull?: Function | undefined; inputCategory?: Function | undefined; saveDocument: any; }} callbacks
 * @param {import("../utils/module-ui.js").ModuleUi} ui
 */
async function createAbbrAndInsert(target, langDir, options, callbacks, ui) {
    const term = target.lookup;
    const lang = inferLang(langDir);
    const dictionary = loadAbbrDictionary(langDir, lang);

    if (dictionary.has(term)) {
        return await useExistingAbbr(target, term, langDir, options, callbacks, ui, false);
    }

    let full = options.full;
    if (full === undefined) {
        if (typeof callbacks.inputFull !== 'function') {
            throw new Error('abbr.add: ui.inputFull callback or "full" option is required');
        }
        full = await callbacks.inputFull(term);
    }
    if (!full || !String(full).trim()) return { action: 'noop' };

    let category = options.category;
    if (category === undefined && typeof callbacks.inputCategory === 'function') {
        category = await callbacks.inputCategory();
    }

    const added = appendAbbrToDictionary(
        langDir,
        {
            abbr: term,
            full: String(full).trim(),
            category: category && String(category).trim() ? String(category).trim() : undefined,
        },
        lang
    );

    if (!added) {
        ui.warn(translate(nls_ts.plugin.abbr.add.warning.alreadyInDictionary, term));
        return { action: 'noop', abbr: term };
    }

    return await useExistingAbbr(target, term, langDir, options, callbacks, ui, true);
}

/**
 * @param {string} langDir
 * @param {string } abbrText
 * @param {boolean} wasCreated
 * @param {{ pickAbbr?: Function | undefined; inputFull?: Function | undefined; inputCategory?: Function | undefined; saveDocument: any; }} callbacks
 * @param {{ info: any; warn: any; }} ui
 */
async function saveAndRegenerate(langDir, abbrText, wasCreated, callbacks, ui) {
    if (typeof callbacks.saveDocument === 'function') {
        const saved = await callbacks.saveDocument();
        if (!saved) {
            ui.warn(translate(nls_ts.plugin.abbr.add.warning.saveFailed, abbrText));
            return null;
        }
    }

    const docsRoot = path.dirname(langDir);
    try {
        const results = runGeneration(docsRoot);
        if (results.failed.length > 0) {
            ui.warn(
                translate(nls_ts.plugin.abbr.add.warning.indexFailed, abbrText, results.failed.join(', '))
            );
            return results;
        }
        ui.info(
            wasCreated
                ? translate(nls_ts.plugin.abbr.add.info.dictUpdatedAndIndex, abbrText)
                : translate(nls_ts.plugin.abbr.add.info.usedAndIndex, abbrText)
        );
        return results;
    } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        ui.warn(translate(nls_ts.plugin.abbr.add.warning.indexFailed, abbrText, m));
        return null;
    }
}

module.exports = { run, abbrEntries };