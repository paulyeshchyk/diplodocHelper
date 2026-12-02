// src/plugins/utils/md-note/md.note.guard.ts

import { Html_Find_TagPairs } from '../html/Html_Find_TagPairs.ts';
import { Html_Tokenize_Inline } from '../html/Html_Tokenize_Inline.ts';
import { Yaml_Guard_TagBalance } from '../yaml-inline/tag-guard.ts';
import type { NoteGuardResult } from './md.note.types.ts';

export class Md_Note_Guard {
  static guard(text: string, startOffset: number, endOffset: number): NoteGuardResult {
    const start = Math.min(startOffset, endOffset);
    const end = Math.max(startOffset, endOffset);
    const fragment = text.slice(start, end);

    // 1. Базовая проверка границ тегов и баланса тегов внутри выделения
    const tagBalance = Yaml_Guard_TagBalance.guard(text, fragment, start, end);
    if (!tagBalance.ok) {
      return tagBalance;
    }

    // 2. Запрет вставки внутрь парных HTML-тегов (например, <div>...</div>)
    if (Md_Note_Guard.isInsideAnyHtmlTagPair(text, start, end)) {
      return {
        ok: false,
        reasonCode: 'inside_html_tag',
        reason: 'Вставка note-блока внутри HTML-тега запрещена',
      };
    }

    return { ok: true };
  }

  static isInsideAnyHtmlTagPair(text: string, start: number, end: number): boolean {
    const tokens = Html_Tokenize_Inline.tokenize(text);
    const tagNames = new Set<string>();
    for (const t of tokens) {
      if (t.type === 'open' && t.name) {
        tagNames.add(t.name.toLowerCase());
      }
    }
    if (tagNames.size === 0) return false;

    for (const { open, close } of Html_Find_TagPairs.pairs(tokens, tagNames)) {
      // Курсор или выделение полностью внутри контента тега [open.end, close.start]
      if (start >= open.end && end <= close.start) {
        return true;
      }
      // Частичное пересечение выделения с открывающим или закрывающим тегом
      const crossesOpen = start < open.end && end > open.start && !(start <= open.start && end >= close.end);
      const crossesClose = start < close.end && end > close.start && !(start <= open.start && end >= close.end);
      if (crossesOpen || crossesClose) {
        return true;
      }
    }

    return false;
  }
}