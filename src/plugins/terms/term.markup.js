'use strict';
const path = require('path');
const { findTermAroundOffset } = require('./terms.textRange.js');
const { extractDataTerm } = require('./terms.extractor.js');
const { slugify_latin_alphanumeric } = require('../utils/encoding.slugify.js');
const { getTermOutputDir } = require('./terms.paths.js');

const TERM_WORD_RE = /[A-Za-zА-Яа-яЁё0-9_.]+/;




/**
 * @typedef {Object} TermMarkupOptions
 * @property {'md' | 'html'} format
 * @property {string} visibleText
 * @property {string} canonicalTerm
 * @property {string} docPath
 * @property {string} langDir
 * @property {string} termIndexPath
 * @property {string} anchor
 * @property {string} lang
 * @typedef {Object} TermTarget
 * @property {number} startOffset
 * @property {number} endOffset
 * @property {string} visibleText
 * @property {string} lookup
 * @property {boolean} alreadyWrapped
 * @typedef {Object} TermTargetInput
 * @property {string} text
 * @property {number} cursorOffset
 * @property {number} [selectionStart]
 * @property {number} [selectionEnd]
 * @property {number} [wordStart]
 * @property {number} [wordEnd]
 */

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
 * @param {string} languageId
 * @returns {'md' | 'html'}
 */
function resolveLinkFormat(languageId) {
    return 'md';
}

/**
 * @param {Object} opts
 * @param {'relative' | 'direct'} opts.pathType
 * @param {string} opts.docPath
 * @param {string} opts.langDir
 * @param {string} opts.termIndexPath
 * @param {string} opts.anchor
 * @param {string} [opts.lang]
 * @returns {string}
 */
function resolveTermUrl({ pathType, docPath, langDir, termIndexPath, anchor, lang = 'ru' }) {
    if (!termIndexPath || !langDir) return `#${anchor}`;
    let rawPath = '';
    if (pathType === 'relative') {
        rawPath = path.relative(path.dirname(docPath), termIndexPath).replace(/\\/g, '/');
        if (!rawPath.startsWith('.')) rawPath = './' + rawPath;
    } else {
        let directPath = path.relative(langDir, termIndexPath).replace(/\\/g, '/');
        if (directPath.endsWith('.md')) directPath = directPath.slice(0, -3) + '.html';
        const cleanLang = lang.replace(/^\/+|\/+$/g, '');
        rawPath = `/${cleanLang}/${directPath}`;
    }
    return encodeURI(`${rawPath}#${anchor}`);
}

/**
 * @param {TermMarkupOptions} opts
 * @returns {string}
 */
function buildTermMarkup({ format, visibleText, canonicalTerm, docPath, langDir, termIndexPath, anchor, lang }) {
    const visible = escapeHtmlText(visibleText);
    const needsDataTerm = canonicalTerm && canonicalTerm !== visibleText;
    let abbrAttrs = 'class="term"';
    if (needsDataTerm) abbrAttrs += ` data-term="${escapeHtmlAttr(canonicalTerm)}"`;
    const abbr = `<abbr ${abbrAttrs}>${visible}</abbr>`;
    if (format === 'html' && typeof getTermOutputDir === 'function' && termIndexPath) {
        const url = resolveTermUrl({ pathType: 'direct', docPath, langDir, termIndexPath, anchor, lang });
        return `<a href="${url}">${abbr}</a>`;
    }
    return abbr;
}

/**
 * @param {string} text
 * @returns {string | null}
 */
function unwrapTermMarkup(text) {
    let match = text.match(/^<abbr\b[^>]*\bclass\s*=\s*["'][^"']*\bterm\b[^"']*["'][^>]*>([\s\S]*?)<\/abbr>$/i);
    if (!match) {
        match = text.match(/^<a\b[^>]*>\s*<abbr\b[^>]*\bclass\s*=\s*["'][^"']*\bterm\b[^"']*["'][^>]*>([\s\S]*?)<\/abbr>\s*<\/a>$/i);
    }
    return match ? match[1] : null;
}

/**
 * @param {TermTargetInput} input
 * @returns {TermTarget | null}
 */
function resolveTermTarget(input) {
    const text = String(input.text || '');
    const cursorOffset = Number(input.cursorOffset || 0);

    const ctx = findTermAroundOffset(text, cursorOffset);
    if (ctx) {
        return {
            startOffset: ctx.startOffset,
            endOffset: ctx.endOffset,
            visibleText: ctx.visibleText,
            lookup: ctx.term,
            alreadyWrapped: true,
        };
    }

    const selStart = input.selectionStart;
    const selEnd = input.selectionEnd;
    if (typeof selStart === 'number' && typeof selEnd === 'number' && selEnd > selStart) {
        const raw = text.slice(selStart, selEnd).trim();
        let m = raw.match(/^<abbr\b([^>]*\bclass\s*=\s*["'][^"']*\bterm\b[^"']*["'][^>]*)>([\s\S]*?)<\/abbr>$/i);
        if (m) {
            const dataTerm = extractDataTerm(m[1]);
            const visible = m[2].trim();
            return {
                startOffset: selStart,
                endOffset: selEnd,
                visibleText: visible,
                lookup: dataTerm || visible,
                alreadyWrapped: true,
            };
        }
        m = raw.match(/^<a\b[^>]*>\s*<abbr\b([^>]*\bclass\s*=\s*["'][^"']*\bterm\b[^"']*["'][^>]*)>([\s\S]*?)<\/abbr>\s*<\/a>$/i);
        if (m) {
            const dataTerm = extractDataTerm(m[1]);
            const visible = m[2].trim();
            return {
                startOffset: selStart,
                endOffset: selEnd,
                visibleText: visible,
                lookup: dataTerm || visible,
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
 * @param {string} text
 * @param {number} offset
 * @returns {{start: number, end: number} | null}
 */
function wordRangeAt(text, offset) {
    const s = String(text || '');
    if (offset < 0 || offset > s.length) return null;
    let start = offset;
    let end = offset;
    while (start > 0 && TERM_WORD_RE.test(s[start - 1])) start--;
    while (end < s.length && TERM_WORD_RE.test(s[end])) end++;
    if (start === end) return null;
    return { start, end };
}

module.exports = {
    TERM_WORD_RE,
    escapeHtmlText,
    escapeHtmlAttr,
    resolveLinkFormat,
    resolveTermUrl,
    buildTermMarkup,
    unwrapTermMarkup,
    resolveTermTarget,
    wordRangeAt,
};