'use strict';
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { loadGostDictionary } = require('./gosts.dictionary.js');
const { appendGostToDictionary } = require('./gosts.dictionary.writer.js');
const { getGostOutputDir, inferLang } = require('./gosts.paths.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const {
    createRelativeGostLink,
    createDirectHtmlGostLink,
    buildGostAnchor,
} = require('./gost.markup.js');

/**
 * @typedef {Object} GostInsertOptions
 * @property {string} filePath
 * @property {string} languageId
 * @property {string} [selectedText]
 * @property {string} [uiMode]
 * @property {Object} [ui]
 * @property {(opts: {entries: any[], selectedText: string}) => Promise<{picked: any, query: string} | null>} [ui.pickGost]
 * @property {(defaults?: {code?: string}) => Promise<import('./gost.add.js').GostEntry | null>} [ui.promptNewGost]
 */

/**
 * @param {any} item
 */
function toPickerEntry(item) {
    return {
        label: item.code,
        description: item.title,
        detail: item.status,
        gost: item,
    };
}

/**
 * @param {string} langDir
 * @param {string} lang
 */
function loadEntries(langDir, lang) {
    const raw = loadGostDictionary(langDir, lang) || [];
    return raw.map(toPickerEntry);
}

/**
 * Основная точка входа. Не знает про vscode.
 * @param {GostInsertOptions} opts
 * @returns {Promise<{ link: string; gost: any; wasCreated: boolean } | null>}
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const callbacks = options.ui || {};

    const filePath = options.filePath;
    if (!filePath) throw new Error('gost.insert: filePath is required');

    const langDir = getLanguageRoot(filePath);
    if (!langDir) throw new Error('gost.insert: langDir not resolved');

    const currentLang = inferLang(langDir) || 'ru';
    const selectedText = String(options.selectedText || '').trim();

    let entries = loadEntries(langDir, currentLang);

    let picked = null;
    let query = selectedText;

    if (typeof callbacks.pickGost === 'function') {
        const result = await callbacks.pickGost({ entries, selectedText });
        if (!result || !result.picked) return null;
        picked = result.picked;
        query = result.query || selectedText;
    } else if (entries.length > 0) {
        // Неинтерактивный режим (CLI) — берём первый по совпадению или первый в списке
        const match = entries.find(e => e.label.toLowerCase() === query.toLowerCase());
        picked = match || entries[0];
    } else {
        throw new Error('gost.insert: dictionary is empty and no UI callback provided');
    }

    let gost;
    let wasCreated = false;

    if (picked.isAdd) {
        if (typeof callbacks.promptNewGost !== 'function') {
            throw new Error('gost.insert: ui.promptNewGost callback is required for "add" action');
        }
        const newEntry = await callbacks.promptNewGost({ code: picked.query || query });
        if (!newEntry) return null;
        const added = appendGostToDictionary(langDir, newEntry, currentLang);
        if (!added) {
            ui.warn(`⚠️ ГОСТ ${newEntry.code} уже существует в справочнике.`);
            return null;
        }
        ui.info(`✅ ГОСТ ${newEntry.code} добавлен!`);
        gost = { ...newEntry, anchorId: buildGostAnchor(newEntry.code) };
        wasCreated = true;
    } else {
        gost = picked.gost;
        if (!gost.anchorId) {
            gost = { ...gost, anchorId: buildGostAnchor(gost.code) };
        }
    }

    const linkText = selectedText.length > 0 ? selectedText : gost.code;
    const anchor = gost.anchorId;
    const gostDir = getGostOutputDir(langDir, currentLang);
    const gostIndexPath = path.join(gostDir, 'index.md');

    /** @type {import('./gost.markup.js').GostLinkOptions} */
    const baseOptions = {
        format: 'html',
        pathType: 'direct',
        linkText,
        docPath: filePath,
        langDir,
        gostIndexPath,
        anchor,
        lang: currentLang,
    };

    const link = options.languageId === 'yaml'
        ? createDirectHtmlGostLink(baseOptions)
        : createRelativeGostLink(baseOptions);

    return { link, gost, wasCreated };
}

module.exports = { run, loadEntries, toPickerEntry };