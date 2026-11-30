'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../nls_ts.js');
const { smartDeleteModule } = require('../plugins/smart/smart.delete.module.ts');
const { isDiplodocSection } = require('../plugins/utils/path.directory.js');
const { buildMdFileReferences } = require('./diplodoc-helper.file.md.js');
const { getLanguageRoot } = require('../plugins/utils/path.directory.js');
const { FileDeleteMessageBuilder, SectionDeleteMessageBuilder } = require('./vscode.message.builder.js');

/**
 * @param {{ fsPath: any; }} uri
 */
async function ux_smart_delete(uri) {
    if (!uri) return;
    const targetPath = uri.fsPath;
    const targetName = path.basename(targetPath);
    const projectRoot = getLanguageRoot(targetPath);
    const isDirectory = fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory();
    const isSection = isDirectory && isDiplodocSection(targetPath);

    // 1. Получаем ссылки для подтверждения
    const references = await buildMdFileReferences(targetPath, projectRoot);
    const Builder = isSection ? new SectionDeleteMessageBuilder(targetName) : new FileDeleteMessageBuilder(isDirectory, targetName);
    const message = Builder.build(references);

    const confirmLabel = translate(nls_ts.plugin.section.delete.confirmation.title);
    const confirm = await vscode.window.showWarningMessage(message, { modal: true }, confirmLabel);

    if (confirm !== confirmLabel) return;

    // 2. Выполняем через модуль
    try {
        const impl = await smartDeleteModule.load();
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

module.exports = { ux_smart_delete };