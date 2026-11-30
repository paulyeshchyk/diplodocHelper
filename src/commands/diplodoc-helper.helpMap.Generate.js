'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { helpMapModule } = require('../plugins/helpMap/helpmap.module.ts');

async function ux_helpmap_generate() {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showWarningMessage('Откройте папку проекта документации.');
        return;
    }

    try {
        const impl = await helpMapModule.load();
        await impl.run({
            workspaceFolders,
            uiMode: 'vscode',
        });
        vscode.window.showInformationMessage('Help Map успешно сгенерирован');
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Ошибка генерации Help Map: ${msg}`);
    }
}

module.exports = { ux_helpmap_generate };