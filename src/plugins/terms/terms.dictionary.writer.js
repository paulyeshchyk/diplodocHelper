// @ts-nocheck
const fs = require('fs');
const yaml = require('js-yaml');
const { getTermDictionaryPath, sanitizeFootnote } = require('./terms.dictionary');
const { Sanitizer } = require('../utils/sanitize');
const {
    formatEntry,
    serializeDictionaryFile,
    extractHeader,
} = require('../utils/dictionary.serializer');

const CFG = { keyField: 'term', defField: 'definition' };

function formatTermEntry(entry) {
    return formatEntry(entry, CFG);
}

/**
 * @param {string} langDir
 * @param {{ term: string, definition: string, category?: string, description?: string, footNotes?: string[], descriptionFootNotes?: string[] }} entry
 * @param {string} [lang]
 * @returns {boolean}
 */
function appendTermToDictionary(langDir, entry, lang) {
    const dictPath = getTermDictionaryPath(langDir, lang);
    const normalizedTerm = Sanitizer.stripTags(String(entry.term || ''));
    if (!normalizedTerm) return false;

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
                        Sanitizer.stripTags(String(e.term || '')) === normalizedTerm
                );
                if (exists) return false;
                entries = loaded;
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn(`[terms] Не удалось распарсить ${dictPath}, начинаем с чистого листа: ${msg}`);
        }
    }

    if (!header.trim()) {
        header = [
            '# Словарь терминов.',
            '# Формат:',
            '#   - term: <каноническая форма>',
            '#     definition: |-',
            '#       Текст определения (можно использовать Markdown-ссылки и сноски [^N]).',
            '#     category:',
            '#     description: |-',
            '#       Текст описания.',
            '#     footNotes:',
            '#       - Описание сноски к definition (только plain text и <a>).',
            '#     descriptionFootNotes:',
            '#       - Описание сноски к description (только plain text и <a>).',
            '',
        ].join('\n');
    }

    const newEntry = {
        term: normalizedTerm,
        definition: Sanitizer.sanitizeHtml(String(entry.definition || '').trim()),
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

    fs.mkdirSync(require('path').dirname(dictPath), { recursive: true });
    fs.writeFileSync(
        dictPath,
        serializeDictionaryFile(entries, header, CFG),
        'utf8'
    );
    return true;
}

module.exports = { appendTermToDictionary, formatTermEntry };