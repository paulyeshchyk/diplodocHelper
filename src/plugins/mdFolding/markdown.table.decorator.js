// @ts-nocheck
// src/providers/markdown.table.decorator.js
const vscode = require('vscode');
const {
  collectExcludedCodeSpans,
  isInsideCode,
  getCellVisualWidth,
} = require('../utils/visual.width');

class MarkdownTableDecorator {
  constructor() {

    /** @type {Set<number>} хранит номера начальных строк таблиц, где уже стоит курсор */
    this.activeTableStartLines = new Set();

    this.tableDecorationType = vscode.window.createTextEditorDecorationType({
      backgroundColor: new vscode.ThemeColor('editor.inactiveSelectionBackground'),
      borderRadius: '3px',
    });

    // Декорация для схлопывания лишних пробелов от форматтера (если ячейка уже растянута)
    this.collapseSpacesDecorationType = vscode.window.createTextEditorDecorationType({
      textDecoration: 'none; display: none;',
      letterSpacing: '-1000em',
      opacity: '0',
    });

    /** @type {Map<number, vscode.TextEditorDecorationType>} */
    this.paddingDecorationTypes = new Map();
    /** @type {Map<number, vscode.TextEditorDecorationType>} */
    this.dashDecorationTypes = new Map();
  }

  /**
   * Возвращает декорацию для добавления N неразрывных пробелов
   * @param {number} count
   */
  getPaddingDecoration(count) {
    if (!this.paddingDecorationTypes.has(count)) {
      this.paddingDecorationTypes.set(
        count,
        vscode.window.createTextEditorDecorationType({
          after: {
            contentText: '\u00A0'.repeat(count),
          },
        })
      );
    }
    return this.paddingDecorationTypes.get(count);
  }

  /**
   * Возвращает декорацию для добавления N дефисов в разделительную строку
   * @param {number} count
   */
  getDashDecoration(count) {
    if (!this.dashDecorationTypes.has(count)) {
      this.dashDecorationTypes.set(
        count,
        vscode.window.createTextEditorDecorationType({
          after: {
            contentText: '-'.repeat(count),
          },
        })
      );
    }
    return this.dashDecorationTypes.get(count);
  }

  clearDecorations(editor) {
    if (!editor) return;
    editor.setDecorations(this.tableDecorationType, []);
    editor.setDecorations(this.collapseSpacesDecorationType, []);
    for (const dec of this.paddingDecorationTypes.values()) {
      editor.setDecorations(dec, []);
    }
    for (const dec of this.dashDecorationTypes.values()) {
      editor.setDecorations(dec, []);
    }
  }

  isCursorInside(range, selections) {
    return selections.some((sel) => range.intersection(sel) !== undefined);
  }

