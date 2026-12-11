// @ts-nocheck
'use strict';
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection } = require('../utils/path.directory.js');
const { parse, remove } = require('../utils/frontmatter.utils.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @param {string | number | boolean} helptagValue
 */
async function confirmDelete(helptagValue) {
    const vscode = require('vscode');
    const confirm = await vscode.window.showWarningMessage(
        translate(nls_ts.plugin.helptag.delete.confirm.title, helptagValue),
        { modal: true },
        translate(nls_ts.plugin.helptag.delete.confirm.button)
    );
    return confirm === translate(nls_ts.plugin.helptag.delete.confirm.button);
}

/**
 * @param {fs.PathOrFileDescriptor} indexMdPath
 */
function readHelpTag(indexMdPath) {
    try {
        const content = fs.readFileSync(indexMdPath, 'utf8');
        const { data } = parse(content);
        return data.helptag || '';
    } catch {
        return '';
    }
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('helptag.delete: uri is required');
    }

    const sectionPath = uri.fsPath;
    if (!isDiplodocSection(sectionPath)) {
        return;
    }

    const indexMdPath = path.join(sectionPath, 'index.md');
    if (!fs.existsSync(indexMdPath)) return;

    const currentHelptag = readHelpTag(indexMdPath);
    if (!currentHelptag) return;

    const confirmed = await confirmDelete(currentHelptag);
    if (!confirmed) return;

    try {
        let content = fs.readFileSync(indexMdPath, 'utf8');
        content = remove(content, 'helptag');
        fs.writeFileSync(indexMdPath, content, 'utf8');
        ui.info(translate(nls_ts.plugin.helptag.delete.info.success, currentHelptag));
    } catch (err) {
        const msg = err instanceof Error ? err.message : `${err}`;
        throw new Error(translate(nls_ts.plugin.helptag.delete.error.critical, msg));
    }
}

module.exports = { run };