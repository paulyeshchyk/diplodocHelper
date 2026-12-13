// @ts-nocheck
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getAbbrDictionaryPath, sanitizeFootnote } = require('./abbrs.dictionary');
const { Sanitizer } = require('../utils/sanitize');
const {
    formatEntry,
    serializeDictionaryFile,
    extractHeader,
} = require('../utils/dictionary.serializer');

const CFG = { keyField: 'abbr', defField: 'full' };

function formatAbbrEntry(entry) {
    return formatEntry(entry, CFG);
}

function appendAbbrToDictionary(langDir, entry, lang) {
    const dictPath = getAbbrDictionaryPath(langDir, lang);
    const normalizedAbbr = Sanitizer.stripTags(String(entry.abbr || ''));
    if (!normalizedAbbr) return false;

    let entries = [];
    let header = '';

    if (fs.existsSync(dictPath)) {
        const existing = fs.readFileSync(dictPath, 'utf8');
        header = extractHeader(existing, CFG.keyField);
        try {
            const loaded = yaml.load(existing);
            if (Array.isArray(loaded)) {
                const exists = loaded.some(
                    e =>
                        e &&
                        typeof e === 'object' &&
                        Sanitizer.stripTags(String(e.abbr || '')) === normalizedAbbr
                );
                if (exists) return false;
                entries = loaded;
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn(`[abbrs] Не удалось распарсить ${dictPath}: ${msg}`);
        }
    }

    if (!header.trim()) {
        header = [
            '# Словарь сокращений.',
            '# Формат:',
            '#   - abbr: <как в тексте>',
            '#     full: |-',
            '#       Полная форма (можно использовать Markdown-ссылки и сноски [^N]).',
            '#     category:',
            '#     description: |-',
            '#       Текст описания.',
            '#     footNotes:',
            '#       - Описание сноски к full (только plain text и <a>).',
            '#     descriptionFootNotes:',
            '#       - Описание сноски к description (только plain text и <a>).',
            '',
        ].join('\n');
    }

    const newEntry = {
        abbr: normalizedAbbr,
        full: Sanitizer.sanitizeHtml(String(entry.full || '').trim()),
    };
    if (entry.category && String(entry.category).trim()) {
        newEntry.category = Sanitizer.stripTags(String(entry.category).trim());
    }
    if (entry.description && String(entry.description).trim()) {
        newEntry.description = Sanitizer.sanitizeHtml(String(entry.description).trim());
    }
    if (Array.isArray(entry.footNotes)) {
        const cleaned = entry.footNotes.map(s => sanitizeFootnote(String(s))).filter(s => s.length > 0);
        if (cleaned.length > 0) newEntry.footNotes = cleaned;
    }
    if (Array.isArray(entry.descriptionFootNotes)) {
        const cleaned = entry.descriptionFootNotes
            .map(s => sanitizeFootnote(String(s)))
            .filter(s => s.length > 0);
        if (cleaned.length > 0) newEntry.descriptionFootNotes = cleaned;
    }
    entries.push(newEntry);

    fs.mkdirSync(path.dirname(dictPath), { recursive: true });
    fs.writeFileSync(dictPath, serializeDictionaryFile(entries, header, CFG), 'utf8');
    return true;
}

module.exports = { appendAbbrToDictionary, formatAbbrEntry };