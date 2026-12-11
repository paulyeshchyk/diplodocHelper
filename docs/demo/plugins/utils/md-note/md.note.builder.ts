// src/plugins/utils/md-note/md.note.builder.ts

import type { ToggleEdit } from '../yaml-inline/toggle-format.types.ts';
import { Md_Note_Guard } from './md.note.guard.ts';
import {
  DiplodocNoteType,
  type BuildNoteInput,
  type BuildNoteResult,
} from './md.note.types.ts';

const NOTE_TITLES_BY_TYPE: Readonly<Record<DiplodocNoteType, string>> = {
  [DiplodocNoteType.Info]: 'Справка',
  [DiplodocNoteType.Alert]: 'Внимание',
  [DiplodocNoteType.Tip]: 'Замечание',
};

const VALID_TYPES = new Set<string>(Object.values(DiplodocNoteType));

function resolveNoteTitle(noteType: DiplodocNoteType, title?: string): string {
  const custom = typeof title === 'string' ? title.trim() : '';
  const rawTitle = custom.length > 0 ? custom : NOTE_TITLES_BY_TYPE[noteType];
  return rawTitle.replace(/"/g, '\\"');
}

export class Md_Note_Builder {

  static build(input: BuildNoteInput): BuildNoteResult {
    const { text, startOffset, endOffset, noteType, content, title } = input;

    if (!VALID_TYPES.has(noteType)) {
      throw new Error(`md.note: неподдерживаемый тип заметки "${String(noteType)}"`);
    }

    const start = Math.min(startOffset, endOffset);
    const end = Math.max(startOffset, endOffset);

    const guard = Md_Note_Guard.guard(text, start, end);
    if (!guard.ok) {
      throw new Error(`md.note: ${guard.reason}`);
    }

    const safeTitle = resolveNoteTitle(noteType, title);
    const openLine = `{% note ${noteType} "${safeTitle}" %}`;
    const closeLine = `{% endnote %}`;
    const hasSelection = end > start;

    const bodyText = content !== undefined ? String(content) : text.slice(start, end);
    const italicContent = `<i>${bodyText}</i>`;

    const prefix = `${openLine}\n\n`;
    const inserted = `${prefix}${italicContent}\n\n${closeLine}`;

    const selOffsetInInsertedStart = prefix.length + '<i>'.length;
    const selOffsetInInsertedEnd = selOffsetInInsertedStart + bodyText.length;

    const newText = text.slice(0, start) + inserted + text.slice(end);
    const edits: ToggleEdit[] = [
      {
        offset: start,
        length: end - start,
        replacement: inserted,
      },
    ];

    return {
      text: newText,
      edits,
      newStartOffset: start + selOffsetInInsertedStart,
      newEndOffset: start + selOffsetInInsertedEnd,
      hasSelection,
    };
  }
}