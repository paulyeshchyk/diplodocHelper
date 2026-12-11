// src/commands/table.size.handler.js
const vscode = require('vscode');
const { TableSelectionAnalyzer } = require('./table.selection.analyzer.js');
const { TableMutationFactory } = require('./BaseTableMutationStrategy.js');
const { TableStrategyResolver } = require('./TableStrategyResolver.js');

class TableSizeHandler {
  /**
   * Вставляет новую Markdown-таблицу заданного размера (!info.inTable).
   * В первом столбце каждой строки данных проставляет её порядковый номер.
   *
   * @param {vscode.TextEditor} editor
   * @param {number} rawRows
   * @param {number} rawCols
   */
  static async insertNewTable(editor, rawRows, rawCols) {
    const targetRows = Math.max(1, rawRows);
    const targetCols = Math.max(1, rawCols);

    const header =
      '| ' +
      Array.from({ length: targetCols }, (_, colIdx) => `Колонка ${colIdx + 1}`).join(' | ') +
      ' |';
    const separator =
      '| ' + Array.from({ length: targetCols }, () => '---').join(' | ') + ' |';

    const bodyRows = Array.from({ length: targetRows }, (_, rowIdx) => {
      const cells = Array.from({ length: targetCols }, (_, colIdx) =>
        colIdx === 0 ? `${rowIdx + 1}` : '   '
      );
      return '| ' + cells.join(' | ') + ' |';
    });

    const tableText = [header, separator, ...bodyRows].join('\n');

    await editor.edit((editBuilder) => {
      editBuilder.insert(editor.selection.active, `\n${tableText}\n`);
    });
  }

  /**
   * Изменяет структуру существующей таблицы через фабрику стратегий (info.inTable).
   *
   * @param {vscode.TextEditor} editor
   * @param {ReturnType<typeof TableSelectionAnalyzer.analyze>} info
   * @param {number} targetRows
   * @param {number} targetCols
   */
  static async modifyExistingTable(editor, info, targetRows, targetCols) {
    const strategyKey = await TableStrategyResolver.resolve({
      detectedRows: info.rows,
      detectedCols: info.cols,
      targetRows,
      targetCols,
    });

    if (!strategyKey) return;

    const bounds = TableSelectionAnalyzer.findTableBounds(editor.document, info.anchorLine);
    const tableRange = new vscode.Range(
      bounds.startLine,
      0,
      bounds.endLine,
      editor.document.lineAt(bounds.endLine).text.length
    );

    const tableLines = [];
    for (let i = bounds.startLine; i <= bounds.endLine; i++) {
      tableLines.push(editor.document.lineAt(i).text);
    }

    const strategy = TableMutationFactory.create(strategyKey);
    const { lines: updatedLines, cursorOffset } = strategy.apply(tableLines, {
      anchorLineOffset: info.anchorLine - bounds.startLine,
      anchorColIndex: info.anchorColIndex,
      targetRows,
      targetCols,
    });

    await editor.edit((editBuilder) => {
      editBuilder.replace(tableRange, updatedLines.join('\n'));
    });

    const newCursorPos = new vscode.Position(
      bounds.startLine + cursorOffset.line,
      cursorOffset.col
    );
    editor.selection = new vscode.Selection(newCursorPos, newCursorPos);
  }

  /**
   * Точка входа команды редактирования/вставки таблицы
   */
  static async handle() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const info = TableSelectionAnalyzer.analyze(editor);
    const defaultVal = `${info.rows}x${info.cols}`;

    const input = await vscode.window.showInputBox({
      title: info.inTable
        ? `Выделено в таблице: ${info.rows} стр. × ${info.cols} стлб.`
        : 'Вставка новой Markdown-таблицы',
      prompt: info.inTable
        ? 'Укажите СТРОКИxСТОЛБЦЫ (можно 0, например: 3x0 — только строки, 0x2 — только столбцы)'
        : 'Укажите размер новой таблицы: СТРОКИxСТОЛБЦЫ',
      value: defaultVal,
      valueSelection: [0, defaultVal.length],
      validateInput: (val) => {
        if (!/^\s*\d+\s*[xх×*,\s]\s*\d+\s*$/i.test(val)) {
          return 'Введите два числа через x (например, 3x2, 3x0 или 0x2)';
        }
        const [r, c] = val.trim().split(/\s*[xх×*,\s]\s*/i).map(Number);
        if (info.inTable) {
          if (r === 0 && c === 0) return 'Хотя бы одно значение должно быть больше 0';
        } else if (r === 0 || c === 0) {
          return 'Для новой таблицы оба значения должны быть больше 0';
        }
        return null;
      },
    });

    if (!input) return;

    const [targetRows, targetCols] = input
      .trim()
      .split(/\s*[xх×*,\s]\s*/i)
      .map((n) => parseInt(n, 10));

    if (!info.inTable) {
      await TableSizeHandler.insertNewTable(editor, targetRows, targetCols);
    } else {
      await TableSizeHandler.modifyExistingTable(editor, info, targetRows, targetCols);
    }
  }
}

module.exports = {
  TableSizeHandler,
  handleTableEditCommand: TableSizeHandler.handle,
};