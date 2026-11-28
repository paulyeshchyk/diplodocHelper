// src/commands/diplodoc-helper.context.Update.js
'use strict';
const vscode = require('vscode');
const { contextUpdateModule } = require('../plugins/context/context.update.module.ts');

/**
 * @param {any} uri
 */
async function ux_context_update(uri) {
    try {
        const impl = await contextUpdateModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_context_update };