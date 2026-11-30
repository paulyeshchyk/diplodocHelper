// diplodoc-helper.generateContexts.js

'use strict';
const vscode = require('vscode');
const { contextGenerateModule } = require('../plugins/context/context.generate.module.ts');

async function ux_context_run_generation() {
    try {
        const impl = await contextGenerateModule.load();
        await impl.run({
            workspaceFolders: vscode.workspace.workspaceFolders,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_context_run_generation };