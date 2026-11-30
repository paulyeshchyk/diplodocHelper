'use strict';
const vscode = require('vscode');
const { run: termGenerateRun } = require('../plugins/terms/term.generate.js');

async function ux_terms_generate() {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) return;

    try {
        await termGenerateRun({
            workspaceFolders,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_terms_generate };