// diplodoc-helper.image.PasteFromList.js
'use strict';
const vscode = require('vscode');
const path = require('path');
const { nls_ts, translate } = require('../nls_ts.js');
const { showImagePicker } = require('./vscode.prompts.imagePicker.js');
const { collectAllImages, run: imagePasteListRun } = require('../plugins/clipboard/image.paste.list.js');

async function ux_image_paste_list() {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'markdown') {
        vscode.window.showWarningMessage(translate('Команду можно использовать только в Markdown-файлах'));
        return;
    }

    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) return;

    const rootDir = workspaceFolders[0].uri.fsPath;
    const currentFilePath = editor.document.uri.fsPath;

    vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Сбор изображений...' },
        async () => {
            try {
                const images = await collectAllImages(rootDir);
                if (images.length === 0) {
                    vscode.window.showInformationMessage('Изображения не найдены');
                    return;
                }

                const formatDetail = (/** @type {{ type: string; id: any; targetPath: string; }} */ img) => {
                    return img.type === 'figure' ? `Figure • ${img.id}` : `Изображение • ${path.basename(img.targetPath)}`;
                };

                const selectedImage = await showImagePicker(images, rootDir, {
                    placeHolder: 'Выберите изображение для ссылки...',
                    formatDetail: formatDetail,
                });

                if (!selectedImage) return;

                const { markdownLink } = imagePasteListRun({
                    currentFilePath,
                    selectedImage,
                });

                await editor.edit(editBuilder => {
                    editBuilder.insert(editor.selection.active, markdownLink);
                });

                vscode.window.showInformationMessage(`Вставлена ссылка: ${selectedImage.caption || path.basename(selectedImage.targetPath)}`);
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                vscode.window.showErrorMessage(`Ошибка вставки: ${msg}`);
            }
        }
    );
}

module.exports = { ux_image_paste_list };