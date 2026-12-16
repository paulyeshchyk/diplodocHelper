'use strict';
const fs = require('fs');
const { nls_ts, translate } = require('../../nls_ts.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { appendGostToDictionary } = require('./gosts.dictionary.writer.js');
const { inferLang } = require('./gosts.paths.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @typedef {Object} GostEntry
 * @property {string} code
 * @property {string} title
 * @property {string} [date]
 * @property {string} [status]
 * @property {string} [description]
 * @property {string} [type]
 * @property {string | any[]} [footNotes]
 */

/**
 * @typedef {Object} GostAddOptions
 * @property {string} filePath
 * @property {GostEntry} entry
 * @property {string} [langDir]
 * @property {string} [uiMode]
 */

/**
 * Добавляет запись ГОСТа в словарь. Не знает про vscode.
 * @param {GostAddOptions} opts
 * @returns {{ added: boolean; code: string; message: string }}
 */
function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    const filePath = options.filePath;
    if (!filePath) throw new Error('gost.add: filePath is required');

    const entry = options.entry;
    if (!entry || !entry.code || !entry.title) {
        throw new Error('gost.add: entry.code and entry.title are required');
    }

    const langDir = options.langDir || getLanguageRoot(filePath);
    if (!langDir || !fs.existsSync(langDir)) {
        throw new Error(translate(nls_ts.plugin.gost?.add?.error?.notInLanguageFolder
            ?? 'plugin.gost.add.error.notInLanguageFolder'));
    }

    const normalized = {
        code: String(entry.code).trim(),
        title: String(entry.title).trim(),
        date: entry.date ? String(entry.date).trim() : '',
        status: entry.status ? String(entry.status).trim() : '',
        description: entry.description ? String(entry.description).trim() : '',
        type: entry.type ? String(entry.type).trim() : '',
    };

    const added = appendGostToDictionary(langDir, normalized, inferLang(langDir));

    if (added) {
        const msg = `✅ ГОСТ ${normalized.code} добавлен!`;
        ui.info(msg);
        return { added: true, code: normalized.code, message: msg };
    }

    const msg = `⚠️ ГОСТ ${normalized.code} уже существует в справочнике.`;
    ui.warn(msg);
    return { added: false, code: normalized.code, message: msg };
}

module.exports = { run };