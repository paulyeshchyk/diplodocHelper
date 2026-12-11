// @ts-nocheck
'use strict';
const path = require('path');
const { runGeneration } = require('./terms.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

const DOCS_FOLDER_NAME = 'docs';

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    let docsRoot = options.docsDir;
    if (!docsRoot) {
        const workspaceFolders = options.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            throw new Error('term.generate: docsDir or workspaceFolders is required');
        }
        docsRoot = path.join(workspaceFolders[0].uri.fsPath, DOCS_FOLDER_NAME);
    }

    const results = runGeneration(docsRoot);

    if (results.success.length > 0) {
        ui.info(`Термины собраны: ${results.success.join(', ')}`);
    } else if (results.failed.length > 0) {
        ui.error(`Не удалось собрать термины: ${results.failed.join(', ')}. См. лог расширения.`);
    } else {
        ui.warn('Терминов не найдено ни в одном языке.');
    }

    return results;
}

module.exports = { run };