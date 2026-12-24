// src/plugins/utils/md-inline/md.analyze-format.ts

import { Html_Find_TagPairs } from '../html/Html_Find_TagPairs.ts';
import { Html_Tokenize_Inline } from '../html/Html_Tokenize_Inline.ts';
import { Yaml_Detect_Format } from '../yaml-inline/format-detect.ts';
import type { FormatKey } from '../yaml-inline/format-detect.types.ts';
import type { FormatAnalysisMap } from './format-span.types.ts';
import {
  FormatSyntaxStyle,
  SelectionWrapRelation,
  type FormatSelectionAnalysis,
  type FormatWrapperSpan,
} from './format-span.types.ts';

const MD_SEARCH_MARKERS: Readonly<Record<FormatKey, ReadonlyArray<string>>> = {
  bold: ['**', '__'],
  italic: ['_', '*'],
  mono: ['`'],
};

export class Md_Analyze_Format {
  /**
   * Полный анализ выделения для конкретного типа форматирования (bold / italic / mono).
   */
  static analyze(
    text: string,
    selStart: number,
    selEnd: number,
    key: FormatKey,
  ): FormatSelectionAnalysis {
    const effectiveStyle = Md_Analyze_Format.detectSyntaxStyle(text, selStart, selEnd);

    // Собираем все обёртки данного key (и Tag, и Markdown, если мы в MD-режиме)
    const spans =
      effectiveStyle === FormatSyntaxStyle.Tag
        ? Md_Analyze_Format._findTagSpans(text, key)
        : [
          ...Md_Analyze_Format._findMarkdownSpans(text, key),
          ...Md_Analyze_Format._findTagSpans(text, key),
        ];

    return Md_Analyze_Format._classify(spans, selStart, selEnd, key, effectiveStyle);
  }

  /**
     * Возвращает состояние (active / relation / effectiveStyle) сразу для всех форматов.
     * Используется UI-слоем для отрисовки триггеров в меню.
     */
  static detectAll(
    text: string,
    selStart: number,
    selEnd: number,
  ): FormatAnalysisMap {
    return {
      bold: Md_Analyze_Format.analyze(text, selStart, selEnd, 'bold'),
      italic: Md_Analyze_Format.analyze(text, selStart, selEnd, 'italic'),
      mono: Md_Analyze_Format.analyze(text, selStart, selEnd, 'mono'),
    };
  }

  /**
   * Определяет, какой стиль уместен в точке выделения:
   * Tag — если выделение находится внутри любого HTML-тега (например <div>, <note>, <td>, <b>).
   * Markdown — во всех остальных случаях.
   */
  static detectSyntaxStyle(
    text: string,
    selStart: number,
    selEnd: number,
  ): FormatSyntaxStyle {
    const tokens = Html_Tokenize_Inline.tokenize(text);
    const tagNames = new Set<string>();
    for (const t of tokens) {
      if (t.type === 'open' && t.name) tagNames.add(t.name.toLowerCase());
    }

    for (const { open, close } of Html_Find_TagPairs.pairs(tokens, tagNames)) {
      if (selStart >= open.end && selEnd <= close.start) {
        return FormatSyntaxStyle.Tag;
      }
      if (selStart <= open.start && selEnd >= close.end) {
        return FormatSyntaxStyle.Tag;
      }
    }

    return FormatSyntaxStyle.Markdown;
  }

