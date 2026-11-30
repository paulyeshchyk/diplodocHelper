// src/commands/diplodoc-helper.section.Rename.js

'use strict';

const vscode = require('vscode');
const { sectionRenameModule } = require('../plugins/section/section.rename.module.ts');

/**
 * @param {{ fsPath: string }} uri
 */
async function ux_section_rename(uri) {
    try {
        const impl = await sectionRenameModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_section_rename };