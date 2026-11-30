'use strict';
const vscode = require('vscode');
const { run: gostAddRun } = require('../plugins/gosts/gost.add.js');

async function ux_gost_add() {
    const editor = vscode.window.activeTextEditor;
    const uri = editor ? editor.document.uri : vscode.workspace.workspaceFolders?.[0]?.uri;
    if (!uri) {
        vscode.window.showErrorMessage('Не удалось определить путь к проекту.');
        return;
    }

    let defaultCode = '';
    if (editor && !editor.selection.isEmpty) {
        defaultCode = editor.document.getText(editor.selection).trim();
    }

    const code = await vscode.window.showInputBox({
        prompt: 'Обозначение (напр. ГОСТ 11371-78)',
        value: defaultCode,
        ignoreFocusOut: true,
    });
    if (!code) return;

    const title = await vscode.window.showInputBox({
        prompt: 'Название (напр. Шайба)',
        ignoreFocusOut: true,
    });
    if (!title) return;

    const date = await vscode.window.showInputBox({
        prompt: 'Дата введения',
        ignoreFocusOut: true,
    });

    const status = await vscode.window.showInputBox({
        prompt: 'Статус (Действующий, Заменён...)',
        ignoreFocusOut: true,
    });

    const description = await vscode.window.showInputBox({
        prompt: 'Дополнительная информация',
        ignoreFocusOut: true,
    });

    try {
        gostAddRun({
            filePath: uri.fsPath,
            entry: {
                code: code.trim(),
                title: title.trim(),
                date: date ? date.trim() : '',
                status: status ? status.trim() : '',
                description: description ? description.trim() : '',
            },
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_gost_add };