// src/commands/diplodoc-section.convert.toSection.js
'use strict';

const vscode = require('vscode');
const { sectionConvertToSectionModule } = require('../plugins/section/section.convert.toSection.module.ts');

/**
 * @param {vscode.Uri} [uri]
 */
async function ux_section_convert_toSection(uri) {
    try {
        if (!uri) {
            const editor = vscode.window.activeTextEditor;
            uri = editor?.document?.uri;
        }
        if (!uri) {
            vscode.window.showErrorMessage('Diplodoc: не выбран файл или папка');
            return;
        }

        const impl = await sectionConvertToSectionModule.load();
        await impl.run({ uri, fsPath: uri.fsPath, uiMode: 'vscode' });

        vscode.window.showInformationMessage(
            `Diplodoc: ${require('path').basename(uri.fsPath)} → раздел`,
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Diplodoc: ${msg}`);
    }
}

module.exports = { ux_section_convert_toSection };