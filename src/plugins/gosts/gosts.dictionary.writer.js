// @ts-nocheck
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getGostDictionaryPath } = require('./gosts.dictionary');
const { Sanitizer } = require('../utils/sanitize');

/**
 * @param {import('./gost.add').GostEntry} entry
 */
function formatGostEntry(entry) {
    const lines = [];
    const codeKey = yaml.dump(entry.code, { lineWidth: -1 }).trim();
    lines.push(`- code: ${codeKey}`);

    const typeKey = entry.type ? yaml.dump(entry.type, { lineWidth: -1 }).trim() : '"Прочее"';
    lines.push(`  type: ${typeKey}`);

    if (entry.title) {
        lines.push(`  title: >-`);
        String(entry.title).split('\n').forEach(l => lines.push(`    ${l}`));
    } else {
        lines.push(`  title: ""`);
    }

    if (entry.date) {
        lines.push(`  date: ${yaml.dump(entry.date, { lineWidth: -1 }).trim()}`);
    } else {
        lines.push(`  date:`);
    }

    if (entry.status) {
        lines.push(`  status: ${yaml.dump(entry.status, { lineWidth: -1 }).trim()}`);
    } else {
        lines.push(`  status:`);
    }

    if (entry.description) {
        lines.push(`  description: >-`);
        String(entry.description).split('\n').forEach(l => lines.push(`    ${l}`));
    } else {
        lines.push(`  description:`);
    }

    // Единый `footNotes` (массив строк). Локальная нумерация [^1..N] в полях.
    if (Array.isArray(entry.footNotes) && entry.footNotes.length > 0) {
        lines.push(`  footNotes:`);
        for (const text of entry.footNotes) {
            const parts = String(text || '').split('\n');
            if (parts.length === 1) {
                lines.push(`    - ${yaml.dump(String(text || ''), { lineWidth: -1 }).trim()}`);
            } else {
                lines.push(`    - |-`);
                for (const l of parts) lines.push(`      ${l}`);
            }
        }
    }

    return lines.join('\n');
}

/**
 * @param {any} langDir
 * @param {import('./gost.add').GostEntry} entry
 * @param {any} lang
 */
function appendGostToDictionary(langDir, entry, lang) {
    const dictPath = getGostDictionaryPath(langDir, lang);
    const normalizedCode = Sanitizer.stripTags(entry.code).trim();
    if (!normalizedCode) return false;

    let entries = [];
    let header = '';

    if (fs.existsSync(dictPath)) {
        const existing = fs.readFileSync(dictPath, 'utf8');
        const firstEntryMatch = existing.match(/^-\s+code\s*:/m);
        if (firstEntryMatch && firstEntryMatch.index > 0) {
            header = existing.slice(0, firstEntryMatch.index);
        }
        try {
            const loaded = yaml.load(existing);
            if (Array.isArray(loaded)) {
                const exists = loaded.some(e =>
                    e && typeof e === 'object' &&
                    Sanitizer.stripTags(String(e.code || '')) === normalizedCode
                );
                if (exists) return false;
                entries = loaded;
            }
        } catch (err) {
            console.warn(`[gosts] Ошибка парсинга ${dictPath}: ${err.message}`);
        }
    }

    if (!header.trim()) {
        header = [
            '# Справочник ГОСТов.',
            '# Формат:',
            '#   - code: <Обозначение>',
            '#     type: <Тип стандарта>',
            '#     title: >-',
            '#       Название',
            '#     date: <Дата введения>',
            '#     status: <Статус>',
            '#     description: >-',
            '#       Дополнительная информация',
            '#     footNotes:',
            '#       - Текст сноски (соответствует [^N] в полях)',
            '',
        ].join('\n');
    }

    /** @type import('./gost.add').GostEntry */
    const newEntry = {
        code: normalizedCode,
        type: Sanitizer.stripTags(entry.type) || 'Прочее',
        title: Sanitizer.sanitizeHtml(entry.title),
        date: Sanitizer.stripTags(entry.date),
        status: Sanitizer.stripTags(entry.status),
        description: Sanitizer.sanitizeHtml(entry.description),
    };
    if (Array.isArray(entry.footNotes) && entry.footNotes.length > 0) {
        newEntry.footNotes = entry.footNotes.map(s => String(s || ''));
    }

    entries.push(newEntry);

    entries.sort((a, b) => {
        const typeCompare = String(a.type).localeCompare(String(b.type), 'ru');
        if (typeCompare !== 0) return typeCompare;
        return String(a.code).localeCompare(String(b.code), 'ru', { numeric: true });
    });

    let bodyLines = [];
    let currentGroup = '';
    for (const item of entries) {
        if (item.type && item.type !== currentGroup) {
            currentGroup = item.type;
            bodyLines.push(`# ── ${currentGroup} ──`);
            bodyLines.push('');
        }
        bodyLines.push(formatGostEntry(item));
        bodyLines.push('');
    }

    const finalContent = header.trimEnd() + '\n\n' + bodyLines.join('\n').trimEnd() + '\n';
    fs.mkdirSync(path.dirname(dictPath), { recursive: true });
    fs.writeFileSync(dictPath, finalContent, 'utf8');
    return true;
}

module.exports = { appendGostToDictionary, formatGostEntry };