  private static _classify(
    spans: ReadonlyArray<FormatWrapperSpan>,
    selStart: number,
    selEnd: number,
    key: FormatKey,
    effectiveStyle: FormatSyntaxStyle,
  ): FormatSelectionAnalysis {
    // 1. Кейс 1 (Inside) и Кейс 2 (Exact) — ищем самую внутреннюю обёртку, покрывающую selection
    for (const span of spans) {
      if (selStart === span.openStart && selEnd === span.closeEnd) {
        return {
          key,
          effectiveStyle,
          relation: SelectionWrapRelation.Exact,
          isFormatted: true,
          span,
        };
      }
      if (selStart >= span.openEnd && selEnd <= span.closeStart) {
        return {
          key,
          effectiveStyle,
          relation: SelectionWrapRelation.Inside,
          isFormatted: true,
          span,
        };
      }
    }

    // 2. Кейс 3 (Contains) — обёртка целиком внутри selection
    for (const span of spans) {
      if (selStart <= span.openStart && selEnd >= span.closeEnd) {
        return {
          key,
          effectiveStyle,
          relation: SelectionWrapRelation.Contains,
          isFormatted: true,
          span,
        };
      }
    }

    // 3. Кейс 4 (Partial) — selection пересекает границу open или close, но не охватывает пару целиком
    for (const span of spans) {
      const touchesOpen = selStart < span.openEnd && selEnd > span.openStart;
      const touchesClose = selStart < span.closeEnd && selEnd > span.closeStart;
      if (touchesOpen || touchesClose) {
        return {
          key,
          effectiveStyle,
          relation: SelectionWrapRelation.Partial,
          isFormatted: false,
          span,
        };
      }
    }

    // 4. Чистый текст без обёрток данного формата
    return {
      key,
      effectiveStyle,
      relation: SelectionWrapRelation.None,
      isFormatted: false,
      span: null,
    };
  }

  private static _findTagSpans(text: string, key: FormatKey): FormatWrapperSpan[] {
    const tokens = Html_Tokenize_Inline.tokenize(text);
    const aliases = Yaml_Detect_Format.aliases[key];
    const result: FormatWrapperSpan[] = [];

    for (const { open, close } of Html_Find_TagPairs.pairs(tokens, aliases)) {
      result.push({
        style: FormatSyntaxStyle.Tag,
        key,
        openStart: open.start,
        openEnd: open.end,
        closeStart: close.start,
        closeEnd: close.end,
      });
    }
    return result;
  }

  /**
   * Поиск парных MD-маркеров в тексте.
   * Возвращает spans от самых внутренних к внешним (аналогично Html_Find_TagPairs).
   */
  private static _findMarkdownSpans(text: string, key: FormatKey): FormatWrapperSpan[] {
    const markers = MD_SEARCH_MARKERS[key];
    const result: FormatWrapperSpan[] = [];
    const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch);
    const isSpace = (ch: string | undefined) => !ch || /\s/.test(ch);

    for (const marker of markers) {
      const mLen = marker.length;
      let openStart: number | null = null;
      let i = 0;

      while (i < text.length) {
        // Не переносим незакрытую обёртку на следующую строку.
        if (text[i] === '\n' || text[i] === '\r') {
          openStart = null;
          i++;
          continue;
        }

        if (text[i] === '\\') {
          i += 2;
          continue;
        }

        if (!text.startsWith(marker, i)) {
          i++;
          continue;
        }

        const before = text[i - 1];
        const after = text[i + mLen];

        // Не принимаем часть ** или __ за одиночный маркер.
        if (mLen === 1 && (before === marker || after === marker)) {
          i++;
          continue;
        }

        // Подчёркивание внутри слова — не маркер курсива.
        if (marker[0] === '_' && isWord(before) && isWord(after)) {
          i += mLen;
          continue;
        }

        const canOpen = !isSpace(after);
        const canClose = !isSpace(before);

        if (openStart !== null && canClose) {
          result.push({
            style: FormatSyntaxStyle.Markdown,
            key,
            openStart,
            openEnd: openStart + mLen,
            closeStart: i,
            closeEnd: i + mLen,
          });
          openStart = null;
        } else if (openStart === null && canOpen) {
          openStart = i;
        }

        i += mLen;
      }
    }

    return result.sort((a, b) => (a.closeEnd - a.openStart) - (b.closeEnd - b.openStart));
  }
}