  /**
   * Разбивает строку таблицы на ячейки с учетом экранирования \| и инлайн-кода `...`
   * @param {string} lineText
   * @returns {Array<{ raw: string, startCol: number, endCol: number }>}
   */
  parseTableRow(lineText) {
    const cells = [];
    let inBackticks = false;
    let backtickCount = 0;
    let cellStart = -1;

    for (let i = 0; i < lineText.length; i++) {
      const ch = lineText[i];

      if (ch === '\\' && !inBackticks) {
        i++; // пропускаем экранированный символ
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
            raw: lineText.slice(cellStart, i),
            startCol: cellStart,
            endCol: i,
          });
        }
        cellStart = i + 1;
      }
    }

    return cells;
  }

  /**
   * Находит все таблицы построчно
   * @param {vscode.TextDocument} document
   * @param {Array<[number, number]>} excludedSpans
   */
  findTables(document, excludedSpans) {
    const tables = [];
    let currentLines = [];

    for (let i = 0; i < document.lineCount; i++) {
      const line = document.lineAt(i);
      const trimmed = line.text.trim();
      const isTableLine = trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 1;

      if (isTableLine) {
        currentLines.push(line);
      } else if (currentLines.length > 0) {
        this.pushIfValidTable(document, currentLines, excludedSpans, tables);
        currentLines = [];
      }
    }

    if (currentLines.length > 0) {
      this.pushIfValidTable(document, currentLines, excludedSpans, tables);
    }

    return tables;
  }

  pushIfValidTable(document, lines, excludedSpans, tables) {
    if (lines.length < 2) return;
    const startOffset = document.offsetAt(lines[0].range.start);
    const endOffset = document.offsetAt(lines[lines.length - 1].range.end);
    if (!isInsideCode(startOffset, endOffset, excludedSpans)) {
      tables.push({
        lines,
        range: new vscode.Range(lines[0].range.start, lines[lines.length - 1].range.end),
      });
    }
  }

  /**
   * Собирает текущее состояние всех декораторов из конфигурации
   */
  getActiveDecoratorsState() {
    const config = vscode.workspace.getConfiguration('diplodoc-helper');
    return {
      collapseLinkUrls: config.get('collapseLinkUrls', true),
      collapseFigcaptionAttrs: config.get('collapseFigcaptionAttrs', true),
      collapseLinkMinLength: config.get('collapseLinkMinLength', 8),
      enableFormatDecoration: config.get('enableFormatDecoration', true),
    };
  }

  updateDecorations(editor) {
    if (!editor || editor.document.languageId !== 'markdown') {
      return;
    }

    const config = vscode.workspace.getConfiguration('diplodoc-helper');
    if (!config.get('enableTableDecoration', true)) {
      this.clearDecorations(editor);
      return;
    }

    const document = editor.document;
    const text = document.getText();
    const selections = editor.selections;
    const excludedSpans = collectExcludedCodeSpans(text);
    const activeDecorators = this.getActiveDecoratorsState();

    const tables = this.findTables(document, excludedSpans);

    /** @type {vscode.Range[]} */
    const tableBgRanges = [];
    /** @type {vscode.Range[]} */
    const collapseSpaceRanges = [];
    /** @type {Map<number, vscode.Range[]>} */
    const paddingMap = new Map();
    /** @type {Map<number, vscode.Range[]>} */
    const dashMap = new Map();

    for (const table of tables) {
      const tableKey = table.lines[0].lineNumber;
      const cursorInside = this.isCursorInside(table.range, selections);

      if (cursorInside) {
        if (!this.activeTableStartLines.has(tableKey)) {
          this.activeTableStartLines.add(tableKey);

          const primary = editor.selection;

          // Даём редактору один тик на снятие декораций, потом «пинаем» selection
          setTimeout(() => {
            if (vscode.window.activeTextEditor !== editor) return;

            // Принудительно переустанавливаем selection — это часто возвращает видимый курсор
            editor.selections = [
              new vscode.Selection(primary.active, primary.active)
            ];

            editor.revealRange(
              new vscode.Range(primary.active, primary.active),
              vscode.TextEditorRevealType.InCenterIfOutsideViewport
            );
          }, 0);
        }
        continue; // декорации этой таблицы не ставим
      } else {
        this.activeTableStartLines.delete(tableKey);
      }


      // 1. Парсим все строки таблицы и считаем визуальную ширину каждой ячейки
      const parsedRows = table.lines.map((line) => {
        const isSeparator = /^\|[\s\-:|]+\|$/.test(line.text.trim());
        const cells = this.parseTableRow(line.text).map((cell) => ({
          ...cell,
          visualWidth: isSeparator
            ? 0
            : getCellVisualWidth(cell.raw, activeDecorators),
        }));
        return { line, isSeparator, cells };
      });

      for (const row of parsedRows) {
        if (!row.isSeparator) {
          tableBgRanges.push(row.line.range);
        }
      }


      // 2. Вычисляем максимальную визуальную ширину для каждой колонки
      const colCount = Math.max(...parsedRows.map((r) => r.cells.length));
      const maxColWidths = new Array(colCount).fill(3); // минимум 3 символа (например, ---)

      for (const row of parsedRows) {
        if (row.isSeparator) continue;
        row.cells.forEach((cell, idx) => {
          if (cell.visualWidth > maxColWidths[idx]) {
            maxColWidths[idx] = cell.visualWidth;
          }
        });
      }

      // 3. Формируем декорации выравнивания для каждой ячейки
      for (const row of parsedRows) {
        const lineNum = row.line.lineNumber;

        row.cells.forEach((cell, idx) => {
          const targetWidth = maxColWidths[idx];

          if (row.isSeparator) {
            // Схлопываем лишние дефисы/пробелы, если разделитель был раздут форматтером
            const trimmedSep = cell.raw.trim();
            const currentVisualSepWidth = trimmedSep.length + 2; // " --- "
            if (cell.raw.length > currentVisualSepWidth) {
              // Скрываем лишние символы в конце разделителя перед пробелом
              const excess = cell.raw.length - currentVisualSepWidth;
              collapseSpaceRanges.push(
                new vscode.Range(lineNum, cell.endCol - excess, lineNum, cell.endCol)
              );
            }
            const pad = targetWidth - currentVisualSepWidth;
            if (pad > 0) {
              // Вставляем дефисы перед закрывающим пробелом (или в конец ячейки)
              const insertCol = cell.raw.endsWith(' ') ? cell.endCol - 1 : cell.endCol;
              if (!dashMap.has(pad)) dashMap.set(pad, []);
              dashMap.get(pad).push(new vscode.Range(lineNum, insertCol, lineNum, insertCol));
            }
            return;
          }

          const isEmptyCell = cell.raw.trim().length === 0;

          if (isEmptyCell) {
            // Скрываем ВСЕ обычные пробелы внутри пустой ячейки, чтобы Chromium их не схлопывал
            if (cell.raw.length > 0) {
              collapseSpaceRanges.push(
                new vscode.Range(lineNum, cell.startCol, lineNum, cell.endCol)
              );
            }
            // Всю ширину колонки заполняем неразрывными пробелами \u00A0
            const pad = targetWidth;
            if (pad > 0) {
              if (!paddingMap.has(pad)) paddingMap.set(pad, []);
              paddingMap.get(pad).push(new vscode.Range(lineNum, cell.endCol, lineNum, cell.endCol));
            }
            return;
          }

          // Для непустой ячейки: оставляем по 1 пробелу слева и справа от текста
          const trailingSpacesMatch = cell.raw.match(/\s+$/);
          const trailingSpaces = trailingSpacesMatch ? trailingSpacesMatch[0].length : 0;
          if (trailingSpaces > 1) {
            collapseSpaceRanges.push(
              new vscode.Range(
                lineNum,
                cell.endCol - (trailingSpaces - 1),
                lineNum,
                cell.endCol
              )
            );
          }

          const leadingSpacesMatch = cell.raw.match(/^\s+/);
          const leadingSpaces = leadingSpacesMatch ? leadingSpacesMatch[0].length : 0;
          if (leadingSpaces > 1) {
            collapseSpaceRanges.push(
              new vscode.Range(
                lineNum,
                cell.startCol,
                lineNum,
                cell.startCol + (leadingSpaces - 1)
              )
            );
          }

          // Добавляем недостающие пробелы перед закрывающим |
          const pad = targetWidth - cell.visualWidth;
          if (pad > 0) {
            if (!paddingMap.has(pad)) paddingMap.set(pad, []);
            paddingMap.get(pad).push(new vscode.Range(lineNum, cell.endCol, lineNum, cell.endCol));
          }
        });
      }
    }

    // Применяем все декорации
    editor.setDecorations(this.tableDecorationType, tableBgRanges);
    editor.setDecorations(this.collapseSpacesDecorationType, collapseSpaceRanges);

    for (const [count, dec] of this.paddingDecorationTypes.entries()) {
      editor.setDecorations(dec, paddingMap.get(count) || []);
    }
    for (const [count, ranges] of paddingMap.entries()) {
      if (!this.paddingDecorationTypes.has(count)) {
        editor.setDecorations(this.getPaddingDecoration(count), ranges);
      }
    }

    for (const [count, dec] of this.dashDecorationTypes.entries()) {
      editor.setDecorations(dec, dashMap.get(count) || []);
    }
    for (const [count, ranges] of dashMap.entries()) {
      if (!this.dashDecorationTypes.has(count)) {
        editor.setDecorations(this.getDashDecoration(count), ranges);
      }
    }
  }

  dispose() {
    this.tableDecorationType.dispose();
    this.collapseSpacesDecorationType.dispose();
    for (const dec of this.paddingDecorationTypes.values()) {
      dec.dispose();
    }
    for (const dec of this.dashDecorationTypes.values()) {
      dec.dispose();
    }
    this.paddingDecorationTypes.clear();
    this.dashDecorationTypes.clear();
  }
}

module.exports = { MarkdownTableDecorator };