// @ts-nocheck
// src/commands/diplodoc-helper.abbr.AddFootnote.js
'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { run: abbrAddFootnoteRun } = require('../plugins/abbrs/abbr.addFootnote.js');

async function ux_abbr_add_footnote() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage(
            translate(nls_ts.plugin.abbr.addFootnote.error.noEditor)
        );
        return;
    }
    const filePath = editor.document.uri.fsPath;
    if (!filePath.endsWith('abbreviations.yaml')) {
        vscode.window.showErrorMessage(
            translate(nls_ts.plugin.abbr.addFootnote.error.notAbbrFile)
        );
        return;
    }

    const cursorOffset = editor.document.offsetAt(editor.selection.active);

    const footnoteContent = await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.abbr.addFootnote.input.prompt),
        placeHolder: translate(nls_ts.plugin.abbr.addFootnote.input.placeHolder),
        validateInput: v =>
            !v || v.trim().length === 0
                ? translate(nls_ts.plugin.abbr.addFootnote.input.error.empty)
                : null,
    });
    if (footnoteContent === undefined) return;

    try {
        const document = editor.document;
        const fileText = document.getText();

        const result = await abbrAddFootnoteRun({
            filePath,
            fileText,
            cursorOffset,
            footnoteContent: footnoteContent.trim(),
            applyEdits: async (/** @type {any} */ edits) =>
                editor.edit(editBuilder => {
                    for (const e of edits) {
                        const start = document.positionAt(e.index);
                        const end = document.positionAt(e.index + e.length);
                        editBuilder.replace(new vscode.Range(start, end), e.replacement);
                    }
                }),
            saveDocument: async () => document.save(),
        });

        if (result && result.action === 'added') {
            vscode.window.showInformationMessage(
                translate(
                    nls_ts.plugin.abbr.addFootnote.info.success,
                    result.newNumber,
                    result.termKey
                )
            );
        }
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_abbr_add_footnote };