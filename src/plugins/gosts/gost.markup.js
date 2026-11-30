'use strict';
const path = require('path');
const { slugify_latin_alphanumeric } = require('../utils/encoding.slugify.js');

/**
 * @typedef {Object} GostLinkOptions
 * @property {'md' | 'html'} format
 * @property {'relative' | 'direct'} pathType
 * @property {string} linkText
 * @property {string} docPath
 * @property {string} langDir
 * @property {string} gostIndexPath
 * @property {string} anchor
 * @property {string} [lang]
 */

/**
 * Формирует URL на ГОСТ в нужной нотации.
 * @param {Object} opts
 * @param {'relative' | 'direct'} opts.pathType
 * @param {string} opts.docPath
 * @param {string} opts.langDir
 * @param {string} opts.gostIndexPath
 * @param {string} opts.anchor
 * @param {string} [opts.lang]
 * @returns {string}
 */
function resolveGostUrl({ pathType, docPath, langDir, gostIndexPath, anchor, lang = 'ru' }) {
    let rawPath = '';
    if (pathType === 'relative') {
        rawPath = path.relative(path.dirname(docPath), gostIndexPath).replace(/\\/g, '/');
        if (!rawPath.startsWith('.')) {
            rawPath = './' + rawPath;
        }
    } else {
        let directPath = path.relative(langDir, gostIndexPath).replace(/\\/g, '/');
        if (directPath.endsWith('.md')) {
            directPath = directPath.slice(0, -3) + '.html';
        }
        const cleanLang = String(lang).replace(/^\/+|\/+$/g, '');
        rawPath = `/${cleanLang}/${directPath}`;
    }
    return encodeURI(`${rawPath}#${anchor}`);
}

/**
 * Формирует ссылку в нужной нотации (Markdown или HTML).
 * @param {GostLinkOptions} options
 * @returns {string}
 */
function buildGostLink(options) {
    const { format, linkText } = options;
    const url = resolveGostUrl(options);
    if (format === 'html') {
        return `<a href="${url}">${linkText}</a>`;
    }
    return `[${linkText}](${url})`;
}

/**
 * Относительная Markdown-ссылка на ГОСТ.
 * @param {GostLinkOptions} options
 * @returns {string}
 */
function createRelativeGostLink(options) {
    return buildGostLink({ ...options, format: 'md', pathType: 'relative' });
}

/**
 * Прямая HTML-ссылка на ГОСТ (для YAML-файлов).
 * @param {GostLinkOptions} options
 * @returns {string}
 */
function createDirectHtmlGostLink(options) {
    return buildGostLink({ ...options, format: 'html', pathType: 'direct' });
}

/**
 * Вычисляет anchor для ГОСТ по его коду.
 * @param {string} code
 * @returns {string}
 */
function buildGostAnchor(code) {
    return `gost-${slugify_latin_alphanumeric(code)}`;
}

module.exports = {
    resolveGostUrl,
    buildGostLink,
    createRelativeGostLink,
    createDirectHtmlGostLink,
    buildGostAnchor,
};