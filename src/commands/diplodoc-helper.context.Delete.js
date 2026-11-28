// src/commands/diplodoc-helper.context.Delete.js

'use strict';
const vscode = require('vscode');
const { contextDeleteModule } = require('../plugins/context/context.delete.module.ts');

/**
 * @param {any} uri
 */
async function ux_context_delete(uri) {
    try {
        const impl = await contextDeleteModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_context_delete };