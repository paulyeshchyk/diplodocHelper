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
 */
function sortTocItems(baseDir, sortOrder = 'ascending', sortKind = 'nonIndexedBottom') {
    const tocPath = path.join(baseDir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return;

    const fileContent = fs.readFileSync(tocPath, 'utf8');
    const tocData = YAML.parse(fileContent) || {};

    if (!tocData.items || !Array.isArray(tocData.items)) return;

    // Картируем массив с сохранением исходного порядкового номера (originalIndex)
    // Это гарантирует, что элементы без индексов не перемешаются между собой!
    const itemsWithPositions = tocData.items.map((/** @type {{ [x: string]: string; }} */ item, /** @type {any} */ idx) => {
        const href = item[FrontMatterToc.ITEMS_HREF] || '';
        const folderName = href.split('/')[0];
        let sectionIndex = '';

        if (folderName) {
            const idxPath = path.join(baseDir, folderName, FrontMatterFiles.INDEX_MD);
            if (fs.existsSync(idxPath)) {
                try {
                    const content = fs.readFileSync(idxPath, 'utf8');
                    const meta = getSectionMetadata(content);
                    sectionIndex =
                        (meta.sectionIndex && String(meta.sectionIndex)) ||
                        deriveIndexFromTitle(meta.pureTitle) ||
                        '';
                } catch { /* noop */ }
            }
        }
        return { item, sectionIndex, parsed: parseIndex(sectionIndex), originalIndex: idx };
    });

    const indexed = itemsWithPositions.filter((/** @type {{ parsed: null; }} */ i) => i.parsed !== null);
    const nonIndexed = itemsWithPositions.filter((/** @type {{ parsed: null; }} */ i) => i.parsed === null);

    indexed.sort((/** @type {{ parsed: number[]; originalIndex: number; }} */ a, /** @type {{ parsed: number[]; originalIndex: number; }} */ b) => {
        const cmp = compareParsed(a.parsed, b.parsed);
        if (cmp !== 0) return sortOrder === 'ascending' ? cmp : -cmp;
        return a.originalIndex - b.originalIndex;
    });
    nonIndexed.sort((/** @type {{ originalIndex: number; }} */ a, /** @type {{ originalIndex: number; }} */ b) => a.originalIndex - b.originalIndex);

    tocData.items = buildOrderedArray(sortKind, nonIndexed, indexed).map(e => e.item);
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
