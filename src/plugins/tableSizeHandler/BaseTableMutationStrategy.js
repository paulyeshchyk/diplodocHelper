// @ts-nocheck
// src/utils/table.mutation.factory.js
const { TableSelectionAnalyzer } = require('./table.selection.analyzer');

/**
 * Базовый класс стратегии мутации таблицы
 */
class BaseTableMutationStrategy {
  /**
     * @param {string[]} tableLines
     * @param {{
     *   anchorLineOffset: number,
     *   anchorColIndex: number,
     *   targetRows: number,
     *   targetCols: number
     * }} ctx
     * @returns {{ lines: string[], cursorOffset: { line: number, col: number } }}
     */
  apply(tableLines, ctx) {
    throw new Error('Method apply() must be implemented');
  }

  getColumnCount(tableLines) {
    const firstCells = TableSelectionAnalyzer.parseRowCells(tableLines[0]);
    return firstCells.length;
  }

  /**
   * Генерирует строку таблицы на N колонок с порядковым номером в первом столбце
   * @param {number} colsCount
   * @param {number} rowNumber
   */
  buildNumberedRow(colsCount, rowNumber) {
    const cells = Array.from({ length: colsCount }, (_, colIdx) =>
      colIdx === 0 ? `${rowNumber}` : '   '
    );
    return '| ' + cells.join(' | ') + ' |';
  }
}

/**
 * Стратегия 1: Добавление только строк (ниже anchorLineOffset)
 */
class InsertRowsStrategy extends BaseTableMutationStrategy {
  apply(tableLines, ctx) {
    const colsCount = this.getColumnCount(tableLines);

    // Если курсор стоял на шапке (индекс 0), вставляем после разделителя (индекс 1)
    const insertAfterIdx = ctx.anchorLineOffset === 0 ? 1 : ctx.anchorLineOffset;

    const newRows = Array.from({ length: ctx.targetRows }, (_, i) => {
      const rowNumber = insertAfterIdx + i;
      return this.buildNumberedRow(colsCount, rowNumber);
    });

    const result = [
      ...tableLines.slice(0, insertAfterIdx + 1),
      ...newRows,
      ...tableLines.slice(insertAfterIdx + 1),
    ];

    // Ставим курсор сразу во 2-ю колонку (если она есть), так как 1-я уже заполнена номером
    const targetColOffset = colsCount > 1 ? `| ${insertAfterIdx} | `.length : 2;

    return {
      lines: result,
      cursorOffset: { line: insertAfterIdx + 1, col: targetColOffset },
    };
  }
}

/**
 * Стратегия 2: Добавление только колонок (правее anchorColIndex)
 */
class InsertColsStrategy extends BaseTableMutationStrategy {
  /**
   * @param {any[]} tableLines
   * @param {{ anchorColIndex: any; targetCols: any; anchorLineOffset: number; }} ctx
   */
  apply(tableLines, ctx) {
    const insertAfterCol = ctx.anchorColIndex;

    const result = tableLines.map((lineText, lineIdx) => {
      const isSep = TableSelectionAnalyzer.isSeparatorLine(lineText);
      const cells = TableSelectionAnalyzer.parseRowCells(lineText);

      const newCells = Array.from({ length: ctx.targetCols }, (_, i) => {
        if (isSep) return ' --- ';
        if (lineIdx === 0) return ` Колонка ${cells.length + i + 1} `;
        return '     ';
      });

      const rawParts = cells.map((c) => c.text);
      const mergedParts = [
        ...rawParts.slice(0, insertAfterCol + 1),
        ...newCells,
        ...rawParts.slice(insertAfterCol + 1),
      ];

      return '|' + mergedParts.join('|') + '|';
    });

    // Вычисляем смещение символа в первую добавленную ячейку
    const firstNewCellStart = result[0]
      .split('|')
      .slice(0, insertAfterCol + 2)
      .join('|').length + 2;

    return {
      lines: result,
      cursorOffset: {
        line: ctx.anchorLineOffset === 0 ? 0 : ctx.anchorLineOffset,
        col: firstNewCellStart,
      },
    };
  }
}

/**
 * Стратегия 3: Добавление и строк, и колонок (композиция двух стратегий)
 */
class InsertRowsAndColsStrategy extends BaseTableMutationStrategy {
  constructor() {
    super();
    this.colsStrategy = new InsertColsStrategy();
    this.rowsStrategy = new InsertRowsStrategy();
  }

  /**
   * @param {any[]} tableLines
   * @param {{ anchorColIndex: any; targetCols: any; anchorLineOffset: number; targetRows: any; }} ctx
   */
  apply(tableLines, ctx) {
    // Сначала расширяем таблицу по колонкам, затем добавляем строки нужной ширины
    const afterCols = this.colsStrategy.apply(tableLines, ctx);
    const afterRows = this.rowsStrategy.apply(afterCols.lines, ctx);

    return {
      lines: afterRows.lines,
      cursorOffset: {
        line: afterRows.cursorOffset.line,
        col: afterCols.cursorOffset.col,
      },
    };
  }
}

/**
 * Фабрика стратегий изменения таблицы
 */
class TableMutationFactory {
  /** @type {Map<string, BaseTableMutationStrategy>} */
  static strategies = new Map([
    ['insert-rows', new InsertRowsStrategy()],
    ['insert-cols', new InsertColsStrategy()],
    ['insert-rows-and-cols', new InsertRowsAndColsStrategy()],
  ]);

  /**
   * Регистрирует новую стратегию (для дальнейшего расширения, например удаление/дублирование)
   * @param {string} key
   * @param {BaseTableMutationStrategy} strategy
   */
  static register(key, strategy) {
    this.strategies.set(key, strategy);
  }

  /**
   * @param {'insert-rows' | 'insert-cols' | 'insert-rows-and-cols'} type
   * @returns {BaseTableMutationStrategy}
   */
  static create(type) {
    const strategy = this.strategies.get(type);
    if (!strategy) {
      throw new Error(`Unknown table mutation strategy: ${type}`);
    }
    return strategy;
  }
}

module.exports = {
  BaseTableMutationStrategy,
  InsertRowsStrategy,
  InsertColsStrategy,
  InsertRowsAndColsStrategy,
  TableMutationFactory,
};