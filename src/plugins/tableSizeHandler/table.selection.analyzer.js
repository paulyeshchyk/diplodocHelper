// src/plugins/tableSizeHandler/table.selection.analyzer.js

class TableSelectionAnalyzer {
  /**
   * Парсит строку таблицы на ячейки с точными индексами колонок
   * @param {string} lineText
   */
  static parseRowCells(lineText) {
    const cells = [];
    let inBackticks = false;
    let backtickCount = 0;
    let cellStart = -1;
    let colIndex = 0;

    for (let i = 0; i < lineText.length; i++) {
      const ch = lineText[i];

      if (ch === '\\' && !inBackticks) {
        i++;
        continue;
      }

      if (ch === '`') {
        let count = 1;
        while (lineText[i + count] === '`') count++;
        if (!inBackticks) {
          inBackticks = true;
          backtickCount = count;
        } else if (count === backtickCount) {
          inBackticks = false;
        }
        i += count - 1;
        continue;
      }

      if (ch === '|' && !inBackticks) {
        if (cellStart !== -1) {
          cells.push({
            colIndex: colIndex++,
            startCol: cellStart,
            endCol: i,
            text: lineText.slice(cellStart, i),
          });
        }
        cellStart = i + 1;
      }
    }

    return cells;
  }

  /**
   * Проверяет, является ли строка строкой таблицы
   * @param {string} lineText
   */
  static isTableLine(lineText) {
    const trimmed = lineText.trim();
    return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 1;
  }

  /**
   * Проверяет, является ли строка разделителем заголовка (| --- |)
   * @param {string} lineText
   */
  static isSeparatorLine(lineText) {
    return /^\|[\s\-:|]+\|$/.test(lineText.trim());
  }

  /**
   * Находит первую и последнюю строку таблицы, содержащей lineNum
   * @param {import("vscode").TextDocument} document
   * @param {number} lineNum
   */
  static findTableBounds(document, lineNum) {
    let startLine = lineNum;
    let endLine = lineNum;

    while (startLine > 0 && this.isTableLine(document.lineAt(startLine - 1).text)) {
      startLine--;
    }
    while (
      endLine < document.lineCount - 1 &&
      this.isTableLine(document.lineAt(endLine + 1).text)
    ) {
      endLine++;
    }

    return { startLine, endLine };
  }

  /**
   * Анализирует выделение в редакторе
   * @param {import('vscode').TextEditor} editor
   * @returns {{
   *   inTable: boolean,
   *   rows: number,
   *   cols: number,
   *   selectedRowLines: number[],
   *   selectedColIndices: number[],
   *   anchorLine: number,
   *   anchorColIndex: number
   * }}
   */
  static analyze(editor) {
    const document = editor.document;
    const selections = editor.selections;

    // Собираем карту: номер строки -> массив отрезков [startChar, endChar]
    /** @type {Map<number, Array<[number, number]>>} */
    const lineSpans = new Map();

    for (const sel of selections) {
      if (sel.isEmpty) {
        // Одиночный курсор без выделения
        const line = sel.active.line;
        if (!lineSpans.has(line)) lineSpans.set(line, []);
        lineSpans.get(line)?.push([sel.active.character, sel.active.character]);
        continue;
      }

      for (let line = sel.start.line; line <= sel.end.line; line++) {
        const lineObj = document.lineAt(line);
        const startChar = line === sel.start.line ? sel.start.character : 0;
        const endChar = line === sel.end.line ? sel.end.character : lineObj.text.length;

        // Игнорируем нулевой хвост на последней строке при выделении до начала следующей строки
        if (line === sel.end.line && sel.start.line !== sel.end.line && endChar === 0) {
          continue;
        }

        if (!lineSpans.has(line)) lineSpans.set(line, []);
        lineSpans.get(line)?.push([startChar, endChar]);
      }
    }

    const selectedRowLines = [];
    const selectedColSet = new Set();
    let anchorLine = selections[0].active.line;
    let anchorColIndex = 0;

    for (const [lineNum, spans] of lineSpans.entries()) {
      const lineText = document.lineAt(lineNum).text;
      if (!this.isTableLine(lineText)) continue;

      const isSep = this.isSeparatorLine(lineText);
      const cells = this.parseRowCells(lineText);

      // Если выделена только строка-разделитель, не считаем её за строку данных,
      // но если она часть большого блочного выделения — учитываем её колонки
      if (!isSep || lineSpans.size === 1) {
        selectedRowLines.push(lineNum);
      }

      for (const [sStart, sEnd] of spans) {
        for (const cell of cells) {
          // Точечный курсор внутри ячейки
          if (sStart === sEnd) {
            if (sStart >= cell.startCol && sStart <= cell.endCol) {
              selectedColSet.add(cell.colIndex);
              anchorColIndex = cell.colIndex;
            }
          } else {
            // Отрезок выделения пересекается с содержимым ячейки
            // (не считаем касание самого символа '|' на границе)
            const overlapStart = Math.max(sStart, cell.startCol);
            const overlapEnd = Math.min(sEnd, cell.endCol);
            if (overlapStart < overlapEnd) {
              selectedColSet.add(cell.colIndex);
              anchorColIndex = cell.colIndex;
            }
          }
        }
      }
    }

    if (selectedRowLines.length === 0) {
      return {
        inTable: false,
        rows: 2, // дефолт для вставки новой таблицы
        cols: 2,
        selectedRowLines: [],
        selectedColIndices: [],
        anchorLine,
        anchorColIndex: 0,
      };
    }

    const sortedCols = Array.from(selectedColSet).sort((a, b) => a - b);

    return {
      inTable: true,
      rows: selectedRowLines.length,
      cols: Math.max(1, sortedCols.length),
      selectedRowLines: selectedRowLines.sort((a, b) => a - b),
      selectedColIndices: sortedCols,
      anchorLine: Math.max(...selectedRowLines),
      anchorColIndex: sortedCols[sortedCols.length - 1] ?? 0,
    };
  }
}

module.exports = { TableSelectionAnalyzer };