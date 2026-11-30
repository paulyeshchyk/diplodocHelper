// @ts-nocheck
// src/commands/diplodoc-helper.content.Move.js
'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { contentMoveModule } = require('../plugins/content/content.move.module.ts');
const { findFiles } = require('./diplodoc-helper.files');
const { getLanguageRoot } = require('../plugins/utils/path.directory.js');

/**
 * @param {string} filePath
 */
function isDocumentAlreadyOpen(filePath) {
  const targetResolved = path.resolve(filePath);
  for (const ed of vscode.window.visibleTextEditors) {
    if (path.resolve(ed.document.uri.fsPath) === targetResolved) {
      return true;
    }
  }
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      const input = tab.input;
      if (input?.uri && path.resolve(input.uri.fsPath) === targetResolved) {
        return true;
      }
    }
  }
  return false;
}

/**
 * @param {string} sourcePath
 */
async function pickTargetMdFile(sourcePath) {
  const langRoot = getLanguageRoot(sourcePath);
  const root =
    langRoot && fs.existsSync(langRoot)
      ? langRoot
      : vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!root) {
    vscode.window.showErrorMessage('Не удалось определить корень документации.');
    return null;
  }
  const allMd = await findFiles(root, '.md');
  const sourceResolved = path.resolve(sourcePath);
  const items = allMd
    .filter(p => path.resolve(p) !== sourceResolved)
    .map(p => ({
      label: path.basename(p),
      description: path.relative(root, p).replace(/\\/g, '/'),
      path: p,
    }))
    .sort((a, b) => a.description.localeCompare(b.description, 'ru'));
  if (items.length === 0) {
    vscode.window.showWarningMessage('Других Markdown-файлов не найдено.');
    return null;
  }
  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: 'Выберите целевой Markdown-файл',
    matchOnDescription: true,
  });
  return picked ? picked.path : null;
}

async function ux_content_move() {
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
    vscode.window.showErrorMessage('Выделите фрагмент текста для переноса.');
    return;
  }

  const sourcePath = doc.uri.fsPath;
  const rawContent = doc.getText(selection);
  if (!rawContent.trim()) {
    vscode.window.showErrorMessage('Выделение пустое.');
    return;
  }
  const fullText = doc.getText();
  const selectionStart = doc.offsetAt(selection.start);
  const selectionEnd = doc.offsetAt(selection.end);

  try {
    const impl = await contentMoveModule.load();
    const result = await impl.run({
      sourcePath,
      fullText,
      selectionStart,
      selectionEnd,
      rawContent,
      uiMode: 'vscode',
      ui: {
        // --- выбор целевого файла ---
        pickTarget: async (/** @type {any} */ srcPath) => {
          return await pickTargetMdFile(srcPath);
        },

        // --- проверка, открыт ли документ ---
        isDocumentAlreadyOpen: (/** @type {any} */ filePath) => {
          return isDocumentAlreadyOpen(filePath);
        },

        // --- куда вставлять ---
        pickInsertMode: async (/** @type {any} */ wasTargetOpen) => {
          if (!wasTargetOpen) {
            return { label: 'В конец файла', id: 'end' };
          }
          const picked = await vscode.window.showQuickPick(
            [
              { label: 'В конец файла', id: 'end' },
              { label: 'В позицию курсора открытого файла', id: 'cursor' },
            ],
            { placeHolder: 'Куда вставить контент?' },
          );
          return picked || null;
        },

        // --- применить правки к source ---
        applySourceEdits: async (/** @type {any} */ edits) => {
          return await editor.edit(eb => {
            // Удаляем выделение
            eb.delete(selection);
            // Применяем remap-правки для оставшихся ссылок
            for (const item of edits) {
              // Пропускаем правку удаления (она уже сделана через eb.delete)
              if (item.start === selectionStart && item.end === selectionEnd && item.replacement === '') {
                continue;
              }
              const range = new vscode.Range(
                doc.positionAt(item.start),
                doc.positionAt(item.end),
              );
              eb.replace(range, item.replacement);
            }
          });
        },

        // --- применить правки к target ---
        applyTargetEdits: async (/** @type {string} */ targetPath, /** @type {string} */ adaptedText, /** @type {string} */ insertModeId, /** @type {any} */ wasTargetOpen) => {
          const targetUri = vscode.Uri.file(targetPath);
          const targetDoc = await vscode.workspace.openTextDocument(targetUri);
          const targetEditor = await vscode.window.showTextDocument(targetDoc, {
            preview: false,
            viewColumn: vscode.ViewColumn.Beside,
          });

          let insertPos;
          let textToInsert;

          if (insertModeId === 'cursor' && wasTargetOpen) {
            insertPos = targetEditor.selection.active;
            textToInsert = adaptedText;
          } else {
            const lastLine = targetDoc.lineCount - 1;
            insertPos = new vscode.Position(lastLine, targetDoc.lineAt(lastLine).text.length);
            const targetText = targetDoc.getText();
            const needsLeadingNl =
              targetText.length > 0 &&
              !targetText.endsWith('\n') &&
              !adaptedText.startsWith('\n');
            textToInsert = (needsLeadingNl ? '\n' : '') + adaptedText;
          }

          const inserted = await targetEditor.edit(eb => {
            eb.insert(insertPos, textToInsert);
          });

          return { ok: inserted, targetDoc };
        },

        // --- сохранить документ ---
        saveDocument: async (/** @type {string} */ which) => {
          if (which === 'source' && doc.isDirty) {
            await doc.save();
          }
          // target сохраняется отдельно в applyTargetEdits через openTextDocument
          return true;
        },
      },
    });

    if (!result || result.action === 'cancelled') return;

    // Сохраняем target документ (source уже сохранён через saveDocument)
    // targetDoc сохраняется через openTextDocument автоматически при закрытии,
    // но для надёжности сохраним явно
    const targetDoc = result.targetDoc;
    if (targetDoc && targetDoc.isDirty) {
      await targetDoc.save();
    }

    const parts = ['Фрагмент перенесён.'];
    if (result.adaptedCount) parts.push(`Ссылок в тексте: ${result.adaptedCount}.`);
    if (result.movedAssets) parts.push(`Файлов изображений: ${result.movedAssets}.`);
    if (result.updatedRefFiles) parts.push(`Обновлено документов со ссылками: ${result.updatedRefFiles}.`);
    vscode.window.showInformationMessage(parts.join(' '));

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Ошибка переноса: ${msg}`);
  }
}

module.exports = { ux_content_move };