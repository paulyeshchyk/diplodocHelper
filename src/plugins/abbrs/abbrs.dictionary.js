const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getAbbrOutputDir } = require('./abbrs.paths');
const { Sanitizer } = require('../utils/sanitize');
const { sanitizeFootnote } = require('../utils/dictionary.footnotes');

const DICT_FILENAME = 'abbreviations.yaml';

/**
 * @param {string} langDir
 * @param {string | undefined} lang
 */
function getAbbrDictionaryPath(langDir, lang) {
    return path.join(getAbbrOutputDir(langDir, lang), DICT_FILENAME);
}

/**
 * @param {string[] | null | undefined} rawList
 * @param {string} definitionText
 * @param {string} dictPath
 * @param {string} abbr
 * @param {string} fieldName
 */
function parseFootNotes(rawList, definitionText, dictPath, abbr, fieldName) {
    if (rawList === undefined || rawList === null) return undefined;
    if (!Array.isArray(rawList)) {
        console.warn(
            `[abbrs] ${dictPath}: "${abbr}" — поле ${fieldName} должно быть массивом. Пропущено.`
        );
        return undefined;
    }
    const clean = rawList.map(sanitizeFootnote).filter(s => s.length > 0);
    if (clean.length === 0) return undefined;

    const refs = new Set();
    for (const mm of String(definitionText || '').matchAll(/\[\^(\d+)\]/g)) {
        refs.add(parseInt(mm[1], 10));
    }
    const maxRef = refs.size > 0 ? Math.max(...refs) : 0;
    if (maxRef > clean.length) {
        console.warn(
            `[abbrs] ${dictPath}: "${abbr}" — ${fieldName}: ссылок до [^${maxRef}], описаний ${clean.length}.`
        );
    }
    if (clean.length > maxRef) {
        console.warn(
            `[abbrs] ${dictPath}: "${abbr}" — ${fieldName}: описаний ${clean.length}, используется ${maxRef}. Лишние не выводятся.`
        );
    }
    return clean;
}

/**
 * @param {string} langDir
 * @param {string | undefined} [lang]
 */
function loadAbbrDictionary(langDir, lang) {
    let dictPath;
    try {
        dictPath = getAbbrDictionaryPath(langDir, lang);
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
            console.warn(`[abbrs] ${dictPath}: ожидался массив, получен ${typeof parsed}`);
            return new Map();
        }

        const map = new Map();
        for (const entry of parsed) {
            if (!entry || typeof entry !== 'object') continue;

            const abbr = Sanitizer.stripTags(String(entry.abbr || ''));
            if (!abbr) {
                console.warn(`[abbrs] ${dictPath}: пропущена запись с пустым abbr`, entry);
                continue;
            }
            const full = Sanitizer.stripTags(String(entry.full || '').trim());
            if (!full) {
                console.warn(`[abbrs] ${dictPath}: пропущена запись без full`, entry);
                continue;
            }

            const footNotes = parseFootNotes(entry.footNotes, full, dictPath, abbr, 'footNotes');
            const descriptionFootNotes = entry.description
                ? parseFootNotes(
                    entry.descriptionFootNotes,
                    String(entry.description || ''),
                    dictPath,
                    abbr,
                    'descriptionFootNotes'
                )
                : undefined;

            map.set(abbr, {
                abbr,
                full,
                category: entry.category
                    ? Sanitizer.stripTags(String(entry.category).trim())
                    : undefined,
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
        console.error(`❌ [abbrs] Ошибка загрузки ${dictPath}: ${msg}`);
        return new Map();
    }
}

module.exports = { loadAbbrDictionary, getAbbrDictionaryPath, sanitizeFootnote, parseFootNotes };