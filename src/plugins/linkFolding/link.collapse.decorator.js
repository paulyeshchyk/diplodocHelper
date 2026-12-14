// src/providers/link.collapse.decorator.js
const vscode = require('vscode');

const decoratableLanguages = ['markdown', 'yaml'];

class LinkCollapseDecorator {
  constructor() {
    this.hideDecorationType = vscode.window.createTextEditorDecorationType({
      textDecoration: 'none; display: none;',
      letterSpacing: '-1000em',
      opacity: '0',
    });

    this.placeholderDecorationType = vscode.window.createTextEditorDecorationType({
      before: {
        contentText: '...',
        color: new vscode.ThemeColor('textLink.foreground'),
        textDecoration: 'none; border-bottom: 1px dotted currentColor; cursor: pointer;',
      },
    });
  }

  /**
   * Очищает все декорации в редакторе
   * @param {vscode.TextEditor} editor
   */
  clearDecorations(editor) {
    if (!editor) return;
    editor.setDecorations(this.hideDecorationType, []);
    editor.setDecorations(this.placeholderDecorationType, []);
  }

  /**
   * Проверяет, находится ли курсор или выделение внутри указанного диапазона
   * @param {vscode.Range} range
   * @param {readonly vscode.Selection[]} selections
   */
  isCursorInside(range, selections) {
    return selections.some((sel) => range.intersection(sel) !== undefined);
  }

  /**
   * Собирает интервалы смещений для fenced code blocks (``` / ~~~) и инлайн-кода (`...`)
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
   */
  isInsideCode(start, end, excludedSpans) {
    return excludedSpans.some(([codeStart, codeEnd]) => start >= codeStart && end <= codeEnd);
  }

  /**
   * Собирает диапазоны для сворачивания URL в Markdown и HTML-ссылках
   * @param {vscode.TextDocument} document
   * @param {string} text
   * @param {readonly vscode.Selection[]} selections
   * @param {Array<[number, number]>} excludedSpans
   * @param {number} minLength
   * @param {vscode.Range[]} hideRanges
   * @param {vscode.Range[]} placeholderRanges
   */
  collectLinkRanges(
    document,
    text,
    selections,
    excludedSpans,
    minLength,
    hideRanges,
    placeholderRanges
  ) {
    // Группа 1: URL из Markdown ](url)
    // Группа 3: URL из HTML <a href="url">
    const re = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<a\b[^>]*?\bhref=(["'])([^"']+)\2[^>]*>/gi;
    let m;

    while ((m = re.exec(text)) !== null) {
      const matchEnd = m.index + m[0].length;
      if (this.isInsideCode(m.index, matchEnd, excludedSpans)) continue;

      const isMarkdown = m[1] !== undefined;
      const url = isMarkdown ? m[1] : m[3];

      if (!url || url.length <= minLength) continue;
      if (url.startsWith('#')) continue;

      let startOffset;
      if (isMarkdown) {
        startOffset = m.index + 2; // сразу после "]("
      } else {
        const quote = m[2];
        const hrefPrefix = `href=${quote}`;
        const hrefPosInMatch = m[0].toLowerCase().indexOf(hrefPrefix);
        startOffset = m.index + hrefPosInMatch + hrefPrefix.length;
      }

      const endOffset = startOffset + url.length;
      const startPos = document.positionAt(startOffset);
      const endPos = document.positionAt(endOffset);

      if (startPos.line !== endPos.line) continue;

      const interactiveRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(matchEnd)
      );

      if (this.isCursorInside(interactiveRange, selections)) continue;

      hideRanges.push(new vscode.Range(startPos, endPos));
      placeholderRanges.push(new vscode.Range(startPos, startPos));
    }
  }

  /**
   * Собирает диапазоны для сворачивания атрибутов внутри <figcaption ...>
   * @param {vscode.TextDocument} document
   * @param {string} text
   * @param {readonly vscode.Selection[]} selections
   * @param {Array<[number, number]>} excludedSpans
   * @param {vscode.Range[]} hideRanges
   * @param {vscode.Range[]} placeholderRanges
   */
  collectFigcaptionRanges(
    document,
    text,
    selections,
    excludedSpans,
    hideRanges,
    placeholderRanges
  ) {
    // Группа 1: "<figcaption " (включая пробел после имени тега)
    // Группа 2: все атрибуты до ">"
    const re = /(<figcaption\s+)([^>]+)>/gi;
    let m;

    while ((m = re.exec(text)) !== null) {
      const matchEnd = m.index + m[0].length;
      if (this.isInsideCode(m.index, matchEnd, excludedSpans)) continue;

      const prefix = m[1];
      const attrs = m[2];

      if (!attrs.trim()) continue;

      const startOffset = m.index + prefix.length;
      const endOffset = startOffset + attrs.length;

      const startPos = document.positionAt(startOffset);
      const endPos = document.positionAt(endOffset);

      if (startPos.line !== endPos.line) continue;

      const interactiveRange = new vscode.Range(
        document.positionAt(m.index),
        document.positionAt(matchEnd)
      );

      if (this.isCursorInside(interactiveRange, selections)) continue;

      hideRanges.push(new vscode.Range(startPos, endPos));
      placeholderRanges.push(new vscode.Range(startPos, startPos));
    }
  }

  /**
   * Обновляет декорации для активного редактора
   * @param {vscode.TextEditor | undefined} editor
   */
  updateDecorations(editor) {
    if (!editor || !(decoratableLanguages.includes(editor.document.languageId))) {
      return;
    }

    const config = vscode.workspace.getConfiguration('diplodoc-helper');
    const isCollapseLinks = config.get('collapseLinkUrls', true);
    const isCollapseFigcaption = config.get('collapseFigcaptionAttrs', true);
    const minLength = config.get('collapseLinkMinLength', 8);

    if (!isCollapseLinks && !isCollapseFigcaption) {
      this.clearDecorations(editor);
      return;
    }

    const document = editor.document;
    const text = document.getText();
    const selections = editor.selections;

    const excludedSpans = this.collectExcludedCodeSpans(text);
    /**
     * @type {vscode.Range[]}
     */
    const hideRanges = [];
    /**
     * @type {vscode.Range[]}
     */
    const placeholderRanges = [];

    if (isCollapseLinks) {
      this.collectLinkRanges(
        document,
        text,
        selections,
        excludedSpans,
        minLength,
        hideRanges,
        placeholderRanges
      );
    }

    if (isCollapseFigcaption) {
      this.collectFigcaptionRanges(
        document,
        text,
        selections,
        excludedSpans,
        hideRanges,
        placeholderRanges
      );
    }

    editor.setDecorations(this.hideDecorationType, hideRanges);
    editor.setDecorations(this.placeholderDecorationType, placeholderRanges);
  }

  dispose() {
    this.hideDecorationType.dispose();
    this.placeholderDecorationType.dispose();
  }
}

module.exports = { LinkCollapseDecorator };