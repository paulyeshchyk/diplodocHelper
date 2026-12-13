// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection, getLanguageRoot } = require('../utils/path.directory.js');
const {
    TocYamlEntryRemove,
    TocYamlEntryInsertAtPosition,
    TocYamlEntryMoveWithinSameFile,
} = require('../utils/yaml.toc.entry.js');
const { updateLinksAfterRename } = require('../../commands/diplodoc-helper.links.md.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const { getSectionMetadata } = require('../utils/frontmatter.section.metadata');
const { IndexMdUpsert } = require('../utils/md.index.file');
const { TEMPLATE_FOLDER_NAME } = require('../model/frontmatter.templates');
const { composeFullTitle } = require('../utils/frontmatter.section.title');
const { sectionTypes } = require('../model/section.model');

/**
 * @param {Record<string, unknown>} opts
 * @param {{ fsPath: string }} opts.uri
 * @param {string} opts.targetDir
 * @param {{ position: string, afterName?: string }} opts.position
 * @param {string} [opts.newIndex] — обязателен для cross-parent move
 * @param {'console'|'vscode'|'both'} [opts.uiMode]
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;
    const targetDir = options.targetDir;
    const position = options.position;
    const newIndex = options.newIndex;

    if (!uri || !uri.fsPath) {
        throw new Error('section.move: uri is required');
    }
    if (!targetDir || typeof targetDir !== 'string') {
        throw new Error('section.move: targetDir is required');
    }
    if (!position || typeof position !== 'object' || !position.position) {
        throw new Error('section.move: position is required');
    }

    const sourcePath = uri.fsPath;

    if (!isDiplodocSection(sourcePath)) {
        throw new Error(translate(nls_ts.plugin.section.move.error.incorrectSection));
    }

    const sourceName = path.basename(sourcePath);
    const success = await performMove(sourcePath, targetDir, position, newIndex, ui);
    if (success) {
        ui.info(translate(nls_ts.plugin.section.move.info.success, sourceName));
    }
}

/**
 * @param {string} sourcePath
 * @param {string} targetDir
 * @param {import('../utils/yaml.toc.entry.js').InsertTocPosition} position
 * @param {string|undefined} newIndex
 * @param {{ info: Function, warn: Function }} ui
 * @returns {Promise<boolean>}
 */
async function performMove(sourcePath, targetDir, position, newIndex, ui) {
    const sourceName = path.basename(sourcePath);
    const oldParentDir = path.dirname(sourcePath);
    const newParentDir = targetDir;
    const isSameParent = oldParentDir === newParentDir;

    // same-parent: попытка «после самого себя»
    if (isSameParent && position.position === 'after' && position.afterName === sourceName) {
        ui.warn(translate(nls_ts.plugin.section.move.warning.samePosition, sourceName));
        return false;
    }
    // запрет рекурсии
    if (!isSameParent && path.join(targetDir, sourceName).startsWith(sourcePath + path.sep)) {
        throw new Error(translate(nls_ts.plugin.section.move.error.recursive));
    }

    if (isSameParent) {
        const composedTitle = await getComposedTitle(sourcePath);
        TocYamlEntryMoveWithinSameFile(newParentDir, composedTitle, sourceName, position);
        return true;
    }
    // ─── cross-parent ───
    const content = fs.readFileSync(path.join(sourcePath, 'index.md'), 'utf8');
    const meta = getSectionMetadata(content);
    const oldIndex = String(meta.sectionIndex || '').trim();
    const pureTitle = meta.pureTitle || sourceName;
    const sectionTypeObj = resolveSectionType(meta.sectionType);

    const normalizedNewIndex = String(newIndex ?? '').trim();
    if (!normalizedNewIndex && oldIndex) {
        throw new Error('section.move: newIndex is required when moving indexed section');
    }

    const newFolderName = TEMPLATE_FOLDER_NAME(sectionTypeObj, pureTitle, normalizedNewIndex);
    const targetPath = path.join(newParentDir, newFolderName);

    if (fs.existsSync(targetPath)) {
        throw new Error(translate(nls_ts.plugin.section.move.error.sectionexists, newFolderName));
    }

    // ─── PRE-VALIDATE: до rename убедимся, что оба toc.yaml парсятся ───
    const involvedToc = [
        path.join(oldParentDir, 'toc.yaml'),
        path.join(newParentDir, 'toc.yaml'),
    ];
    for (const tocFile of involvedToc) {
        if (!fs.existsSync(tocFile)) continue;
        try {
            YAML.parse(fs.readFileSync(tocFile, 'utf8'));
        } catch (e) {
            throw new Error(
                `Файл ${tocFile} повреждён и не может быть прочитан.\n` +
                `Восстановите из git или исправьте вручную перед перемещением.\n` +
                `Детали: ${e instanceof Error ? e.message : String(e)}`
            );
        }
    }

    // ─── COMMIT: rename ───
    fs.renameSync(sourcePath, targetPath);

    // ─── toc + links + reindex; при ошибке — rollback rename ───
    try {
        if (normalizedNewIndex !== oldIndex) {
            try {
                IndexMdUpsert(
                    targetPath, pureTitle, sectionTypeObj.name,
                    sectionTypeObj.value, normalizedNewIndex,
                );
            } catch (e) {
                console.warn(`[Move] md не обновлён: ${e}`);
            }
        }

        const projectRoot = getLanguageRoot(targetPath);
        await updateLinksAfterRename(sourcePath, targetPath, projectRoot, '**удалено**');

        TocYamlEntryRemove(oldParentDir, sourceName);
        const composedTitle = composeFullTitle(normalizedNewIndex, sectionTypeObj, pureTitle);
        TocYamlEntryInsertAtPosition(newParentDir, composedTitle, newFolderName, position);

        try {
            const { reindexDirectory } = require('../reindexer/reindexer.directories');
            const ws = reindexDirectory(getLanguageRoot(newParentDir), {
                moveContext: {
                    folderPath: targetPath,
                    typeName: sectionTypeObj.name,
                    newIndex: normalizedNewIndex,
                },
                sortOrder: 'ascending',
                sortKind: 'nonIndexedBottom',
            });
            for (const w of ws) ui.warn(w.message);
        } catch (e) {
            console.warn(`[Move] reindex упал: ${e}`);
        }
    } catch (e) {
        // rollback: попытаться вернуть папку
        try {
            fs.renameSync(targetPath, sourcePath);
            console.warn(`[Move] rollback rename: ${e}`);
        } catch (rollbackErr) {
            console.error(
                `[Move] ROLLBACK FAILED: ${rollbackErr.message}\n` +
                `Исходная папка: ${sourcePath}\nТекущая: ${targetPath}\n` +
                `Ручное восстановление обязательно.`
            );
        }
        throw e;
    }

    return true;
}

/**
 * @param {string} sectionPath
 */
async function getComposedTitle(sectionPath) {
    const indexPath = path.join(sectionPath, 'index.md');
    if (!fs.existsSync(indexPath)) return path.basename(sectionPath);
    const content = fs.readFileSync(indexPath, 'utf8');
    const m = content.match(/title:\s*(.+)/);
    return m ? m[1].trim() : path.basename(sectionPath);
}

/**
 * @param {string | undefined} name
 */
function resolveSectionType(name) {
    const list = sectionTypes();
    const found = list.find(st => st.name === name);
    return found || { name: 'Page', label: 'Статья', value: '', description: '' };
}

module.exports = { run };