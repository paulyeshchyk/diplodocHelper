// toc.yaml.sort.js

const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const { FrontMatterFiles, FrontMatterToc } = require('../model/frontmatter.model');
const { IndexMdEntryReadIndex } = require('./md.index.entry');
const { getSectionMetadata } = require('./frontmatter.section.metadata');
const { deriveIndexFromTitle } = require('../linter/linter.section-index');
const { parseIndex, compareParsed } = require('./position.algorithm');

/**
 * Сортирует элементы toc.yaml, сохраняя форматирование
 * @param {string} baseDir
 * @param {'ascending'|'descending'|'none'} sortOrder
 * @param {'nonIndexedBottom'} sortKind
 * @param {import('../reindexer/reindex.config').ReindexConfig} [config]
 */
function sortTocItems(baseDir, sortOrder = 'ascending', sortKind = 'nonIndexedBottom', config) {
    const tocPath = path.join(baseDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    const { loadReindexConfig, resolveRule } = require('../reindexer/reindex.config');
    const cfg = config || loadReindexConfig(baseDir).config;

    const tocData = YAML.parse(fs.readFileSync(tocPath, 'utf8')) || {};
    if (!Array.isArray(tocData.items)) return;

    const itemsMeta = tocData.items.map((/** @type {{ [x: string]: any; }} */ item, /** @type {any} */ idx) => {
        const folderName = (item[FrontMatterToc.ITEMS_HREF] || '').split('/')[0];
        let sectionType = '', sectionIndex = '';
        if (folderName) {
            const idxMd = path.join(baseDir, folderName, FrontMatterFiles.INDEX_MD);
            if (fs.existsSync(idxMd)) {
                try {
                    const meta = getSectionMetadata(fs.readFileSync(idxMd, 'utf8'));
                    sectionType = meta.sectionType || '';
                    sectionIndex = meta.sectionIndex || '';
                } catch { /* noop */ }
            }
        }
        const rule = resolveRule(cfg, sectionType);
        const sortPolicy = rule.sortPolicy || 'preserve';
        const parsed = parseIndex(sectionIndex);
        return { item, parsed, preserved: sortPolicy === 'preserve', origIdx: idx };
    });

    // все preserved → no-op
    if (itemsMeta.every((/** @type {{ preserved: any; }} */ i) => i.preserved)) return;

    // preserved остаются на своих позициях; остальные сортируются «в своих ячейках»
    const indexed = itemsMeta.filter((/** @type {{ preserved: any; parsed: null; }} */ i) => !i.preserved && i.parsed !== null);
    const nonIndexed = itemsMeta.filter((/** @type {{ preserved: any; parsed: null; }} */ i) => !i.preserved && i.parsed === null);

    indexed.sort((/** @type {{ parsed: number[]; origIdx: number; }} */ a, /** @type {{ parsed: number[]; origIdx: number; }} */ b) => {
        const cmp = compareParsed(a.parsed, b.parsed);
        if (cmp !== 0) return sortOrder === 'ascending' ? cmp : -cmp;
        return a.origIdx - b.origIdx;
    });
    nonIndexed.sort((/** @type {{ origIdx: number; }} */ a, /** @type {{ origIdx: number; }} */ b) => a.origIdx - b.origIdx);

    let idxI = 0, idxN = 0;
    tocData.items = itemsMeta.map((/** @type {{ preserved: any; item: any; parsed: null; }} */ m) => {
        if (m.preserved) return m.item;
        if (m.parsed !== null) return indexed[idxI++].item;
        return nonIndexed[idxN++].item;
    });

    fs.writeFileSync(tocPath, YAML.stringify(tocData), 'utf8');
}

/**
 * @param {string} sortKind
 * @param {any} nonIndexed
 * @param {any} indexed
 */
function buildOrderedArray(sortKind, nonIndexed, indexed) {
    if (sortKind === 'nonIndexedTop') {
        return [...nonIndexed, ...indexed];
    } else {
        // индексированные (1, 2, 3) идут наверх, остальные вниз
        return [...indexed, ...nonIndexed];
    }
}

/**
 * Сравнивает два индекса (например "1.2.3" и "1.10")
 * @param {string} a
 * @param {string} b
 */
function compareIndexes(a, b, order = 'ascending') {
    if (!a || !b) return 0;
    const aParts = a.split('.').map(Number);
    const bParts = b.split('.').map(Number);
    const maxLen = Math.max(aParts.length, bParts.length);

    for (let i = 0; i < maxLen; i++) {
        const ai = (i < aParts.length ? aParts[i] : 0) || 0;
        const bi = (i < bParts.length ? bParts[i] : 0) || 0;
        if (ai !== bi) {
            return order === 'ascending' ? ai - bi : bi - ai;
        }
    }
    return 0;
}

module.exports = { sortTocItems, compareIndexes };
