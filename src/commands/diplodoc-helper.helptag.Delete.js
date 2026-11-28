// src/commands/diplodoc-helper.helptag.Delete.js

'use strict';
const vscode = require('vscode');
const { helptagDeleteModule } = require('../plugins/helptag/helptag.delete.module.ts');

/**
 * @param {any} uri
 */
async function ux_helptag_delete(uri) {
    try {
        const impl = await helptagDeleteModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_helptag_delete };