'use strict';
const vscode = require('vscode');
const path = require('path');
const { contentDuplicateModule } = require('../plugins/content/content.duplicate.module.ts');
const {
  isDocumentAlreadyOpen,
  pickTargetMdFile,
  pickInsertMode,
  insertIntoTargetDocument,
} = require('./diplodoc-helper.content.transfer');

async function ux_content_duplicate() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage('Нет активного редактора.');
    return;
  }
  const doc = editor.document;
  if (doc.languageId !== 'markdown') {
    vscode.window.showErrorMessage('Команда работает только в Markdown-файлах.');
    return;
  }
  const selection = editor.selection;
  if (selection.isEmpty) {
    vscode.window.showErrorMessage('Выделите фрагмент текста для дублирования.');
    return;
  }

  const sourcePath = doc.uri.fsPath;
  const rawContent = doc.getText(selection);

  try {
    const impl = await contentDuplicateModule.load();
    await impl.run({
      sourcePath,
      rawContent,
      uiMode: 'vscode',
      ui: {
        pickTarget: (/** @type {string} */ src) => pickTargetMdFile(src, 'Выберите целевой Markdown-файл для дублирования'),
        pickInsertMode: (/** @type {boolean} */ wasOpen) => pickInsertMode(wasOpen),
        isDocumentAlreadyOpen: (/** @type {string} */ p) => isDocumentAlreadyOpen(p),
        applyTargetEdits: async (/** @type {string} */ targetPath, /** @type {string} */ text, /** @type {'end' | 'cursor'} */ insertModeId, /** @type {boolean} */ wasTargetOpen) => {
          const result = await insertIntoTargetDocument(targetPath, text, insertModeId, wasTargetOpen);
          if (result.ok && result.targetDoc && result.targetDoc.isDirty) {
            await result.targetDoc.save();
          }
          return result;
        },
        saveDocument: async () => true, // уже сохраняется в applyTargetEdits
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Ошибка дублирования: ${msg}`);
  }
}

module.exports = { ux_content_duplicate };