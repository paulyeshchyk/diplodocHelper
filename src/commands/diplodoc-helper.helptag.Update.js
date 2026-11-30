// src/commands/diplodoc-helper.helptag.Update.js

'use strict';
const vscode = require('vscode');
const { helptagUpdateModule } = require('../plugins/helptag/helptag.update.module.ts');

/**
 * @param {any} uri
 */
async function ux_helptag_update(uri) {
    try {
        const impl = await helptagUpdateModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_helptag_update };