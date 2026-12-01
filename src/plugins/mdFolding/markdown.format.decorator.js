// src/providers/markdown.format.decorator.js
const vscode = require('vscode');

class MarkdownFormatDecorator {
  constructor() {
    /** @type {vscode.TextEditorDecorationType} */
    this.hideDecorationType = vscode.window.createTextEditorDecorationType({
      textDecoration: 'none; display: none;',
      letterSpacing: '-1000em',
      opacity: '0',
    });

    /** @type {vscode.TextEditorDecorationType} */
    this.boldDecorationType = vscode.window.createTextEditorDecorationType({
      fontWeight: 'bold',
    });

    /** @type {vscode.TextEditorDecorationType} */
    this.italicDecorationType = vscode.window.createTextEditorDecorationType({
      fontStyle: 'italic',
    });

    /** @type {vscode.TextEditorDecorationType} */
    this.boldItalicDecorationType = vscode.window.createTextEditorDecorationType({
      fontWeight: 'bold',
      fontStyle: 'italic',
    });

    /** @type {vscode.TextEditorDecorationType} */
    this.kbdDecorationType = vscode.window.createTextEditorDecorationType({
      textDecoration: 'none; font-family: var(--vscode-editor-font-family), monospace;',
      backgroundColor: new vscode.ThemeColor('textBlockQuote.background'),
      borderRadius: '3px'
    });
  }

  /**
   * Очищает все декорации в редакторе
   * @param {vscode.TextEditor | undefined} editor
   */
  clearDecorations(editor) {
    if (!editor) return;
    editor.setDecorations(this.hideDecorationType, []);
    editor.setDecorations(this.boldDecorationType, []);
    editor.setDecorations(this.italicDecorationType, []);
    editor.setDecorations(this.boldItalicDecorationType, []);
    editor.setDecorations(this.kbdDecorationType, []);
  }

  /**
   * Проверяет, находится ли курсор или выделение внутри указанного диапазона
   * @param {vscode.Range} range
   * @param {readonly vscode.Selection[]} selections
   * @returns {boolean}
   */
  isCursorInside(range, selections) {
    return selections.some((sel) => range.intersection(sel) !== undefined);
  }

