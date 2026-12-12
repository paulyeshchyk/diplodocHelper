// src/core/reindex.js
'use strict';

const fs = require('fs');
const path = require('path');

const {
    FrontMatterFiles,
    FrontMatterToc,
    FrontMatterSectionTypesIndexed2,
} = require('../model/frontmatter.model');

const { getSectionMetadata } = require('../utils/frontmatter.section.metadata');
const { sectionTypes } = require('../model/section.model');
const { DiplodocSectionPatch } = require('../utils/diplodoc.flow');
const { TocYamlFileLoad } = require('../utils/yaml.toc.file');
const { TocYamlEntryUpdateOrAppend } = require('../utils/yaml.toc.entry');
const { sortTocItems } = require('../utils/yaml.toc.sort');
const { IndexMdUpsert } = require('../utils/md.index.file');
const { composeFullTitle } = require('../utils/frontmatter.section.title');
const { TEMPLATE_FOLDER_NAME } = require('../model/frontmatter.templates');
const { deriveIndexFromTitle } = require('../linter/linter.section-index.js');

/** @import {SectionInfo} from  '../model/section.model'*/

/**
 * @typedef {Object} ReindexOptions
 * @property {'ascending'|'descending'|'none'} [sortOrder]
 * @property {'nonIndexedTop'|'nonIndexedBottom'} [sortKind]
 * @property {'skip'|'inherit'|'own'} [pageCascade]
 *   - own:     дети Page используют префикс из title Page (по умолчанию)
 *   - inherit: дети Page наследуют префикс предка (старое поведение)
 *   - skip:    не рекурсировать в Page
 * @property {boolean} [fixBrokenIndices]
 *   Если true — чинить потомков с неправильным префиксом. Если false — только warning.
 * @property {boolean} [compact]
 */

/** @typedef {{ type:string, message:string, sectionPath:string }} ReindexWarning */

/**
 * @param {string} rootDir
 * @param {ReindexOptions} [options]
 * @returns {ReindexWarning[]}
 */
function reindexDirectory(rootDir, options) {
    const opts = {
        sortOrder: options?.sortOrder ?? 'ascending',
        sortKind: options?.sortKind ?? 'nonIndexedBottom',
        pageCascade: options?.pageCascade ?? 'own',
        fixBrokenIndices: options?.fixBrokenIndices ?? false,
        compact: options?.compact ?? false,
    };
    return _reindexDir(rootDir, '', opts, new Set());
}

/**
 * @param {string} dir
 * @param {string} parentPrefix
 * @param {Required<ReindexOptions>} opts
 * @param {Set<string>} visited
 * @returns {ReindexWarning[]}
 */
