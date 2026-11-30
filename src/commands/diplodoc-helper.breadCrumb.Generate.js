'use strict';
const vscode = require('vscode');
const path = require('path');
const { nls_ts, translate } = require('../nls_ts.js');
const { breadcrumbModule } = require('../plugins/breadcrumb/breadcrumb.module.ts');

async function ux_breadcrumbs_generate() {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
        vscode.window.showWarningMessage(translate(nls_ts.plugin.breadcrumb.generate.error.foldernotfound, 'Нет открытой папки'));
        return;
    }

    try {
        const impl = await breadcrumbModule.load();
        // breadcrumbModule ожидает buildDir. Вычисляем его относительно корня воркспейса.
        const projectRoot = workspaceFolders[0].uri.fsPath;
        const buildDir = path.join(projectRoot, '..', 'build').replace(/\\/g, '/');

        await impl.run({
            projectRoot,
            buildDir,
            uiMode: 'vscode',
        });

        vscode.window.showInformationMessage(
            translate(nls_ts.plugin.breadcrumb.generate.info.success, 'build')
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(
            translate(nls_ts.plugin.breadcrumb.generate.error.foldernotfound, msg)
        );
    }
}

module.exports = { ux_breadcrumbs_generate };