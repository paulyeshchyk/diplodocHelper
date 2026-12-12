// src/plugins/reindexer/reindexer.directories.js
'use strict';

const fs = require('fs');
const path = require('path');

const {
    FrontMatterFiles,
    FrontMatterToc,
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
const { extractOwnTail } = require('../utils/position.algorithm');
const { loadReindexConfig, resolveRule } = require('./reindex.config');

/** @import {SectionInfo} from  '../model/section.model'*/
/** @import {SectionTypeOption} from  '../model/section.model'*/

/** @typedef {{ type:string, message:string, sectionPath:string }} ReindexWarning */
const { setSectionIndex } = require('../linter/linter.section-index.js');

/**
 * @typedef {Object} ReindexOptions
 * @property {'ascending'|'descending'|'none'} [sortOrder]
 * @property {'nonIndexedTop'|'nonIndexedBottom'} [sortKind]
 * @property {boolean} [fixBrokenIndices]
 * @property {boolean} [compact]
 * @property {string} [configPath]
 * @property {{ folderPath: string, typeName:string, newIndex: string | number }} [moveContext]
 */

/**
 * @typedef {Object} ReindexContext
 * @property {string} oldParentPrefix
 * @property {string} newParentPrefix
 * @property {Map<string, number>} globalCounters
 * @property {Map<string, number>} partCounters
 */

/**
 * @param {string} rootDir
 * @param {ReindexOptions} [options]
 * @returns {ReindexWarning[]}
 */
function reindexDirectory(rootDir, options) {
    const { config, source } = loadReindexConfig(rootDir, options?.configPath);
    if (source !== 'default') console.log(`   config: ${source}`);

    const opts = {
        sortOrder: options?.sortOrder ?? 'ascending',
        sortKind: options?.sortKind ?? 'nonIndexedBottom',
        fixBrokenIndices: options?.fixBrokenIndices ?? false,
        compact: options?.compact ?? false,
        config,
        moveContext: options?.moveContext ?? null,   // { folderPath, typeName, newIndex }
    };

    const ctx = {
        oldParentPrefix: '', newParentPrefix: '',
        globalCounters: new Map(), partCounters: new Map()
    };
    return _reindexDir(path.resolve(rootDir), ctx, opts, new Set());
}

const TRASH_RE = /\.diplodoc-trash-\d{4}-\d{2}-\d{2}T/;

/**
 * @param {string} dir
 */
function cleanupTrash(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
        const full = path.join(dir, e.name);
        if (TRASH_RE.test(e.name)) {
            try {
                fs.rmSync(full, { recursive: true, force: true });
                console.log(`   cleanup trash: ${e.name}`);
            } catch (err) {
                console.warn(`   trash locked: ${e.name}`);
            }
            continue;
        }
        if (e.isDirectory() && !e.name.startsWith('.')) {
            cleanupTrash(full);
        }
    }
}

/**
 * @param {string} dir
 * @param {ReindexContext} ctx
 * @param {any} opts
 * @param {Set<string>} visited
 * @returns {ReindexWarning[]}
 */
