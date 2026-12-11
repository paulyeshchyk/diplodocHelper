'use strict';
const { findAbbrAroundOffset } = require('./abbrs.textRange.js');
const { extractDataAbbr } = require('./abbrs.extractor.js');

const ABBR_WORD_RE = /[A-Za-zА-Яа-яЁё0-9_.]+/;

/**
 * @param {string} s
 */
function escapeHtmlText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * @param {string} s
 */
function escapeHtmlAttr(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Собирает разметку <abbr>. Чистая функция.
 * @param {string} visibleText
 * @param {string} [lookupAbbr]
 * @returns {string}
 */
function buildAbbrMarkup(visibleText, lookupAbbr) {
    const visible = String(visibleText || '').trim();
    if (!visible) return '';
    const lookup = String(lookupAbbr || '').trim();
    const attrs = lookup && lookup !== visible ? ` data-abbr="${escapeHtmlAttr(lookup)}"` : '';
    return `<abbr${attrs}>${escapeHtmlText(visible)}</abbr>`;
}

/**
 * Снимает разметку <abbr>. Возвращает inner-текст или null.
 * @param {string} text
 * @returns {string | null}
 */
function unwrapAbbrMarkup(text) {
    const m = String(text).match(/^<abbr\b[^>]*>([\s\S]*?)<\/abbr>$/i);
    return m ? m[1] : null;
}

/**
 * Определяет цель для обёртывания. Не знает про vscode — только offsets.
 *
 * @param {object} input
 * @param {string} input.text
 * @param {number} input.cursorOffset
 * @param {number} [input.selectionStart]
 * @param {number} [input.selectionEnd]
 * @param {number} [input.wordStart]
 * @param {number} [input.wordEnd]
 * @returns {{startOffset:number,endOffset:number,visibleText:string,lookup:string,alreadyWrapped:boolean}|null}
 */
function resolveAbbrTarget(input) {
    const text = String(input.text || '');
    const cursorOffset = Number(input.cursorOffset || 0);

    const ctx = findAbbrAroundOffset(text, cursorOffset);
    if (ctx) {
        return {
            startOffset: ctx.startOffset,
            endOffset: ctx.endOffset,
            visibleText: ctx.visibleText,
            lookup: ctx.abbr,
            alreadyWrapped: true,
        };
    }

    const selStart = input.selectionStart;
    const selEnd = input.selectionEnd;
    if (typeof selStart === 'number' && typeof selEnd === 'number' && selEnd > selStart) {
        const raw = text.slice(selStart, selEnd).trim();
        const m = raw.match(/^<abbr\b([^>]*)>([\s\S]*?)<\/abbr>$/i);
        if (m) {
            const dataAbbr = extractDataAbbr(m[1]);
            const visible = m[2].trim();
            return {
                startOffset: selStart,
                endOffset: selEnd,
                visibleText: visible,
                lookup: dataAbbr || visible,
                alreadyWrapped: true,
            };
        }
        return {
            startOffset: selStart,
            endOffset: selEnd,
            visibleText: raw,
            lookup: raw,
            alreadyWrapped: false,
        };
    }

    if (typeof input.wordStart === 'number' && typeof input.wordEnd === 'number') {
        const visible = text.slice(input.wordStart, input.wordEnd).trim();
        if (!visible) return null;
        return {
            startOffset: input.wordStart,
            endOffset: input.wordEnd,
            visibleText: visible,
            lookup: visible,
            alreadyWrapped: false,
        };
    }

    return null;
}

/**
 * Выделяет слово вокруг курсора в plain-тексте (аналог document.getWordRangeAtPosition).
 * @param {string} text
 * @param {number} offset
 * @returns {{start:number,end:number}|null}
 */
function wordRangeAt(text, offset) {
    const s = String(text || '');
    if (offset < 0 || offset > s.length) return null;
    let start = offset;
    let end = offset;
    while (start > 0 && ABBR_WORD_RE.test(s[start - 1])) start--;
    while (end < s.length && ABBR_WORD_RE.test(s[end])) end++;
    if (start === end) return null;
    return { start, end };
}

module.exports = {
    ABBR_WORD_RE,
    buildAbbrMarkup,
    unwrapAbbrMarkup,
    resolveAbbrTarget,
    wordRangeAt,
    escapeHtmlText,
    escapeHtmlAttr,
};