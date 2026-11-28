'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { nls_ts, translate } = require('../nls_ts.js');
const { slugify_latin_alphanumeric } = require('../plugins/utils/encoding.slugify.js');
const { getCursorContext, indentMultilinedText } = require('./diplodoc-helper.cursor.Context.js');
const { run: imagePasteRun } = require('../plugins/clipboard/image.paste.js');

async function ux_image_paste_clipboard() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage(translate(nls_ts.paste.image.error.noactiveeditor));
        return;
    }
    const document = editor.document;
    if (document.languageId !== 'markdown') {
        vscode.window.showWarningMessage(translate(nls_ts.paste.image.warning.mdfileonly));
        return;
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    const defaultFilename = translate(nls_ts.screenshot.name.prompt, timestamp);

    const userInput = await vscode.window.showInputBox({
        prompt: translate(nls_ts.screenshot.name.prompt),
        placeHolder: translate(nls_ts.screenshot.description.placeholder),
        value: defaultFilename,
        validateInput: value => {
            if (!value || value.trim().length === 0) {
                return 'Имя не может быть пустым';
            }
            const cleanName = slugify_latin_alphanumeric(value);
            if (cleanName.length === 0) {
                return translate(nls_ts.screenshot.name.error.wrongcharacters);
            }
            const imagesDir = path.join(path.dirname(document.uri.fsPath), 'images');
            const testPath = path.join(imagesDir, `${cleanName}.png`);
            if (fs.existsSync(testPath)) {
                return translate(nls_ts.filename.error.alreadyexists);
            }
            return null;
        },
    });
    if (!userInput) return;

    try {
        const result = await imagePasteRun({
            uri: document.uri,
            fileName: userInput,
            uiMode: 'vscode',
        });
        if (!result) return;

        const cursorContext = getCursorContext(editor);
        const indentedBlock = indentMultilinedText(result.figureBlock, cursorContext.listIndent);

        const position = editor.selection.active;
        const rangeToReplace = new vscode.Range(
            new vscode.Position(position.line, 0),
            position,
        );
        await editor.edit(editBuilder => {
            editBuilder.replace(rangeToReplace, indentedBlock);
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(translate(nls_ts.screenshot.error.notsaved, msg));
    }
}

module.exports = { ux_image_paste_clipboard };