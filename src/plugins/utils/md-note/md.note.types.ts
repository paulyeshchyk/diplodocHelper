// src/plugins/utils/md-note/md.note.types.ts

import type { ToggleEdit } from '../yaml-inline/toggle-format.types.ts';
import type { AnalysisFail } from '../yaml-inline/yaml-inline.types.ts';

export const DiplodocNoteType = {
  Alert: 'alert',
  Info: 'info',
  Tip: 'tip',
} as const;

export type DiplodocNoteType = (typeof DiplodocNoteType)[keyof typeof DiplodocNoteType];

export type NoteFailCode =
  | AnalysisFail['reasonCode']
  | 'inside_html_tag'
  | 'invalid_note_type';

export type NoteGuardResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reasonCode: NoteFailCode; readonly reason: string };

export interface BuildNoteInput {
  readonly text: string;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly noteType: DiplodocNoteType;
  /** Текст тела заметки (отредактированный пользователем в InputBox или введённый с нуля) */
  readonly content?: string;
  /** Опциональный кастомный заголовок; если не задан — берётся стандартный для noteType */
  readonly title?: string;
}

export interface BuildNoteResult {
  readonly text: string;
  readonly edits: ReadonlyArray<ToggleEdit>;
  readonly newStartOffset: number;
  readonly newEndOffset: number;
  readonly hasSelection: boolean;
}