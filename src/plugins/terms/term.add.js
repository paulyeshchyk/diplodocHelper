'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { loadTermDictionary } = require('./terms.dictionary.js');
const { appendTermToDictionary } = require('./terms.dictionary.writer.js');
const { inferLang, getTermOutputDir } = require('./terms.paths.js');
const { runGeneration } = require('./terms.js');
const { slugify_latin_alphanumeric } = require('../utils/encoding.slugify.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const { buildTermMarkup, unwrapTermMarkup, resolveTermTarget, resolveLinkFormat } = require('./term.markup.js');

/**
 * @typedef {Object} TermEdit
 * @property {number} start
 * @property {number} end
 * @property {string} replacement
 */

/**
 * @typedef {Object} TermAddOptions
 * @property {string} filePath
 * @property {string} text
 * @property {number} cursorOffset
 * @property {number} [selectionStart]
 * @property {number} [selectionEnd]
 * @property {string} [languageId]
 * @property {number} [wordStart]
 * @property {number} [wordEnd]
 * @property {string} [langDir]
 * @property {string} [uiMode]
 * @property {'create'} [mode]
 * @property {string} [definition]
 * @property {string} [category]
 * @property {(edits: TermEdit[]) => Promise<boolean>} applyEdits
 * @property {Object} [ui]
 * @property {Function} [ui.pickTerm]
 * @property {Function} [ui.inputDefinition]
 * @property {Function} [ui.inputCategory]
 * @property {Function} [ui.saveDocument]
 */

/**
 * @param {Map<string, any>} dictionary
 */
function termEntries(dictionary) {
    return Array.from(dictionary.values()).map(def => ({
        key: def.term,
        description: def.definition,
        category: def.category,
    }));
}

/**
 * @param {TermAddOptions} opts
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const callbacks = options.ui || {};

    const filePath = options.filePath;
    if (!filePath) throw new Error('term.add: filePath is required');
    if (typeof options.applyEdits !== 'function') {
        throw new Error('term.add: applyEdits callback is required');
    }

    const langDir = options.langDir || getLanguageRoot(filePath);
    if (!langDir || !fs.existsSync(langDir)) {
        throw new Error(translate(nls_ts.plugin.term.add.error.notInLanguageFolder));
    }

    const target = resolveTermTarget(options);
    if (!target) {
        throw new Error(translate(nls_ts.plugin.term.add.error.noSelection));
    }

    if (options.mode === 'create') {
        return await createTermAndInsert(target, langDir, options, callbacks, ui);
    }

    const lang = inferLang(langDir);
    const dictionary = loadTermDictionary(langDir, lang);
    const entries = termEntries(dictionary);

    if (typeof callbacks.pickTerm !== 'function') {
        return await createTermAndInsert(target, langDir, options, callbacks, ui);
    }

    const result = await callbacks.pickTerm({ entries, target });
    if (!result || !result.picked) return { action: 'noop' };

    const picked = result.picked;

    if (picked.action === 'removeMarkup') {
        return await unwrapTarget(target, options);
    }

    if (picked.action === 'use' && picked.def) {
        return await useExistingTerm(target, picked.def.key, langDir, options, callbacks, ui, false);
    }

    if (picked.action === 'create') {
        const finalTerm = picked.query || result.query || target.lookup;
        return await createTermAndInsert(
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
 * @param {any} target
 * @param {any} options
 */
async function unwrapTarget(target, options) {
    const slice = String(options.text || '').slice(target.startOffset, target.endOffset);
    const inner = unwrapTermMarkup(slice);
    if (inner === null) return { action: 'noop' };

    const edits = [{ start: target.startOffset, end: target.endOffset, replacement: inner }];
    const ok = await options.applyEdits(edits);
    return { action: ok ? 'unwrap' : 'noop', edits: ok ? edits : [] };
}

/**
 * @param {any} target
 * @param {string} termText
 * @param {string} langDir
 * @param {any} options
 * @param {any} callbacks
 * @param {any} ui
 * @param {boolean} wasCreated
 */
async function useExistingTerm(target, termText, langDir, options, callbacks, ui, wasCreated) {
    const docPath = options.filePath;
    const format = resolveLinkFormat(options.languageId || 'markdown');
    const lang = inferLang(langDir);
    const termIndexPath = path.join(getTermOutputDir(langDir, lang), 'index.md');
    const anchor = `term-${slugify_latin_alphanumeric(termText)}`;

    const markup = buildTermMarkup({
        format,
        visibleText: target.visibleText,
        canonicalTerm: termText,
        docPath,
        langDir,
        termIndexPath,
        anchor,
        lang,
    });

    const current = String(options.text || '').slice(target.startOffset, target.endOffset).trim();
    if (current === markup) return { action: 'noop', term: termText };

    const edits = [{ start: target.startOffset, end: target.endOffset, replacement: markup }];
    const ok = await options.applyEdits(edits);
    if (!ok) return { action: 'noop', term: termText };

    const regenerated = await saveAndRegenerate(langDir, termText, wasCreated, callbacks, ui);
    return { action: 'wrap', term: termText, wasCreated, edits, regenerated };
}

/**
 * @param {any} target
 * @param {string} langDir
 * @param {any} options
 * @param {any} callbacks
 * @param {any} ui
 */
async function createTermAndInsert(target, langDir, options, callbacks, ui) {
    const lang = inferLang(langDir);
    const dictionary = loadTermDictionary(langDir, lang);

    if (dictionary.has(target.lookup)) {
        return await useExistingTerm(target, target.lookup, langDir, options, callbacks, ui, false);
    }

    let definition = options.definition;
    if (definition === undefined) {
        if (typeof callbacks.inputDefinition !== 'function') {
            throw new Error('term.add: ui.inputDefinition callback or "definition" option is required');
        }
        definition = await callbacks.inputDefinition(target.lookup);
    }
    if (!definition || !String(definition).trim()) return { action: 'noop' };

    let category = options.category;
    if (category === undefined && typeof callbacks.inputCategory === 'function') {
        category = await callbacks.inputCategory();
    }

    const added = appendTermToDictionary(
        langDir,
        {
            term: target.lookup,
            definition: String(definition).trim(),
            category: category && String(category).trim() ? String(category).trim() : undefined,
        },
        lang
    );

    if (!added) {
        ui.warn(translate(nls_ts.plugin.term.add.warning.alreadyInDictionary, target.lookup));
        return { action: 'noop', term: target.lookup };
    }

    return await useExistingTerm(target, target.lookup, langDir, options, callbacks, ui, true);
}

/**
 * @param {string} langDir
 * @param {string} termText
 * @param {boolean} wasCreated
 * @param {any} callbacks
 * @param {any} ui
 */
async function saveAndRegenerate(langDir, termText, wasCreated, callbacks, ui) {
    if (typeof callbacks.saveDocument === 'function') {
        const saved = await callbacks.saveDocument();
        if (!saved) {
            ui.warn(translate(nls_ts.plugin.term.add.warning.saveFailed, termText));
            return null;
        }
    }

    const docsRoot = path.dirname(langDir);
    try {
        const results = runGeneration(docsRoot);
        if (results.failed.length > 0) {
            ui.warn(
                translate(nls_ts.plugin.term.add.warning.indexFailed, termText, results.failed.join(', '))
            );
            return results;
        }
        ui.info(
            wasCreated
                ? translate(nls_ts.plugin.term.add.info.dictUpdatedAndIndex, termText)
                : translate(nls_ts.plugin.term.add.info.usedAndIndex, termText)
        );
        return results;
    } catch (err) {
        const m = err instanceof Error ? err.message : String(err);
        ui.warn(translate(nls_ts.plugin.term.add.warning.indexFailed, termText, m));
        return null;
    }
}

module.exports = { run, termEntries };