function _reindexDir(dir, parentPrefix, opts, visited) {
    const absDir = path.resolve(dir);
    if (visited.has(absDir)) {
        console.log(`   (skip already visited) ${path.relative(process.cwd(), dir)}`);
        return [];
    }
    visited.add(absDir);

    console.log(`Переиндексация: ${path.relative(process.cwd(), dir) || '.'}`);

    const tocPath = path.join(dir, FrontMatterFiles.TOC_YAML);
    if (!fs.existsSync(tocPath)) return [];

    let tocDoc;
    try {
        tocDoc = TocYamlFileLoad(tocPath);
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(`❌ Ошибка загрузки toc.yaml в ${dir}\n   ${msg}`);
        return [];
    }

    const items = tocDoc?.items || [];
    const warnings = [];
    let lastIndex = 0;

    for (const item of items) {
        // @ts-ignore
        const href = item?.[FrontMatterToc.ITEMS_HREF] || '';
        if (!href) continue;

        // ⬇⬇⬇ защита: только дети текущей папки, никаких ../ и абсолютных путей
        if (
            href.includes('..') ||
            path.isAbsolute(href) ||
            href.startsWith('/') ||
            href.startsWith('\\')
        ) {
            console.log(`   skip non-child ref: ${href}`);
            continue;
        }

        const folderName = href.split('/')[0];
        if (!folderName) continue;

        const sectionPath = path.resolve(dir, folderName);
        if (path.dirname(sectionPath) !== absDir) {
            console.log(`   skip out-of-dir: ${sectionPath}`);
            continue;
        }

        const indexMdPath = path.join(sectionPath, FrontMatterFiles.INDEX_MD);
        if (!fs.existsSync(indexMdPath)) continue;

        const content = fs.readFileSync(indexMdPath, 'utf8');
        const metadata = getSectionMetadata(content);

        checkMissingSectionType(metadata, sectionPath, warnings);
        checkTitleHasPrefix(metadata, sectionPath, warnings);

        const sectionTypeObj = resolveSectionType(metadata.sectionType);
        const isIndexed = FrontMatterSectionTypesIndexed2.includes(sectionTypeObj.name);
        const pureTitle = metadata.pureTitle || folderName;
        const currentIndex = String(metadata.sectionIndex || '').trim();

        let effectivePath = sectionPath;
        let cascadePrefix;

        if (isIndexed) {
            const lastSeg = getLastSegment(currentIndex);
            let newIndex;

            if (opts.compact) {
                // Сжатие: всегда строго последовательно, гэпы не сохраняются
                newIndex = formatIndex(parentPrefix, lastIndex + 1);
            } else if (!currentIndex) {
                newIndex = formatIndex(parentPrefix, lastIndex + 1);
            } else if (!hasPrefix(currentIndex, parentPrefix)) {
                warnings.push({
                    type: 'brokenPrefix',
                    message:
                        `Индекс "${currentIndex}" не соответствует префиксу "${parentPrefix}" ` +
                        `(${path.basename(sectionPath)})`,
                    sectionPath,
                });
                newIndex = opts.fixBrokenIndices
                    ? formatIndex(parentPrefix, lastIndex + 1)
                    : currentIndex;
            } else if (lastSeg !== null && lastSeg <= lastIndex) {
                newIndex = formatIndex(parentPrefix, lastIndex + 1);
            } else {
                newIndex = currentIndex;
            }

            if (newIndex !== currentIndex) {
                effectivePath = applyIndex(dir, sectionPath, pureTitle, sectionTypeObj, newIndex);
                console.log(`   bumped ${currentIndex || '∅'} → ${newIndex}  ${path.basename(effectivePath)}`);
            }

            lastIndex = getLastSegment(newIndex) ?? lastIndex + 1;
            cascadePrefix = newIndex;
        } else {
            // неиндексируемый (Page и т.п.)
            const ownIndex = currentIndex || deriveIndexFromTitle(pureTitle) || '';

            // Page с derived index участвует в нумерации братьев:
            // если её индекс укладывается в последовательность — lastIndex растёт,
            // если конфликтует — warning (folder не переименовываем, юзер разберётся).
            if (ownIndex) {
                const lastSeg = getLastSegment(ownIndex);
                if (lastSeg !== null) {
                    if (lastSeg <= lastIndex) {
                        warnings.push({
                            type: 'pageIndexConflict',
                            message:
                                `Page "${pureTitle}" имеет индекс "${ownIndex}", но на этом уровне ` +
                                `уже есть индексы ≥ ${lastIndex}`,
                            sectionPath,
                        });
                    } else {
                        lastIndex = lastSeg;
                    }
                }
            }

            if (opts.pageCascade === 'skip') {
                cascadePrefix = null;
            } else if (opts.pageCascade === 'inherit') {
                cascadePrefix = parentPrefix;
            } else {
                cascadePrefix = ownIndex;
            }
            console.log(`   no index: ${folderName} (own="${ownIndex}", prefix="${cascadePrefix ?? '∅'}")`);
        }

        if (cascadePrefix !== null) {
            const childWarnings = _reindexDir(effectivePath, cascadePrefix, opts, visited);
            warnings.push(...childWarnings);
        }
    }

    if (opts.sortOrder !== 'none') {
        try {
            sortTocItems(dir, opts.sortOrder, opts.sortKind);
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            console.error(`❌ Ошибка сортировки toc.yaml в ${dir}: ${msg}`);
        }
    }

    return warnings;
}

