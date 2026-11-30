'use strict';

const vscode = require('vscode');
const { sectionAddModule } = require('../plugins/section/section.add.module.ts');

/**
 * UX-вход команды diplodoc-helper.section.create.
 * @param {{ fsPath: string }} uri
 */
async function ux_section_create(uri) {
    try {
        const impl = await sectionAddModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_section_create };