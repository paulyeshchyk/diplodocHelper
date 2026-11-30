//diplodoc-helper.link.Copy.js

'use strict';
const vscode = require('vscode');
const { linkCopyModule } = require('../plugins/clipboard/link.copy.module.ts');

/**
 * @param {any} uri
 */
async function ux_link_copy(uri) {
    try {
        const impl = await linkCopyModule.load();
        await impl.run({
            uri,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_link_copy };