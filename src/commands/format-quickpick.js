// src/commands/format-quickpick.js
// @ts-nocheck
'use strict';

const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');

const FORMAT_DEFS = [
  { key: 'bold', icon: '$(bold)', title: translate('plugin.yaml.format.bold') || 'Жирный' },
  { key: 'italic', icon: '$(italic)', title: translate('plugin.yaml.format.italic') || 'Курсив' },
  { key: 'mono', icon: '$(code)', title: translate('plugin.yaml.format.mono') || 'Моноширинный' },
];

async function runPersistentFormatQuickPick(strategy) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage(translate(nls_ts.plugin.yaml.format.error.noEditor));
    return;
  }
  if (editor.document.languageId !== strategy.requiredLanguageId) {
    vscode.window.showWarningMessage(strategy.wrongLanguageMessage);
    return;
  }
  if (editor.selection.isEmpty) {
    vscode.window.showWarningMessage(translate(nls_ts.plugin.yaml.format.error.noSelection));
    return;
  }

  const qp = vscode.window.createQuickPick();
  qp.placeholder =
    strategy.placeholder ||
    translate(nls_ts.plugin.yaml.format.placeholder) ||
    'Выберите формат (Esc или клик в редактор закрывает меню)';
  qp.ignoreFocusOut = true;

  const buildItems = () => {
    const states = strategy.getStates(editor.document, editor.selection);
    return FORMAT_DEFS.map((def) => {
      const state = states[def.key] || { active: false };
      const triggerIcon = state.active ? '$(check)' : '$(blank)';
      const description = state.description ?? (state.active ? 'активно' : '');

      return {
        key: def.key,
        label: `${triggerIcon} ${def.icon} ${def.title}`,
        description,
        alwaysShow: true,
      };
    });
  };

  const refreshItems = () => {
    const prevActiveKey = qp.activeItems[0]?.key;
    const nextItems = buildItems();
    qp.items = nextItems;

    if (prevActiveKey) {
      const target = nextItems.find((item) => item.key === prevActiveKey);
      if (target) {
        qp.activeItems = [target];
      }
    }
  };

  try {
    refreshItems();
  } catch (err) {
    qp.dispose();
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(msg);
    return;
  }

  let isBusy = false;
  let dismissRequestedByUser = false;
  let expectedSelection = editor.selection;

  const closeMenu = () => {
    dismissRequestedByUser = true;
    qp.hide();
  };

  qp.onDidAccept(async () => {
    if (isBusy) return;
    const picked = qp.selectedItems[0] || qp.activeItems[0];
    if (!picked) return;

    isBusy = true;
    try {
      const doc = editor.document;
      const selection = editor.selection;
      const text = doc.getText();
      const startOffset = doc.offsetAt(selection.start);
      const endOffset = doc.offsetAt(selection.end);

      const result = await strategy.runToggle({
        text,
        startOffset,
        endOffset,
        formatKey: picked.key,
      });

      if (result.action === 'noop') {
        return;
      }

      const applied = await editor.edit(
        (editBuilder) => {
          const sortedEdits = [...result.edits].sort((a, b) => b.offset - a.offset);
          for (const e of sortedEdits) {
            const from = doc.positionAt(e.offset);
            const to = doc.positionAt(e.offset + e.length);
            editBuilder.replace(new vscode.Range(from, to), e.replacement);
          }
        },
        { undoStopBefore: false, undoStopAfter: false },
      );

      if (!applied) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.yaml.format.error.editFailed));
        return;
      }

      const nextSel = new vscode.Selection(
        doc.positionAt(result.newStartOffset),
        doc.positionAt(result.newEndOffset),
      );
      expectedSelection = nextSel;
      editor.selection = nextSel;

      refreshItems();

      // Если пользователь явно не закрывал меню — удерживаем его на экране после wrap и unwrap
      if (!dismissRequestedByUser) {
        qp.show();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(msg);
    } finally {
      setTimeout(() => {
        isBusy = false;
      }, 20);
    }
  });

  const selectionSub = vscode.window.onDidChangeTextEditorSelection((e) => {
    if (isBusy || e.textEditor !== editor) return;
    const current = e.selections[0];
    if (current && expectedSelection && current.isEqual(expectedSelection)) {
      return;
    }
    closeMenu();
  });

  const editorSub = vscode.window.onDidChangeActiveTextEditor((active) => {
    if (active !== editor) {
      closeMenu();
    }
  });

  qp.onDidHide(() => {
    // Если скрытие произошло не по запросу пользователя (например, из-за потери фокуса при edit)
    // и мы не в процессе закрытия — возвращаем на экран
    if (!dismissRequestedByUser && !isBusy) {
      qp.show();
      return;
    }
    selectionSub.dispose();
    editorSub.dispose();
    qp.dispose();
  });

  qp.show();
}

module.exports = { runPersistentFormatQuickPick };