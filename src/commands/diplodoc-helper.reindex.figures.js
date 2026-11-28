// src/commands/diplodoc-helper.section.ReindexDirectories.js

'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { reindexFiguresModule } = require('../plugins/reindexer/reindexer.figures.module.ts');
const { DiplodocConfigFromWorkspace } = require('../config/vscode.config.manager.js');
const { CONFIG_KEY } = require('../contrib/config/constants.ts');

/**
 * @param {{ fsPath: any; }} uri
 */
async function ux_reindex_figures(uri) {
    if (!uri) return;
    const targetDir = uri.fsPath;

    let result = {
        success: false,
        total: 0,
        reason: 'not started',
    };

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: translate(nls_ts.plugin.section.reindex.progress.text),
            cancellable: false,
        },
        async () => {
            try {
                const impl = await reindexFiguresModule.load();
                const configObj = DiplodocConfigFromWorkspace(CONFIG_KEY);
                const vscodeLocale = vscode.env.language;
                await impl.run({
                    rootDir: targetDir,
                    lang: vscodeLocale,
                    configObj,
                    uiMode: 'vscode',
                });
                result.success = true;
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                result.success = false;
                result.reason = msg;
            }
        },
    );

    switch (result.success) {
        case true:
            vscode.window.showInformationMessage(
                translate(nls_ts.plugin.reindex.figures.info.successDetailed, result.total),
            );
            break;
        case false:
            vscode.window.showWarningMessage(
                translate(nls_ts.plugin.reindex.figures.info.failDetailed, result.reason || 'unknown'),
            );
            break;
    }
}

module.exports = { ux_reindex_figures };