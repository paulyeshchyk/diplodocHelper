// diplodoc-helper.context.WipeEmptyDirectories.js

'use strict';
const vscode = require('vscode');
const { contextWipeModule } = require('../plugins/context/context.wipe.module.ts');

/**
 * @param {any} uri
 */
async function ux_directories_wipe(uri) {
    try {
        const impl = await contextWipeModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_directories_wipe };