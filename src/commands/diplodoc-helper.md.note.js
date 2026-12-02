// src/commands/diplodoc-helper.md.note.js
// @ts-nocheck
'use strict';

const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { mdNoteModule } = require('../plugins/md/md.note.module.ts');
const { Md_Note_Guard } = require('../plugins/utils/md-note/md.note.guard.ts');
const { DiplodocNoteType } = require('../plugins/utils/md-note/md.note.types.ts');

const VALID_TYPES = new Set(Object.values(DiplodocNoteType));

const NOTE_TYPE_ITEMS = [
  {
    label: '$(warning) Внимание!',
    description: 'alert',
    noteType: DiplodocNoteType.Alert,
  },
  {
    label: '$(info) Справка',
    description: 'info',
    noteType: DiplodocNoteType.Info,
  },
  {
    label: '$(lightbulb) Замечание',
    description: 'tip',
    noteType: DiplodocNoteType.Tip,
  },
];

function isValidNoteType(candidate) {
  return typeof candidate === 'string' && VALID_TYPES.has(candidate);
}

async function ux_md_note_add(maybeNoteType) {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    vscode.window.showErrorMessage(translate(nls_ts.plugin.yaml.format.error.noEditor));
    return;
  }
  if (editor.document.languageId !== 'markdown') {
    vscode.window.showWarningMessage('Команда доступна только для Markdown-файлов');
    return;
  }

  const doc = editor.document;
  const selection = editor.selection;
  const text = doc.getText();
  const startOffset = doc.offsetAt(selection.start);
  const endOffset = doc.offsetAt(selection.end);

  const guardResult = Md_Note_Guard.guard(text, startOffset, endOffset);
  if (!guardResult.ok) {
    vscode.window.showWarningMessage(guardResult.reason);
    return;
  }

  let resolvedType = isValidNoteType(maybeNoteType) ? maybeNoteType : undefined;

  if (!resolvedType) {
    const picked = await vscode.window.showQuickPick(NOTE_TYPE_ITEMS, {
      placeHolder: 'Выберите тип заметки Diplodoc',
    });
    if (!picked) return;
    resolvedType = picked.noteType;
  }

  const hasSelection = !selection.isEmpty;
  const selectedText = hasSelection ? doc.getText(selection) : undefined;

  const content = await vscode.window.showInputBox({
    prompt: 'Введите текст заметки',
    placeHolder: 'Например: Важная дополнительная информация по излагаемой теме.',
    value: selectedText,
    valueSelection: selectedText ? [0, selectedText.length] : undefined,
  });
  if (content === undefined) return; // Отмена по Esc

  try {
    const impl = await mdNoteModule.load();
    const result = await impl.run({
      text,
      startOffset,
      endOffset,
      noteType: resolvedType,
      content,
    });

    const applied = await editor.edit((editBuilder) => {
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

    editor.selection = new vscode.Selection(
      doc.positionAt(result.newStartOffset),
      doc.positionAt(result.newEndOffset),
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(msg);
  }
}

module.exports = { ux_md_note_add };