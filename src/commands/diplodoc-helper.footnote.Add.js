// src/commands/diplodoc-helper.footnote.Add.js

'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { run: footnoteAddRun } = require('../plugins/footnote/footnote.add.js');

async function ux_footnote_add() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.footnote.add.error.noEditor));
        return;
    }
    if (editor.document.languageId !== 'markdown') {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.footnote.add.error.notMarkdown));
        return;
    }

    const selection = editor.selection;
    if (selection.isEmpty) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.footnote.add.error.noSelection));
        return;
    }

    const selectedText = editor.document.getText(selection);
    if (!selectedText || selectedText.trim().length === 0) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.footnote.add.error.emptySelection));
        return;
    }

    const footnoteContent = await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.footnote.add.input.prompt),
        placeHolder: translate(nls_ts.plugin.footnote.add.input.placeHolder),
        validateInput: v =>
            !v || v.trim().length === 0 ? translate(nls_ts.plugin.footnote.add.input.error.empty) : null,
    });

    if (footnoteContent === undefined) return;

    try {
        const document = editor.document;
        const fullText = document.getText();
        const selectionStart = document.offsetAt(selection.start);
        const selectionEnd = document.offsetAt(selection.end);

        const { edits, newNumber } = footnoteAddRun({
            fullText,
            selectionStart,
            selectionEnd,
            footnoteContent: footnoteContent.trim(),
        });

        const ok = await editor.edit(editBuilder => {
            for (const e of edits) {
                const start = document.positionAt(e.index);
                const end = document.positionAt(e.index + e.length);
                editBuilder.replace(new vscode.Range(start, end), e.replacement);
            }
        });

        if (!ok) {
            vscode.window.showErrorMessage(translate(nls_ts.plugin.footnote.add.error.failed));
            return;
        }

        vscode.window.showInformationMessage(translate(nls_ts.plugin.footnote.add.info.success, newNumber));
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_footnote_add };