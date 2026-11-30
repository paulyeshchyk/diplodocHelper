// src/commands/diplodoc-helper.file.Delete.js

'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../nls_ts.js');
const { fileDeleteModule } = require('../plugins/file/file.delete.module.ts');
const { buildMdFileReferences } = require('./diplodoc-helper.file.md.js');
const { getLanguageRoot } = require('../plugins/utils/path.directory.js');
const { FileDeleteMessageBuilder } = require('./vscode.message.builder.js');

/**
 * @param {{ fsPath: any; }} uri
 */
async function ux_file_delete(uri) {
    if (!uri) return;
    const deletedPath = uri.fsPath;
    const targetName = path.basename(deletedPath);
    const projectRoot = getLanguageRoot(deletedPath);
    const isDirectory = fs.statSync(deletedPath).isDirectory();

    // 1. Сначала получаем ссылки для показа предупреждения
    const references = await buildMdFileReferences(deletedPath, projectRoot);
    const message = new FileDeleteMessageBuilder(isDirectory, targetName).build(references);

    // 2. Запрашиваем подтверждение в VS Code
    const confirm = await vscode.window.showWarningMessage(message, { modal: true }, 'Удалить');
    if (confirm !== 'Удалить') return;

    // 3. Выполняем удаление через модуль
    try {
        const impl = await fileDeleteModule.load();
        await impl.run({
            uri,
            stubText: '**удалено**',
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Ошибка удаления: ${msg}`);
    }
}

module.exports = { ux_file_delete };