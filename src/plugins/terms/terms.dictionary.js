const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getTermOutputDir } = require('./terms.paths');
const { Sanitizer } = require('../utils/sanitize');
const { sanitizeFootnote } = require('../utils/dictionary.footnotes');

const DICT_FILENAME = 'terms.yaml';

/**
 * @param {string} langDir
 * @param {string | undefined} [lang]
 */
function getTermDictionaryPath(langDir, lang) {
    return path.join(getTermOutputDir(langDir, lang), DICT_FILENAME);
}

/**
 * @param {unknown} rawList
 * @param {string} definitionText
 * @param {string} dictPath
 * @param {string} term
 * @param {string} fieldName
 * @returns {string[] | undefined}
 */
function parseFootNotes(rawList, definitionText, dictPath, term, fieldName) {
    if (rawList === undefined || rawList === null) return undefined;
    if (!Array.isArray(rawList)) {
        console.warn(
            `[terms] ${dictPath}: "${term}" — поле ${fieldName} должно быть массивом. Пропущено.`
        );
        return undefined;
    }
    const clean = rawList.map(sanitizeFootnote).filter(s => s.length > 0);
    if (clean.length === 0) return undefined;

    const refs = new Set();
    const re = /\[\^(\d+)\]/g;
    let m;
    while ((m = re.exec(String(definitionText || ''))) !== null) {
        refs.add(parseInt(m[1], 10));
    }
    const maxRef = refs.size > 0 ? Math.max(...refs) : 0;
    if (maxRef > clean.length) {
        console.warn(
            `[terms] ${dictPath}: "${term}" — ${fieldName}: ссылок до [^${maxRef}], описаний ${clean.length}.`
        );
    }
    if (clean.length > maxRef) {
        console.warn(
            `[terms] ${dictPath}: "${term}" — ${fieldName}: описаний ${clean.length}, используется ${maxRef}. Лишние не выводятся.`
        );
    }
    return clean;
}

/**
 * @param {string} langDir
 * @param {string} lang
 */
function loadTermDictionary(langDir, lang) {
    let dictPath;
    try {
        dictPath = getTermDictionaryPath(langDir, lang);
    } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        return new Map();
    }
    if (!fs.existsSync(dictPath)) return new Map();

    try {
        const raw = fs.readFileSync(dictPath, 'utf8');
        const parsed = yaml.load(raw);

        if (parsed == null) return new Map();
        if (!Array.isArray(parsed)) {
            console.warn(`[terms] ${dictPath}: ожидался массив, получен ${typeof parsed}`);
            return new Map();
        }

        const map = new Map();
        for (const entry of parsed) {
            if (!entry || typeof entry !== 'object') continue;

            const term = Sanitizer.stripTags(String(entry.term || ''));
            if (!term) {
                console.warn(`[terms] ${dictPath}: пропущена запись с пустым term`, entry);
                continue;
            }
            const definition = Sanitizer.sanitizeHtml(String(entry.definition || '').trim());
            if (!definition) {
                console.warn(`[terms] ${dictPath}: пропущена запись без definition`, entry);
                continue;
            }

            const footNotes = parseFootNotes(
                entry.footNotes, definition, dictPath, term, 'footNotes'
            );
            const descriptionFootNotes = entry.description
                ? parseFootNotes(
                    entry.descriptionFootNotes,
                    String(entry.description || ''),
                    dictPath,
                    term,
                    'descriptionFootNotes'
                )
                : undefined;

            map.set(term, {
                term,
                definition,
                category: entry.category ? Sanitizer.stripTags(String(entry.category).trim()) : undefined,
                description: entry.description
                    ? Sanitizer.sanitizeHtml(String(entry.description).trim())
                    : undefined,
                footNotes,
                descriptionFootNotes,
            });
        }
        return map;
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`❌ [terms] Ошибка загрузки ${dictPath}: ${msg}`);
        return new Map();
    }
}

module.exports = { loadTermDictionary, getTermDictionaryPath, parseFootNotes };