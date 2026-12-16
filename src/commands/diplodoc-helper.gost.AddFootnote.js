// @ts-nocheck
'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { gostAddFootnoteModule } = require('../plugins/gosts/gost.addFootnote.module.ts');
const { getLanguageRoot } = require('../plugins/utils/path.directory.js');
const { getGostDictionaryPath } = require('../plugins/gosts/gosts.dictionary.js');

async function ux_gost_add_footnote(uri) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage('Откройте файл gosts.yaml.');
    return;
  }
  const filePath = editor.document.uri.fsPath;
  const langDir = getLanguageRoot(filePath);
  if (!langDir) {
    vscode.window.showErrorMessage('Не удалось определить корень языка.');
    return;
  }
  const dictPath = getGostDictionaryPath(langDir);
  if (path.resolve(filePath) !== path.resolve(dictPath)) {
    const ok = await vscode.window.showWarningMessage(
      `Активный файл не является словарём ГОСТов. Открыть его?`,
      'Открыть', 'Отмена',
    );
    if (ok !== 'Открыть') return;
    const doc = await vscode.workspace.openTextDocument(dictPath);
    await vscode.window.showTextDocument(doc);
    return;
  }

  const footnoteContent = await vscode.window.showInputBox({
    prompt: 'Текст сноски (plain text, разрешён <a>)',
    ignoreFocusOut: true,
  });
  if (!footnoteContent) return;

  const cursorOffset = editor.document.offsetAt(editor.selection.active);
  try {
    const impl = await gostAddFootnoteModule.load();
    const result = await impl.run({
      filePath,
      cursorOffset,
      fileText: editor.document.getText(),
      footnoteContent,
      uiMode: 'vscode',
      applyEdits: async (edits) => {
        const e = new vscode.WorkspaceEdit();
        const uri = editor.document.uri;
        for (const ed of edits) {
          e.replace(
            uri,
            new vscode.Range(
              editor.document.positionAt(ed.index),
              editor.document.positionAt(ed.index + ed.length),
            ),
            ed.replacement,
          );
        }
        return vscode.workspace.applyEdit(e);
      },
      saveDocument: async () => editor.document.save(),
    });
    if (result?.action === 'added') {
      vscode.window.showInformationMessage(
        `Добавлена сноска [^${result.newNumber}] к "${result.termKey}".`,
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Ошибка: ${msg}`);
  }
}

module.exports = { ux_gost_add_footnote };