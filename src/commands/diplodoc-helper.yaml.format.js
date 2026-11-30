// @ts-nocheck
// src/commands/diplodoc-helper.yaml.format.js

'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { yamlFormatModule } = require('../plugins/yaml/yaml.format.module.ts');

const FORMAT_KEYS = [
  { key: 'bold', icon: '$(bold)', label: translate('plugin.yaml.format.bold') || 'Жирный' },
  { key: 'italic', icon: '$(italic)', label: translate('plugin.yaml.format.italic') || 'Курсив' },
  { key: 'mono', icon: '$(code)', label: translate('plugin.yaml.format.mono') || 'Моноширинный' },
];

async function ux_yaml_format_selection() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage(translate(nls_ts.plugin.yaml.format.error.noEditor));
    return;
  }
  if (editor.document.languageId !== 'yaml') {
    vscode.window.showWarningMessage(translate(nls_ts.plugin.yaml.format.error.notYaml));
    return;
  }
  if (editor.selection.isEmpty) {
    vscode.window.showWarningMessage(translate(nls_ts.plugin.yaml.format.error.noSelection));
    return;
  }

  const doc = editor.document;
  const selection = editor.selection;
  const text = doc.getText();
  const startOffset = doc.offsetAt(selection.start);
  const endOffset = doc.offsetAt(selection.end);

  // Выбор формата через QuickPick
  const picked = await vscode.window.showQuickPick(FORMAT_KEYS, {
    placeHolder: translate(nls_ts.plugin.yaml.format.placeholder) || 'Выберите формат',
  });

  if (!picked) return;

  try {
    const impl = await yamlFormatModule.load();
    const result = await impl.run({
      text,
      startOffset,
      endOffset,
      formatKey: picked.key,
      uiMode: 'vscode',
    });

    if (result.action === 'noop') {
      vscode.window.showInformationMessage('Формат не изменён');
      return;
    }

    // Применение правок
    const applied = await editor.edit(editBuilder => {
      // Сортируем правки в обратном порядке, чтобы смещения не съехали
      const sortedEdits = [...result.edits].sort((a, b) => b.offset - a.offset);
      for (const e of sortedEdits) {
        const from = doc.positionAt(e.offset);
        const to = doc.positionAt(e.offset + e.length);
        editBuilder.replace(new vscode.Range(from, to), e.replacement);
      }
    });

    if (!applied) {
      vscode.window.showErrorMessage(translate(nls_ts.plugin.yaml.format.error.editFailed));
      return;
    }

    // Обновление выделения
    editor.selection = new vscode.Selection(
      doc.positionAt(result.newStartOffset),
      doc.positionAt(result.newEndOffset)
    );

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(msg);
  }
}

module.exports = { ux_yaml_format_selection };