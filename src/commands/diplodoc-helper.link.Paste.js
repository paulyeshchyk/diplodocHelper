'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { getCursorContext, indentMultilinedText } = require('./diplodoc-helper.cursor.Context.js');
const { run: linkPasteRun, parseClipboardLink } = require('../plugins/link/link.paste.js');
const { promptAnchorSelection } = require('../plugins/utils/link.utils.js');

async function ux_link_paste() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    try {
        const doc = editor.document;
        const selection = editor.selection;
        const selectionRange = new vscode.Range(selection.start, selection.end);
        const selectedText = selection.isEmpty ? '' : doc.getText(selectionRange);
        const hasSelection = selectedText.length > 0;
        const insertPosition = selection.active;
        const sourceFilePath = doc.uri.fsPath;
        const cursorContext = getCursorContext(editor);

        const clipboardText = await vscode.env.clipboard.readText();
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

        const linkText = await linkPasteRun({
            clipboardText,
            sourceFilePath,
            workspaceRoot,
            shouldRenderAsHtml: cursorContext.isHtml,
            overrideLinkName: hasSelection ? selectedText : null,
            // Замыкание: передаём translate как translateFn,
            // чтобы link.paste.js не знал про i18n
            promptAnchor: (/** @type {any[]} */ anchors) => promptAnchorSelection(anchors, translate),
            uiMode: 'vscode',
        });

        if (linkText === null) return;

        const applied = await editor.edit(editBuilder => {
            if (hasSelection) {
                editBuilder.replace(selectionRange, linkText);
            } else {
                const indentedText = indentMultilinedText(linkText, cursorContext.listIndent);
                editBuilder.insert(insertPosition, indentedText);
            }
        });

        if (!applied) {
            vscode.window.showWarningMessage(translate(nls_ts.plugin.link.paste.error.critical));
        }
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        const template = `${translate(nls_ts.plugin.link.paste.error.critical)}: ${msg}`;
        vscode.window.showErrorMessage(template);
    }
}

module.exports = { ux_link_paste, parseClipboardLink };