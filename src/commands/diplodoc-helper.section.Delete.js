// src/commands/diplodoc-helper.section.Delete.js

'use strict';

const vscode = require('vscode');
const { sectionDeleteModule } = require('../plugins/section/section.delete.module.ts');

/**
 * @param {{ fsPath: string }} uri
 */
async function ux_section_delete(uri) {
    try {
        const impl = await sectionDeleteModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_section_delete };