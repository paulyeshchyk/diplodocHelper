// @ts-nocheck
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getGostOutputDir } = require('./gosts.paths');
const { Sanitizer } = require('../utils/sanitize');

const DICT_FILENAME = 'gosts.yaml';

function getGostDictionaryPath(langDir, lang) {
    return path.join(getGostOutputDir(langDir, lang), DICT_FILENAME);
}

/**
 * Миграция старого формата `codeFootNotes` / `titleFootNotes` / … в единый
 * `footNotes: [text1, text2, …]` с перенумерацией `[^N]` в тексте полей.
 * Возвращает копию (не мутирует).
 * @param {any} entry
 */
function migrateEntryFootnotes(entry) {
    if (!entry || typeof entry !== 'object') return entry;

    const legacy = [];
    for (const key of Object.keys(entry)) {
        if (key.endsWith('FootNotes') && key !== 'footNotes') {
            const notes = entry[key];
            if (Array.isArray(notes) && notes.length > 0) {
                legacy.push({ field: key.slice(0, -'FootNotes'.length), notes });
            }
        }
    }
    if (legacy.length === 0) return entry;

    const footNotes = Array.isArray(entry.footNotes) ? [...entry.footNotes] : [];
    const out = { ...entry };

    for (const { field, notes } of legacy) {
        for (let i = 0; i < notes.length; i++) {
            const newLocalN = footNotes.length + 1;
            footNotes.push(String(notes[i]));

            const oldText = String(out[field] || '');
            const oldN = i + 1;
            const re = new RegExp(`\\[\\^${oldN}\\](?!\\d)`, 'g');
            out[field] = oldText.replace(re, `[^${newLocalN}]`);
        }
        delete out[field + 'FootNotes'];
    }

    out.footNotes = footNotes;
    return out;
}

function loadGostDictionary(langDir, lang) {
    let dictPath;
    try {
        dictPath = getGostDictionaryPath(langDir, lang);
    } catch (err) {
        console.error(`❌ [gosts] Ошибка определения пути: ${err.message}`);
        return [];
    }
    if (!fs.existsSync(dictPath)) return [];

    try {
        const raw = fs.readFileSync(dictPath, 'utf8');
        const parsed = yaml.load(raw);
        const result = Array.isArray(parsed) ? parsed : [];

        return result
            .map(entry => {
                if (!entry || typeof entry !== 'object') return entry;
                return {
                    ...entry,
                    code: Sanitizer.stripTags(entry.code),
                    type: Sanitizer.stripTags(entry.type),
                    date: Sanitizer.stripTags(entry.date),
                    status: Sanitizer.stripTags(entry.status),
                    title: Sanitizer.sanitizeHtml(entry.title),
                    description: Sanitizer.sanitizeHtml(entry.description),
                };
            })
            .map(migrateEntryFootnotes);
    } catch (err) {
        console.error(`❌ [gosts] Ошибка парсинга ${dictPath}: ${err.message}`);
        return [];
    }
}

module.exports = { loadGostDictionary, getGostDictionaryPath, migrateEntryFootnotes };