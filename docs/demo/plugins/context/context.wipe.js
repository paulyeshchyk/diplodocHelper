// @ts-nocheck
'use strict';
const { nls_ts, translate } = require('../../nls_ts.js');
const { cleanupEmptyDirectories, getLanguageRoot } = require('../utils/path.directory.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('context.wipe: uri is required');
    }

    const languageRoot = getLanguageRoot(uri.fsPath);
    const success = cleanupEmptyDirectories(uri.fsPath, languageRoot);

    if (success) {
        ui.info(translate(nls_ts.plugin.context.wipe.success, uri.fsPath));
    }
}

module.exports = { run };