function _reindexDir(dir, ctx, opts, visited) {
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
    /** @type {ReindexWarning[]} */
    const warnings = [];

    for (const item of items) {
        // @ts-ignore
        const href = item?.[FrontMatterToc.ITEMS_HREF] || '';
        if (!href) continue;
        if (href.includes('..') || path.isAbsolute(href) || /^[\\/]/.test(href)) {
            console.log(`   skip non-child ref: ${href}`);
            continue;
        }

        if (href.includes('.diplodoc-trash-')) {
            console.log(`   skip trash: ${href}`);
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

        // --- warning'и по данным ---
        if (!metadata.sectionType || !String(metadata.sectionType).trim()) {
            if (opts.config.reindex.missingSectionType === 'warn') {
                warnings.push({
                    type: 'missingSectionType',
                    message: `Присвойте тип для раздела "${path.basename(sectionPath)}"`,
                    sectionPath,
                });
            }
            // (a) — сохраняем как есть, рекурсию продолжаем
            _descend(sectionPath, metadata, ctx, metadata.sectionIndex || '', opts, visited, warnings);
            continue;
        }
        checkTitleHasPrefix(metadata, sectionPath, warnings);

        const sectionTypeObj = resolveSectionType(metadata.sectionType);
        const pureTitle = metadata.pureTitle || folderName;
        const currentIndex = String(metadata.sectionIndex || '').trim();
        const rule = resolveRule(opts.config, sectionTypeObj.name);

        // --- выбор newIndex ---
        let newIndex = '';
        if (rule.indexMode === 'none') {
            newIndex = currentIndex;
        } else if (rule.indexMode === 'sequential') {
            newIndex = pickSequential(currentIndex, sectionTypeObj.name, rule, ctx, opts, warnings, sectionPath, pureTitle);
        } else if (rule.indexMode === 'prefixed') {
            newIndex = pickPrefixed(currentIndex, ctx, opts, warnings, sectionPath, pureTitle);
        }

        // --- применение ---
        let effectivePath = sectionPath;
        if (newIndex !== currentIndex) {
            effectivePath = applyIndex(dir, sectionPath, pureTitle, sectionTypeObj, newIndex);
            console.log(`   ${sectionTypeObj.name}: "${currentIndex || '∅'}" → "${newIndex}"  ${path.basename(effectivePath)}`);
        }

        // --- рекурсия ---
        const resetPartCounters = sectionTypeObj.name === 'Part';
        _descend(effectivePath, metadata, ctx, newIndex, opts, visited, warnings, resetPartCounters);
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
 * @param {string} sectionPath
 * @param {any} metadata
 * @param {ReindexContext} ctx
 * @param {string} newIndex
 * @param {any} opts
 * @param {Set<string>} visited
 * @param {ReindexWarning[]} warnings
 * @param {boolean} [resetPartCounters]
 */
function _descend(sectionPath, metadata, ctx, newIndex, opts, visited, warnings, resetPartCounters = false) {
    /** @type {ReindexContext} */
    const childCtx = {
        oldParentPrefix: String(metadata.sectionIndex || '').trim(),
        newParentPrefix: newIndex,
        globalCounters: ctx.globalCounters,
        partCounters: resetPartCounters ? new Map() : ctx.partCounters,
    };
    const child = _reindexDir(sectionPath, childCtx, opts, visited);
    warnings.push(...child);
}

// ---------------------------------------------------------------------------
// index modes
// ---------------------------------------------------------------------------

/**
 * @param {string} currentIndex
 * @param {string} typeName
 * @param {import('./reindex.config').SectionTypeRule} rule
 * @param {ReindexContext} ctx
 * @param {any} opts
 * @param {ReindexWarning[]} warnings
 * @param {string} sectionPath
 * @param {string} pureTitle
 * @returns {string}
 */
function pickSequential(currentIndex, typeName, rule, ctx, opts, warnings, sectionPath, pureTitle) {
    const store =
        rule.scope === 'document' ? ctx.globalCounters
            : rule.scope === 'part' ? ctx.partCounters
                : ctx.globalCounters;
    let lastUsed = store.get(typeName) ?? 0;

    // ─── 1. moved ───
    if (opts.moveContext) {
        const moved = path.resolve(opts.moveContext.folderPath);
        const thisOne = path.resolve(sectionPath);

        if (moved === thisOne) {
            const newIdx = String(opts.moveContext.newIndex ?? currentIndex).trim();
            const num = parseInt(newIdx, 10);
            if (Number.isFinite(num)) store.set(typeName, num);
            return newIdx;
        }

        // ─── 2. shift-on-insert для того же типа ───
        if (opts.moveContext.typeName === typeName) {
            const movedNum = parseInt(opts.moveContext.newIndex, 10);
            if (Number.isFinite(movedNum)) {
                if (lastUsed < movedNum) {
                    store.set(typeName, movedNum);
                    lastUsed = movedNum;
                }
                const n = parseInt(currentIndex, 10);
                if (Number.isFinite(n)) {
                    if (n >= movedNum) {
                        const next = lastUsed + 1;
                        store.set(typeName, next);
                        return String(next);
                    }
                    if (n > lastUsed) store.set(typeName, n);
                    return currentIndex;
                }
            }
        }
    }

    // ─── 3. обычная логика (compact, missing, bump) ───
    if (!currentIndex) {
        if (rule.indexRequired && !opts.compact) {
            warnings.push({
                type: 'missingIndex',
                message: `У "${pureTitle}" отсутствует sectionIndex (${typeName})`,
                sectionPath,
            });
        }
        const n = lastUsed + 1;
        store.set(typeName, n);
        return String(n);
    }

    if (!/^\d+$/.test(currentIndex)) {
        const intPart = parseInt(currentIndex, 10);
        if (Number.isFinite(intPart) && intPart > lastUsed) store.set(typeName, intPart);
        return currentIndex;
    }

    const n = parseInt(currentIndex, 10);
    if (opts.compact) {
        const next = lastUsed + 1;
        store.set(typeName, next);
        return String(next);
    }
    if (n > lastUsed) {
        store.set(typeName, n);
        return currentIndex;
    }
    const next = lastUsed + 1;
    store.set(typeName, next);
    return String(next);
}

/**
 * @param {string} currentIndex
 * @param {ReindexContext} ctx
 * @param {any} opts
 * @param {ReindexWarning[]} warnings
 * @param {string} sectionPath
 * @param {string} pureTitle
 * @returns {string}
 */
function pickPrefixed(currentIndex, ctx, opts, warnings, sectionPath, pureTitle) {
    if (!currentIndex) return '';   // пусто — не трогаем

    const tail = extractOwnTail(currentIndex, ctx.oldParentPrefix);

    if (tail === '') return ctx.newParentPrefix;                        // Page = родитель
    if (tail !== null && tail !== '') {                                  // Page = родитель.tail
        return ctx.newParentPrefix ? `${ctx.newParentPrefix}.${tail}` : tail;
    }

    // foreign prefix
    warnings.push({
        type: 'foreignPrefix',
        message:
            `"${pureTitle}": префикс "${currentIndex}" не соответствует родителю ` +
            `"${ctx.oldParentPrefix || '∅'}"`,
        sectionPath,
    });
    if (opts.fixBrokenIndices && ctx.newParentPrefix) {
        const parts = currentIndex.split('.');
        const lastSeg = parts[parts.length - 1];
        return `${ctx.newParentPrefix}.${lastSeg}`;
    }
    return currentIndex;
}

// ---------------------------------------------------------------------------
// apply / helpers
// ---------------------------------------------------------------------------

/**
 * @param {string} parentDir
 * @param {string} sectionPath
 * @param {string} pureTitle
 * @param {SectionTypeOption} sectionTypeObj
 * @param {string | undefined} newIndex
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
            TocYamlEntryUpdateOrAppend(
                parentDir, oldFolderName, composedTitle, newFolderName,
                sectionTypeObj.value, newIndex,
            );
        }
    }

    const actualName = DiplodocSectionPatch(sectionPath, pureTitle, sectionTypeObj, newIndex);

    // ── надёжная запись sectionIndex в md: IndexMdUpsert внутри DiplodocSectionPatch
    //    для неиндексируемых типов (Page) поле НЕ обновляет, поэтому пишем явно ──
    const mdPath = path.join(parentDir, actualName, 'index.md');
    if (fs.existsSync(mdPath)) {
        try {
            const content = fs.readFileSync(mdPath, 'utf8');
            const updated = setSectionIndex(content, newIndex);
            if (updated !== null && updated !== content) {
                fs.writeFileSync(mdPath, updated, 'utf8');
            }
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            console.warn(`⚠️  Не удалось записать sectionIndex в ${mdPath}: ${msg}`);
        }
    }

    return path.join(parentDir, actualName);
}

/**
 * @param {string} name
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