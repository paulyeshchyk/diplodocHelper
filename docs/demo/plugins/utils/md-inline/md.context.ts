// src/plugins/utils/md-inline/md.context.ts
import { Html_Find_TagPairs } from '../html/Html_Find_TagPairs.ts';
import { Html_Tokenize_Inline } from '../html/Html_Tokenize_Inline.ts';
import { Yaml_Guard_TagBalance } from '../yaml-inline/tag-guard.ts';
import type { AnalysisFail } from '../yaml-inline/yaml-inline.types.ts';

export type FormatSyntaxMode = 'html' | 'markdown';

export type MdContextResult =
  | { readonly ok: true; readonly mode: FormatSyntaxMode }
  | AnalysisFail;

export class Md_Analyze_Context {
  /**
   * Проверяет:
   * 1. Не попадает ли граница выделения внутрь `<tag ...>` и сбалансированы ли теги внутри выделения.
   * 2. Находится ли выделение внутри любой пары HTML-тегов (например, <div>...</div>, <td>...</td>, <b>...</b>).
   */
  static analyze(text: string, startOffset: number, endOffset: number): MdContextResult {
    const fragment = text.slice(startOffset, endOffset);

    // 1. Базовая защита от разрыва HTML-тегов (переиспользуем из yaml-inline)
    const guard = Yaml_Guard_TagBalance.guard(text, fragment, startOffset, endOffset);
    if (!guard.ok) return guard;

    // 2. Проверяем, обёрнуто ли выделение в любые HTML-теги
    const isInsideHtml = Md_Analyze_Context.isInsideAnyHtmlTag(text, startOffset, endOffset);

    return {
      ok: true,
      mode: isInsideHtml ? 'html' : 'markdown',
    };
  }

  static isInsideAnyHtmlTag(text: string, start: number, end: number): boolean {
    const tokens = Html_Tokenize_Inline.tokenize(text);
    // Передаём undefined вместо фильтра алиасов (или проверяем по всем токенам),
    // если Html_Find_TagPairs.pairs требует Set — можно собрать имена всех открывающих тегов:
    const allTagNames = new Set<string>();
    for (const t of tokens) {
      if (t.type === 'open' && t.name) {
        allTagNames.add(t.name.toLowerCase());
      }
    }

    if (allTagNames.size === 0) return false;

    for (const { open, close } of Html_Find_TagPairs.pairs(tokens, allTagNames)) {
      // Выделение строго внутри контента тега или захватывает сам тег целиком
      if (start >= open.end && end <= close.start) return true;
      if (start <= open.start && end >= close.end) return true;
    }

    return false;
  }
}