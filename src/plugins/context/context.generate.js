// @ts-nocheck
'use strict';
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { runGeneration } = require('../contexts/contexts.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);

    const workspaceFolders = options.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        throw new Error('context.generate: workspaceFolders is required');
    }

    const projectRoot = workspaceFolders[0].uri.fsPath;
    const DOCS_ROOT = path.join(projectRoot, 'docs');

    const results = runGeneration(DOCS_ROOT);

    if (results.success.length > 0) {
        const langs = results.success.join(', ');
        ui.info(translate(nls_ts.plugin.context.generate.info.success, langs));
    } else {
        throw new Error(translate(nls_ts.plugin.context.generate.error.notfound));
    }
}

module.exports = { run };