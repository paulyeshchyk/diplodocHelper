// src/plugins/utils/md-inline/format-span.types.ts

import type { FormatKey } from '../yaml-inline/format-detect.types.ts';

export type FormatAnalysisMap = Readonly<Record<FormatKey, FormatSelectionAnalysis>>;

/** Синтаксический режим, применимый в текущей точке документа */
export const FormatSyntaxStyle = {
  Tag: 'tag',
  Markdown: 'markdown',
} as const;
export type FormatSyntaxStyle = (typeof FormatSyntaxStyle)[keyof typeof FormatSyntaxStyle];

/** Отношение выделения [selStart, selEnd) к существующей обёртке (тегу или маркеру) */
export const SelectionWrapRelation = {
  /** Кейз 1: выделение строго внутри контента обёртки (`**... [вать зак] ...**`) */
  Inside: 'inside',
  /** Кейз 2: выделение точно совпадает с границами обёртки (`[**Редактировать заказ**]`) */
  Exact: 'exact',
  /** Кейз 3: обёртка целиком находится внутри выделения (`["**Редактировать заказ**"]`) */
  Contains: 'contains',
  /** Кейз 4: выделение пересекает только один маркер/тег (`["**Редактировать зак]`) */
  Partial: 'partial',
  /** Обёртка данного формата не найдена ни вокруг, ни внутри */
  None: 'none',
} as const;
export type SelectionWrapRelation = (typeof SelectionWrapRelation)[keyof typeof SelectionWrapRelation];

/** Дескриптор найденной пары маркеров или тегов в координатах исходного текста */
export interface FormatWrapperSpan {
  readonly style: FormatSyntaxStyle;
  readonly key: FormatKey;
  /** Начало открывающего тега/маркера (например, `<b>` или `**`) */
  readonly openStart: number;
  /** Конец открывающего тега/маркера (начало контента) */
  readonly openEnd: number;
  /** Начало закрывающего тега/маркера (конец контента) */
  readonly closeStart: number;
  /** Конец закрывающего тега/маркера */
  readonly closeEnd: number;
}

export interface FormatSelectionAnalysis {
  readonly key: FormatKey;
  /** Какой стиль применять в данном месте (Tag если внутри любого HTML-тега, иначе Markdown) */
  readonly effectiveStyle: FormatSyntaxStyle;
  /** Отношение выделения к обёртке данного формата */
  readonly relation: SelectionWrapRelation;
  /** Считается ли выделенный фрагмент уже отформатированным (true для Inside, Exact, Contains) */
  readonly isFormatted: boolean;
  /** Найденная пара границ (есть для Inside, Exact, Contains, Partial; null для None) */
  readonly span: FormatWrapperSpan | null;
}