/**
 * Переименовывает папку + обновляет md/yaml/toc + href/name в родительском toc.
 * @param {string} parentDir
 * @param {string} sectionPath
 * @param {string} pureTitle
 * @param {import('../model/section.model').SectionTypeOption} sectionTypeObj
 * @param {string} newIndex
 * @returns {string} актуальный путь (может отличаться от целевого при конфликте имён)
 */
function applyIndex(parentDir, sectionPath, pureTitle, sectionTypeObj, newIndex) {
    const oldFolderName = path.basename(sectionPath);
    const newFolderName = TEMPLATE_FOLDER_NAME(sectionTypeObj, pureTitle, newIndex);
    const composedTitle = composeFullTitle(newIndex, sectionTypeObj, pureTitle);

    if (newFolderName !== oldFolderName) {
        const newPath = path.join(parentDir, newFolderName);
        if (fs.existsSync(newPath)) {
            console.warn(`⚠️  Конфликт имён: ${newFolderName} уже существует — папка не переименована`);
        } else {
            // Обновляем name + href в родительском toc ДО rename
            TocYamlEntryUpdateOrAppend(
                parentDir, oldFolderName, composedTitle, newFolderName,
                sectionTypeObj.value, newIndex,
            );
        }
    }

    const actualName = DiplodocSectionPatch(sectionPath, pureTitle, sectionTypeObj, newIndex);

    // DiplodocSectionPatch не обновляет md при совпадении имён — дублируем явно
    if (actualName === oldFolderName) {
        IndexMdUpsert(sectionPath, pureTitle, sectionTypeObj.name, sectionTypeObj.value, newIndex);
    }

    return path.join(parentDir, actualName);
}

// --- helpers -------------------------------------------------------------

/**
 * @param {string} index
 */
function getLastSegment(index) {
    if (!index) return null;
    const parts = String(index).split('.');
    const last = parseInt(parts[parts.length - 1], 10);
    return isNaN(last) ? null : last;
}

/**
 * @param {string} parentPrefix
 * @param {number} num
 */
function formatIndex(parentPrefix, num) {
    return parentPrefix ? `${parentPrefix}.${num}` : `${num}`;
}

/**
 * @param {string} index
 * @param {string} parentPrefix
 */
function hasPrefix(index, parentPrefix) {
    if (!parentPrefix) return true;           // root: любой индекс валиден
    if (!index) return false;
    return index === parentPrefix || index.startsWith(parentPrefix + '.');
}

/**
 * @param {string | undefined} name
 */
function resolveSectionType(name) {
    const list = sectionTypes();
    const found = list.find(st => st.name === name);
    if (found) return found;
    return { name: 'Page', label: 'Статья', value: '', description: '' };
}

/**
 * @param {SectionInfo} metadata
 * @param {string} sectionPath
 * @param {{ type: string; message: string; sectionPath: any; }[]} warnings
 */
function checkMissingSectionType(metadata, sectionPath, warnings) {
    if (!metadata.sectionType || metadata.sectionType.trim() === '') {
        warnings.push({
            type: 'missingSectionType',
            message: `Присвойте тип для раздела "${path.basename(sectionPath)}"`,
            sectionPath,
        });
    }
}

/**
 * @param {SectionInfo} metadata
 * @param {string} sectionPath
 * @param {{ type: string; message: string; sectionPath: any; }[]} warnings
 */
function checkTitleHasPrefix(metadata, sectionPath, warnings) {
    if (metadata.pureTitle) return;
    const title = metadata.title || '';
    if (!title) return;
    for (const prefix of ['Часть', 'Раздел', 'Глава']) {
        if (title.startsWith(prefix + ' ') || title.startsWith(prefix + '.')) {
            warnings.push({
                type: 'titleHasPrefix',
                message: `Переименуйте статью "${title}"`,
                sectionPath,
            });
            break;
        }
    }
}

module.exports = { reindexDirectory };