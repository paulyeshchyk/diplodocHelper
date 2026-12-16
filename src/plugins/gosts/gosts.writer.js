// @ts-nocheck
const fs = require('fs');
const path = require('path');
const { getEntryFootnoteBase, DEFAULT_FIELDS } = require('../utils/dictionary.footnotes.global.js');

/**
 * Номера — те же сквозные, что хранятся в yaml (base записи + индекс сноски).
 * @param {any[]} entries
 * @returns {Array<{n: number, text: string}>}
 */
function collectGostFootnotes(entries) {
    const out = [];
    for (const entry of entries) {
        if (!entry || !Array.isArray(entry.footNotes)) continue;
        const base = getEntryFootnoteBase(entry, DEFAULT_FIELDS) ?? 1;
        entry.footNotes.forEach((text, i) => out.push({ n: base + i, text: String(text || '') }));
    }
    return out.sort((a, b) => a.n - b.n);
}

function writeGostsIndex(outputDir, entries, lang) {
    const isRu = lang === 'ru';
    const title = isRu ? 'Перечень стандартов' : 'List of standards';

    const notes = collectGostFootnotes(entries);
    // fixme: replace by template
    let md = `---
title: ${title}
sectionType: Page
arm: арм_техписатель
---

# ${title}

<div id="gosts-container">Загрузка таблицы...</div>
`;

    if (notes.length > 0) {
        const refs = notes.map(fn => `[^${fn.n}]`).join(' ');
        md += `\n[//]: # (${refs})\n\n`;
        for (const fn of notes) {
            md += `[^${fn.n}]: ${fn.text}\n`;
        }
    }

    fs.writeFileSync(path.join(outputDir, 'index.md'), md, 'utf8');
    fs.writeFileSync(path.join(outputDir, 'toc.yaml'), `title: ${title}\nhref: index.md\n`, 'utf8');
    fs.writeFileSync(path.join(outputDir, 'index.yaml'), `title: ${title}\nhref: index.html\n`, 'utf8');
}

module.exports = { writeGostsIndex, collectGostFootnotes };