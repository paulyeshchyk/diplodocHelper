// @ts-nocheck
'use strict';
const yaml = require('js-yaml');

/**
 * Сериализация массива записей словаря (terms.yaml / abbrs.yaml) в YAML.
 * Параметризовано именами ключевых полей:
 *   terms: { keyField: 'term', defField: 'definition' }
 *   abbrs: { keyField: 'abbr', defField: 'full' }
 */

function pushStringArray(lines, key, list, indent) {
    if (!Array.isArray(list) || list.length === 0) return;
    const nonEmpty = list.map(s => String(s || '')).filter(s => s.length > 0);
    if (nonEmpty.length === 0) return;
    lines.push(`${indent}${key}:`);
    for (const item of nonEmpty) {
        const parts = item.split('\n');
        if (parts.length === 1) {
            lines.push(`${indent}  - ${yaml.dump(item, { lineWidth: -1 }).trim()}`);
        } else {
            lines.push(`${indent}  - |-`);
            parts.forEach(l => lines.push(`${indent}    ${l}`));
        }
    }
}

function formatEntry(entry, { keyField, defField }) {
    const lines = [];
    const keyVal = entry[keyField] ? yaml.dump(entry[keyField], { lineWidth: -1 }).trim() : '""';
    lines.push(`- ${keyField}: ${keyVal}`);

    const defVal = entry[defField];
    if (defVal && String(defVal).trim() !== '') {
        lines.push(`  ${defField}: |-`);
        String(defVal).split('\n').forEach(l => lines.push(`    ${l}`));
    } else {
        lines.push(`  ${defField}: ""`);
    }

    if (entry.category && String(entry.category).trim() !== '') {
        lines.push(`  category: ${yaml.dump(entry.category, { lineWidth: -1 }).trim()}`);
    } else {
        lines.push(`  category:`);
    }

    if (entry.description && String(entry.description).trim() !== '') {
        lines.push(`  description: |-`);
        String(entry.description).split('\n').forEach(l => lines.push(`    ${l}`));
    } else {
        lines.push(`  description:`);
    }

    pushStringArray(lines, 'footNotes', entry.footNotes, '  ');
    pushStringArray(lines, 'descriptionFootNotes', entry.descriptionFootNotes, '  ');

    return lines.join('\n');
}

/**
 * @param {object[]} entries
 * @param {string} header
 * @param {{ keyField: string, defField: string }} config
 * @param {(entry: object) => string} [formatter] — опциональный per-entry formatter
 * @returns {string}
 */
function serializeDictionaryFile(entries, header, config, formatter) {
    const fmt = typeof formatter === 'function'
        ? formatter
        : (entry) => formatEntry(entry, config);

    const sorted = [...entries].sort((a, b) =>
        String(a[config.keyField] || '').localeCompare(String(b[config.keyField] || ''), 'ru', {
            sensitivity: 'base',
        })
    );

    const bodyLines = [];
    let currentLetter = '';
    for (const item of sorted) {
        const firstLetter = String(item[config.keyField] || '').charAt(0).toUpperCase();
        if (firstLetter && firstLetter !== currentLetter) {
            currentLetter = firstLetter;
            // fixme: revert it back
            //bodyLines.push(`# ── ${currentLetter} ──`);
            bodyLines.push('');
        }
        bodyLines.push(fmt(item));
        bodyLines.push('');
    }

    const trimmedHeader = String(header || '').trimEnd();
    return trimmedHeader + '\n\n' + bodyLines.join('\n').trimEnd() + '\n';
}

/**
 * Возвращает всё до первой записи `- <keyField>: …`.
 * @param {string} fileText
 * @param {string} keyField
 * @returns {string}
 */
function extractHeader(fileText, keyField) {
    const re = new RegExp(`^-\\s+${keyField}\\s*:`, 'm');
    const m = fileText.match(re);
    if (!m || m.index === 0) return '';
    return fileText.slice(0, m.index);
}

module.exports = { pushStringArray, formatEntry, serializeDictionaryFile, extractHeader };