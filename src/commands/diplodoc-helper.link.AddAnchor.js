'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { linkAddAnchorModule } = require('../plugins/link/link.addAnchor.module.ts');

async function ux_add_anchor() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.link.addAnchor.error.noEditor));
        return;
    }
    if (editor.document.languageId !== 'markdown') {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.link.addAnchor.error.notMarkdown));
        return;
    }

    const selection = editor.selection;
    if (selection.isEmpty) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.link.addAnchor.error.noSelection));
        return;
    }

    const selectedText = editor.document.getText(selection);
    if (!selectedText || selectedText.trim().length === 0) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.link.addAnchor.error.emptySelection));
        return;
    }

    const rawId = await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.link.addAnchor.input.prompt),
        placeHolder: translate(nls_ts.plugin.link.addAnchor.input.placeHolder),
        validateInput: value => {
            if (!value || value.trim().length === 0) {
                return translate(nls_ts.plugin.link.addAnchor.input.error.empty);
            }
            if (/[^a-zA-Z0-9\u0400-\u04FF\-_]/.test(value)) {
                return translate(nls_ts.plugin.link.addAnchor.input.error.invalidChars);
            }
            return null;
        },
    });

    if (!rawId) return;

    try {
        const impl = await linkAddAnchorModule.load();
        // Мы не вызываем impl.run напрямую для получения значения, а используем бизнес-логику через модуль,
        // но поскольку нам нужен return value, мы можем импортировать run напрямую (как в image.paste) 
        // или сделать так:
        const { run: addAnchorRun } = require('../plugins/link/link.addAnchor.js');
        const wrappedText = addAnchorRun({ text: selectedText, anchorId: rawId });

        await editor.edit(editBuilder => {
            editBuilder.replace(selection, wrappedText);
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_add_anchor };