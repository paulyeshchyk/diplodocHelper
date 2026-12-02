// src/plugins/utils/md-inline/md.toggle-format.ts

import type { FormatKey } from '../yaml-inline/format-detect.types.ts';
import { Yaml_Guard_TagBalance } from '../yaml-inline/tag-guard.ts';
import type { ToggleEdit, ToggleResult } from '../yaml-inline/toggle-format.types.ts';
import {
  FormatSyntaxStyle,
  SelectionWrapRelation,
  type FormatWrapperSpan,
} from './format-span.types.ts';
import { Md_Analyze_Format } from './md.analyze-format.ts';

const TAG_CANONICAL: Readonly<Record<FormatKey, string>> = {
  bold: 'b',
  italic: 'i',
  mono: 'kbd',
};

const MD_CANONICAL: Readonly<Record<FormatKey, string>> = {
  bold: '**',
  italic: '_',
  mono: '`',
};

export class Md_Toggle_Format {
  static toggle(
    text: string,
    selStart: number,
    selEnd: number,
    key: FormatKey,
  ): ToggleResult {
    // Базовая защита от разрыва HTML-тегов (как в yaml-inline)
    const fragment = text.slice(selStart, selEnd);
    const guard = Yaml_Guard_TagBalance.guard(text, fragment, selStart, selEnd);
    if (!guard.ok) {
      throw new Error(`md.format: ${guard.reason}`);
    }

    const analysis = Md_Analyze_Format.analyze(text, selStart, selEnd, key);

    switch (analysis.relation) {
      case SelectionWrapRelation.Partial:
        throw new Error('md.format: Выделение частично пересекает маркер форматирования');

      case SelectionWrapRelation.Inside:
      case SelectionWrapRelation.Exact:
      case SelectionWrapRelation.Contains:
        return Md_Toggle_Format._unwrap(text, selStart, selEnd, analysis.span!, analysis.relation);

      case SelectionWrapRelation.None:
        if (selStart === selEnd) {
          return { text, newStart: selStart, newEnd: selEnd, action: 'noop', edits: [] };
        }
        return Md_Toggle_Format._wrap(text, selStart, selEnd, key, analysis.effectiveStyle);
    }
  }

  private static _wrap(
    text: string,
    selStart: number,
    selEnd: number,
    key: FormatKey,
    style: FormatSyntaxStyle,
  ): ToggleResult {
    const open =
      style === FormatSyntaxStyle.Tag ? `<${TAG_CANONICAL[key]}>` : MD_CANONICAL[key];
    const close =
      style === FormatSyntaxStyle.Tag ? `</${TAG_CANONICAL[key]}>` : MD_CANONICAL[key];

    const newText =
      text.slice(0, selStart) + open + text.slice(selStart, selEnd) + close + text.slice(selEnd);

    const edits: ToggleEdit[] = [
      { offset: selEnd, length: 0, replacement: close },
      { offset: selStart, length: 0, replacement: open },
    ];

    return {
      text: newText,
      newStart: selStart + open.length,
      newEnd: selEnd + open.length,
      action: 'wrapped',
      edits,
    };
  }

  private static _unwrap(
    text: string,
    selStart: number,
    selEnd: number,
    span: FormatWrapperSpan,
    relation: SelectionWrapRelation,
  ): ToggleResult {
    const openLen = span.openEnd - span.openStart;
    const closeLen = span.closeEnd - span.closeStart;

    const newText =
      text.slice(0, span.openStart) +
      text.slice(span.openEnd, span.closeStart) +
      text.slice(span.closeEnd);

    let newStart: number;
    let newEnd: number;

    if (relation === SelectionWrapRelation.Inside) {
      // Кейс 1: выделение было внутри контента -> сдвигаем влево на длину открывающего маркера/тега
      newStart = selStart - openLen;
      newEnd = selEnd - openLen;
    } else if (relation === SelectionWrapRelation.Exact) {
      // Кейс 2: было выделено ровно `**текст**` -> выделяем чистый `текст`
      newStart = span.openStart;
      newEnd = span.closeStart - openLen;
    } else {
      // Кейс 3 (Contains): было выделено `"**текст**"` -> выделяем `"текст"` (внешние символы остаются выделенными)
      newStart = selStart;
      newEnd = selEnd - openLen - closeLen;
    }

    const edits: ToggleEdit[] = [
      { offset: span.closeStart, length: closeLen, replacement: '' },
      { offset: span.openStart, length: openLen, replacement: '' },
    ];

    return {
      text: newText,
      newStart,
      newEnd,
      action: 'unwrapped',
      edits,
    };
  }
}