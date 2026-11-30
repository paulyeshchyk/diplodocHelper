// src/commands/diplodoc-helper.section.Move.js

'use strict';

const vscode = require('vscode');
const { sectionMoveModule } = require('../plugins/section/section.move.module.ts');

/**
 * @param {{ fsPath: string }} uri
 */
async function ux_section_move(uri) {
    try {
        const impl = await sectionMoveModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_section_move };