// src/utils/visual.width.js

/**
 * Собирает интервалы смещений для fenced code blocks и инлайн-кода
 * @param {string} text
 * @returns {Array<[number, number]>}
 */
function collectExcludedCodeSpans(text) {
  const spans = [];
  const codeRe =
    /(^|\r?\n)[ \t]*(`{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?\r?\n[ \t]*\2[ \t]*(?=\r?\n|$)|(`+)([^`\r\n]+?)\3/g;
  let m;
  while ((m = codeRe.exec(text)) !== null) {
    spans.push([m.index, m.index + m[0].length]);
  }
  // @ts-ignore
  return spans;
}

/**
 * Проверяет, попадает ли диапазон [start, end] внутрь исключённых зон кода
 * @param {number} start
 * @param {number} end
 * @param {Array<[number, number]>} excludedSpans
 * @returns {boolean}
 */
function isInsideCode(start, end, excludedSpans) {
  return excludedSpans.some(([codeStart, codeEnd]) => start >= codeStart && end <= codeEnd);
}

/**
 * Вычисляет визуальную ширину текста ячейки с учетом активных декораторов
 * @param {string} cellText - текст ячейки (без крайних |)
 * @param {{
 *   collapseLinkUrls: boolean,
 *   collapseFigcaptionAttrs: boolean,
 *   collapseLinkMinLength: number,
 *   enableFormatDecoration: boolean
 * }} activeDecorators
 * @returns {number}
 */
function getCellVisualWidth(cellText, activeDecorators) {
  const trimmed = cellText.trim();
  if (!trimmed) return 2; // пустая ячейка занимает 2 пробела: "|  |"

  const codeSpans = collectExcludedCodeSpans(trimmed);
  let hiddenCharsCount = 0;

  // Вспомогательная функция для учета скрываемых интервалов без двойного подсчета
  /** @type {Array<[number, number]>} */
  const hiddenIntervals = [];

  const addHiddenInterval = (/** @type {number} */ start, /** @type {number} */ end) => {
    if (start >= end) return;
    if (isInsideCode(start, end, codeSpans)) return;
    // Проверяем, не перекрывается ли уже учтенным интервалом (защита от **_ vs **)
    const overlaps = hiddenIntervals.some(
      ([s, e]) => Math.max(s, start) < Math.min(e, end)
    );
    if (!overlaps) {
      hiddenIntervals.push([start, end]);
    }
  };

  // 1. Учет LinkCollapseDecorator (URL заменяется на "..." длиной 3 символа)
  if (activeDecorators.collapseLinkUrls) {
    const linkRe = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<a\b[^>]*?\bhref=(["'])([^"']+)\2[^>]*>/gi;
    let m;
    while ((m = linkRe.exec(trimmed)) !== null) {
      const isMarkdown = m[1] !== undefined;
      const url = isMarkdown ? m[1] : m[3];
      if (!url || url.length <= activeDecorators.collapseLinkMinLength || url.startsWith('#')) {
        continue;
      }

      let startOffset;
      if (isMarkdown) {
        startOffset = m.index + 2;
      } else {
        const quote = m[2];
        const hrefPrefix = `href=${quote}`;
        startOffset = m.index + m[0].toLowerCase().indexOf(hrefPrefix) + hrefPrefix.length;
      }
      // Скрывается url.length символов, но добавляется "..." (3 символа)
      // Учитываем это через корректировку после сбора интервалов
      if (!isInsideCode(startOffset, startOffset + url.length, codeSpans)) {
        addHiddenInterval(startOffset, startOffset + url.length);
        hiddenCharsCount -= 3; // компенсируем 3 символа плейсхолдера "..."
      }
    }
  }

  // 2. Учет LinkCollapseDecorator (<figcaption attrs>)
  if (activeDecorators.collapseFigcaptionAttrs) {
    const figRe = /(<figcaption\s+)([^>]+)>/gi;
    let m;
    while ((m = figRe.exec(trimmed)) !== null) {
      const attrs = m[2];
      if (!attrs.trim()) continue;
      const startOffset = m.index + m[1].length;
      if (!isInsideCode(startOffset, startOffset + attrs.length, codeSpans)) {
        addHiddenInterval(startOffset, startOffset + attrs.length);
        hiddenCharsCount -= 3; // компенсируем "..."
      }
    }
  }

  // 3. Учет MarkdownFormatDecorator (маркеры форматирования скрываются полностью)
  if (activeDecorators.enableFormatDecoration) {
    let m;

    // **_text_** (сначала 3-символьные маркеры, чтобы ** не перехватил их)
    const boldItalicRe = /\*\*_(.*?)_\*\*/g;
    while ((m = boldItalicRe.exec(trimmed)) !== null) {
      addHiddenInterval(m.index, m.index + 3);
      addHiddenInterval(m.index + m[0].length - 3, m.index + m[0].length);
    }

    // **text**
    const boldRe = /\*\*(.*?)\*\*/g;
    while ((m = boldRe.exec(trimmed)) !== null) {
      addHiddenInterval(m.index, m.index + 2);
      addHiddenInterval(m.index + m[0].length - 2, m.index + m[0].length);
    }

    // _text_
    const italicRe = /_(.*?)_/g;
    while ((m = italicRe.exec(trimmed)) !== null) {
      addHiddenInterval(m.index, m.index + 1);
      addHiddenInterval(m.index + m[0].length - 1, m.index + m[0].length);
    }

    // <b>, <i>, <kbd>
    const htmlRe = /<(b|i|kbd)>([\s\S]*?)<\/\1>/gi;
    while ((m = htmlRe.exec(trimmed)) !== null) {
      const tag = m[1].toLowerCase();
      const openLen = m[0].indexOf('>') + 1;
      const closeLen = tag.length + 3; // </tag>
      addHiddenInterval(m.index, m.index + openLen);
      addHiddenInterval(m.index + m[0].length - closeLen, m.index + m[0].length);
    }
  }

  for (const [start, end] of hiddenIntervals) {
    hiddenCharsCount += end - start;
  }

  // Возвращаем визуальную ширину контента + 2 пробела (по 1 пробелу вокруг содержимого ячейки)
  return Math.max(0, trimmed.length - hiddenCharsCount) + 2;
}

module.exports = {
  collectExcludedCodeSpans,
  isInsideCode,
  getCellVisualWidth,
};