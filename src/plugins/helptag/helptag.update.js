// @ts-nocheck
'use strict';
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection } = require('../utils/path.directory.js');
const { parse, update } = require('../utils/frontmatter.utils.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @param {string} currentHelptag
 */
async function promptHelptag(currentHelptag) {
    const vscode = require('vscode');
    return await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.helptag.update.prompt.add),
        value: currentHelptag,
        placeHolder: translate(nls_ts.plugin.helptag.update.placeholder.add),
        validateInput: value => {
            if (!value || value.trim() === '') {
                return translate(nls_ts.plugin.helptag.update.error.empty);
            }
            return null;
        },
    });
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('helptag.update: uri is required');
    }

    const sectionPath = uri.fsPath;
    if (!isDiplodocSection(sectionPath)) {
        ui.warn(translate(nls_ts.plugin.helptag.update.error.incorrectSection));
        return;
    }

    const indexMdPath = path.join(sectionPath, 'index.md');
    let currentHelptag = '';
    if (fs.existsSync(indexMdPath)) {
        const content = fs.readFileSync(indexMdPath, 'utf8');
        const { data } = parse(content);
        currentHelptag = data.helptag || '';
    }

    const newHelptag = await promptHelptag(currentHelptag);
    if (newHelptag === undefined) return;

    try {
        let content = fs.readFileSync(indexMdPath, 'utf8');
        content = update(content, 'helptag', newHelptag.trim());
        fs.writeFileSync(indexMdPath, content, 'utf8');
        ui.info(translate(nls_ts.plugin.helptag.update.info.success, newHelptag));
    } catch (err) {
        const msg = err instanceof Error ? err.message : `${err}`;
        throw new Error(translate(nls_ts.plugin.helptag.update.error.critical, msg));
    }
}

module.exports = { run };