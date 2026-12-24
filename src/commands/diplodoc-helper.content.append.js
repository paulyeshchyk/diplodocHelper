// src/commands/diplodoc-helper.content.append.js
'use strict';

const vscode = require('vscode');
const { contentAppendModule } = require('../plugins/content/content.append.module.ts');

/**
 * Вызывается либо из explorer/context (arg1 = resourceUri, arg2 = selectedUris[]),
 * либо из палитры (arg1 = undefined — берём активный редактор).
 *
 * @param {vscode.Uri} [uri]
 * @param {vscode.Uri[]} [_selected]
 */
async function ux_append_content(uri, _selected) {
    try {
        if (!uri) {
            const editor = vscode.window.activeTextEditor;
            uri = editor?.document?.uri;
        }
        if (!uri) {
            vscode.window.showErrorMessage('Diplodoc: не выбран файл или папка');
            return;
        }

        const impl = await contentAppendModule.load();
        await impl.run({
            uri,
            fsPath: uri.fsPath,
            uiMode: 'vscode',
        });

        vscode.window.showInformationMessage(
            `Diplodoc: ${require('path').basename(uri.fsPath)} добавлен в toc.yaml`,
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Diplodoc: ${msg}`);
    }
}

module.exports = { ux_append_content };