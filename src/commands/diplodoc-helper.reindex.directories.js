// src/commands/diplodoc-helper.section.ReindexDirectories.js

'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { reindexDirectoriesModule } = require('../plugins/reindexer/reindexer.directories.module.ts');
const { reindexDirectory } = require('../plugins/reindexer/reindexer.directories.js');

/**
 * @param {any} uri
 */
async function ux_reindex_directories(uri) {
    if (!uri) return;
    const targetDir = uri.fsPath;

    /**
     * @type {string | any[]}
     */
    let allWarnings = [];
    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: translate(nls_ts.plugin.section.reindex.progress.text),
            cancellable: false,
        },
        async () => {
            try {
                const impl = await reindexDirectoriesModule.load();
                await impl.run({
                    rootDir: targetDir,
                    uiMode: 'vscode',
                });
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                vscode.window.showErrorMessage(msg);
                return;
            }
            allWarnings = reindexDirectory(targetDir);
        },
    );

    vscode.window.showInformationMessage(translate(nls_ts.plugin.section.reindex.info.success));

    if (allWarnings.length > 0) {
        showWarnings(allWarnings);
    }
}

/**
 * @param {any[]} warnings
 */
function showWarnings(warnings) {
    const messages = new Set();
    for (const w of warnings) {
        messages.add(w.message);
    }
    if (messages.size === 0) return;
    const messageList = Array.from(messages).join('\n');
    vscode.window.showWarningMessage(
        translate(nls_ts.plugin.section.reindex.warning.text),
        { modal: true, detail: messageList },
        translate(nls_ts.plugin.section.reindex.warning.button),
    );
}


/**
 * @param {{ fsPath: any; }} uri
 */
async function ux_reindex_compact(uri) {
    if (!uri || !uri.fsPath) return;

    // «Сжать» = переиндексировать уровень uri и всех потомков
    // (сам uri не переименовывается — его имя = title, а title не наш)
    const targetDir = uri.fsPath;

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: translate(nls_ts.plugin.section.reindex.progress.text),
            cancellable: false
        },
        async () => {
            try {
                const impl = await reindexDirectoriesModule.load();
                await impl.run({
                    rootDir: targetDir,
                    uiMode: 'vscode',
                    compact: true,
                    // по умолчанию не переставляем toc — только перенумеровываем
                    sortOrder: 'none',
                });
            } catch (err) {
                vscode.window.showErrorMessage(err instanceof Error ? err.message : String(err));
                return;
            }
            const ws = reindexDirectory(targetDir, { compact: true, sortOrder: 'none' });
            if (ws.length > 0) showWarnings(ws);
        },
    );

    vscode.window.showInformationMessage(translate(nls_ts.plugin.section.reindex.info.success));
}

module.exports = { ux_reindex_directories, ux_reindex_compact };