  /**
   * Собирает интервалы смещений для fenced code blocks и инлайн-кода
   * @param {string} text
   * @returns {Array<[number, number]>}
   */
  collectExcludedCodeSpans(text) {
    /** @type {Array<[number, number]>} */
    const spans = [];
    const codeRe =
      /(^|\r?\n)[ \t]*(`{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?\r?\n[ \t]*\2[ \t]*(?=\r?\n|$)|(`+)([^`\r\n]+?)\3/g;
    let m;
    while ((m = codeRe.exec(text)) !== null) {
      spans.push([m.index, m.index + m[0].length]);
    }
    return spans;
  }

  /**
   * Проверяет, попадает ли диапазон [start, end] внутрь исключённых зон кода
   * @param {number} start
   * @param {number} end
   * @param {Array<[number, number]>} excludedSpans
   * @returns {boolean}
   */
  isInsideCode(start, end, excludedSpans) {
    return excludedSpans.some(([codeStart, codeEnd]) => start >= codeStart && end <= codeEnd);
  }

  /**
   * Собирает диапазоны для Markdown форматирования (**, _, **_)
   * @param {vscode.TextDocument} document
   * @param {string} text
   * @param {readonly vscode.Selection[]} selections
   * @param {Array<[number, number]>} excludedSpans
   * @param {vscode.Range[]} hideRanges
   * @param {vscode.Range[]} boldRanges
   * @param {vscode.Range[]} italicRanges
   * @param {vscode.Range[]} boldItalicRanges
   */
  collectMarkdownFormatRanges(
    document,
    text,
    selections,
    excludedSpans,
    hideRanges,
    boldRanges,
    italicRanges,
    boldItalicRanges
  ) {
    // Жирный курсив: **_text_**
    const boldItalicRe = /\*\*_(.*?)_\*\*/g;
    let m;
    while ((m = boldItalicRe.exec(text)) !== null) {
      const matchEnd = m.index + m[0].length;
      if (this.isInsideCode(m.index, matchEnd, excludedSpans)) continue;

      const fullRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(matchEnd)
      );

      if (this.isCursorInside(fullRange, selections)) continue;

      const openMarkerRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(m.index + 3)
      );
      const closeMarkerRange = new vscode.Range(
        document.positionAt(matchEnd - 3),
        document.positionAt(matchEnd)
      );

      hideRanges.push(openMarkerRange);
      hideRanges.push(closeMarkerRange);

      const contentStart = m.index + 3;
      const contentEnd = matchEnd - 3;
      const contentRange = new vscode.Range(
        document.positionAt(contentStart),
        document.positionAt(contentEnd)
      );
      boldItalicRanges.push(contentRange);
    }

    // Жирный: **text**
    const boldRe = /\*\*(.*?)\*\*/g;
    while ((m = boldRe.exec(text)) !== null) {
      const matchEnd = m.index + m[0].length;
      if (this.isInsideCode(m.index, matchEnd, excludedSpans)) continue;

      const fullRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(matchEnd)
      );

      if (this.isCursorInside(fullRange, selections)) continue;

      const openMarkerRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(m.index + 2)
      );
      const closeMarkerRange = new vscode.Range(
        document.positionAt(matchEnd - 2),
        document.positionAt(matchEnd)
      );

      hideRanges.push(openMarkerRange);
      hideRanges.push(closeMarkerRange);

      const contentStart = m.index + 2;
      const contentEnd = matchEnd - 2;
      const contentRange = new vscode.Range(
        document.positionAt(contentStart),
        document.positionAt(contentEnd)
      );
      boldRanges.push(contentRange);
    }

    // Курсив: _text_
    const italicRe = /_(.*?)_/g;
    while ((m = italicRe.exec(text)) !== null) {
      const matchEnd = m.index + m[0].length;
      if (this.isInsideCode(m.index, matchEnd, excludedSpans)) continue;

      const fullRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(matchEnd)
      );

      if (this.isCursorInside(fullRange, selections)) continue;

      const openMarkerRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(m.index + 1)
      );
      const closeMarkerRange = new vscode.Range(
        document.positionAt(matchEnd - 1),
        document.positionAt(matchEnd)
      );

      hideRanges.push(openMarkerRange);
      hideRanges.push(closeMarkerRange);

      const contentStart = m.index + 1;
      const contentEnd = matchEnd - 1;
      const contentRange = new vscode.Range(
        document.positionAt(contentStart),
        document.positionAt(contentEnd)
      );
      italicRanges.push(contentRange);
    }
  }

  /**
   * Собирает диапазоны для HTML форматирования (<b>, <i>, <kbd>)
   * @param {vscode.TextDocument} document
   * @param {string} text
   * @param {readonly vscode.Selection[]} selections
   * @param {Array<[number, number]>} excludedSpans
   * @param {vscode.Range[]} hideRanges
   * @param {vscode.Range[]} boldRanges
   * @param {vscode.Range[]} italicRanges
   * @param {vscode.Range[]} kbdRanges
   */
  collectHtmlFormatRanges(
    document,
    text,
    selections,
    excludedSpans,
    hideRanges,
    boldRanges,
    italicRanges,
    kbdRanges
  ) {
    const tagRe = /<\/?(b|i|kbd)>/gi;
    /** @type {Array<{ tag: string, openStart: number, openEnd: number }>} */
    const stack = [];
    let m;

    while ((m = tagRe.exec(text)) !== null) {
      const matchEnd = m.index + m[0].length;
      if (this.isInsideCode(m.index, matchEnd, excludedSpans)) continue;

      const isClosing = m[0].startsWith('</');
      const tag = m[1].toLowerCase();

      if (!isClosing) {
        stack.push({ tag, openStart: m.index, openEnd: matchEnd });
      } else {
        // Ищем ближайший открывающий тег того же типа в стеке
        let openIdx = -1;
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].tag === tag) {
            openIdx = i;
            break;
          }
        }
        if (openIdx === -1) continue;

        const openItem = stack[openIdx];
        stack.splice(openIdx, 1);

        const fullRange = new vscode.Range(
          document.positionAt(openItem.openStart),
          document.positionAt(matchEnd)
        );

        // Если курсор внутри блока — не скрываем теги и не применяем стили
        if (this.isCursorInside(fullRange, selections)) continue;

        hideRanges.push(
          new vscode.Range(
            document.positionAt(openItem.openStart),
            document.positionAt(openItem.openEnd)
          ),
          new vscode.Range(
            document.positionAt(m.index),
            document.positionAt(matchEnd)
          )
        );

        const contentRange = new vscode.Range(
          document.positionAt(openItem.openEnd),
          document.positionAt(m.index)
        );

        if (tag === 'b') {
          boldRanges.push(contentRange);
        } else if (tag === 'i') {
          italicRanges.push(contentRange);
        } else if (tag === 'kbd') {
          kbdRanges.push(contentRange);
        }
      }
    }
  }

  /**
   * Находит пересечения между boldRanges и italicRanges,
   * чтобы вложенные <i>...<b>...</b>...</i> и **..._..._...** становились boldItalic
   * @param {any} boldRanges
   * @param {any} italicRanges
   * @param {any[]} boldItalicRanges
   */
  mergeBoldAndItalic(boldRanges, italicRanges, boldItalicRanges) {
    for (const bRange of boldRanges) {
      for (const iRange of italicRanges) {
        const inter = bRange.intersection(iRange);
        if (inter && !inter.isEmpty) {
          boldItalicRanges.push(inter);
        }
      }
    }
  }

  /**
   * Обновляет декорации для активного редактора
   * @param {vscode.TextEditor | undefined} editor
   */
  updateDecorations(editor) {
    if (!editor || editor.document.languageId !== 'markdown') {
      return;
    }

    const config = vscode.workspace.getConfiguration('diplodoc-helper');
    const isFormatEnabled = config.get('enableFormatDecoration', true);

    if (!isFormatEnabled) {
      this.clearDecorations(editor);
      return;
    }

    const document = editor.document;
    const text = document.getText();
    const selections = editor.selections;
    const excludedSpans = this.collectExcludedCodeSpans(text);

    /** @type {vscode.Range[]} */
    const hideRanges = [];
    /** @type {vscode.Range[]} */
    const boldRanges = [];
    /** @type {vscode.Range[]} */
    const italicRanges = [];
    /** @type {vscode.Range[]} */
    const boldItalicRanges = [];
    /** @type {vscode.Range[]} */
    const kbdRanges = [];

    this.collectMarkdownFormatRanges(
      document,
      text,
      selections,
      excludedSpans,
      hideRanges,
      boldRanges,
      italicRanges,
      boldItalicRanges
    );

    this.collectHtmlFormatRanges(
      document,
      text,
      selections,
      excludedSpans,
      hideRanges,
      boldRanges,
      italicRanges,
      kbdRanges
    );

    editor.setDecorations(this.hideDecorationType, hideRanges);
    editor.setDecorations(this.boldDecorationType, boldRanges);
    editor.setDecorations(this.italicDecorationType, italicRanges);
    editor.setDecorations(this.boldItalicDecorationType, boldItalicRanges);
    editor.setDecorations(this.kbdDecorationType, kbdRanges);
  }

  /**
   * Освобождает ресурсы
   */
  dispose() {
    this.hideDecorationType.dispose();
    this.boldDecorationType.dispose();
    this.italicDecorationType.dispose();
    this.boldItalicDecorationType.dispose();
    this.kbdDecorationType.dispose();
  }
}

module.exports = { MarkdownFormatDecorator };