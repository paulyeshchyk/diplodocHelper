// src/commands/diplodoc-helper.footnote.Reindex.js

'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { reindexFootnotesModule } = require('../plugins/reindexer/reindexer.footnotes.module.ts');

/**
 * @param {{ fsPath: any; }} uri
 */
async function ux_reindex_footnotes(uri) {
    if (!uri) return;
    const targetDir = uri.fsPath;

    let result = { success: false, total: 0, changed: 0, reason: 'not_started' };

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: translate(nls_ts.plugin.section.reindex.progress.text),
            cancellable: false,
        },
        async () => {
            try {
                const impl = await reindexFootnotesModule.load();
                await impl.run({
                    rootDir: targetDir,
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

    if (result.success) {
        vscode.window.showInformationMessage(
            translate(nls_ts.plugin.reindex.footnotes.info.successDetailed, result.total, result.changed),
        );
    } else {
        vscode.window.showWarningMessage(
            translate(nls_ts.plugin.reindex.footnotes.info.failDetailed, result.reason || 'unknown'),
        );
    }
}

module.exports = { ux_reindex_footnotes };