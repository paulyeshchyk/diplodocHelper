// src/plugins/section/section.rename.js

// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { promptSection } = require('../../commands/vscode.prompts.js');
const { isDiplodocSection, getLanguageRoot } = require('../utils/path.directory.js');
const { DiplodocSectionRefresh, DiplodocSectionPatch } = require('../utils/diplodoc.flow.js');
const {
    IndexMdEntryReadIndex,
    IndexMdEntryReadTitle,
    IndexMdEntryReadSectionType,
} = require('../utils/md.index.entry.js');
const { sortTocItems } = require('../utils/yaml.toc.sort.js');
const { TocYamlEntryUpdateOrAppend } = require('../utils/yaml.toc.entry.js');
const {
    composeFullTitle,
    isIndexedSectionType,
    composeFolderName,
} = require('../utils/frontmatter.section.title.js');
const { updateLinksAfterRename } = require('../../commands/diplodoc-helper.links.md.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

const { TocYamlEntryMoveByIndex } = require('../utils/yaml.toc.entry.js')

const { deriveIndexFromTitle, setSectionIndex } = require('../linter/linter.section-index.js');
const { reindexDirectory } = require('../reindexer/reindexer.directories.js');

/**
 * @param {Record<string, unknown>} opts
 * @param {{ fsPath: string }} [opts.uri]
 * @param {'console'|'vscode'|'both'} [opts.uiMode]
 * @param {{ info?: (m: string) => void, warn?: (m: string) => void }} [opts.ui]
 */
async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('section.rename: uri is required');
    }

    const oldFolderPath = uri.fsPath;
    const oldFolderName = path.basename(oldFolderPath);
    const parentDir = path.dirname(oldFolderPath);

    if (!isDiplodocSection(oldFolderPath)) {
        throw new Error(translate(nls_ts.plugin.section.rename.error.isnotsection));
    }

    const currentIndex = IndexMdEntryReadIndex(oldFolderPath);
    const currentPureTitle = IndexMdEntryReadTitle(oldFolderPath);
    const currentSectionType = IndexMdEntryReadSectionType(oldFolderPath);

    const newSectionObject = await promptSection(currentPureTitle, currentIndex);
    if (!newSectionObject) {
        console.log(translate(nls_ts.plugin.section.rename.error.interrupted));
        return;
    }

    const newPureTitle = newSectionObject.newPureTitle;
    const newSectionTypeObj = newSectionObject.newSectionType;
    const isIndexed = isIndexedSectionType(newSectionTypeObj);

    let finalIndex = newSectionObject.userIndex?.trim() || '';
    if (!isIndexed) finalIndex = '';

    // эффективный индекс для позиционирования в toc
    const oldEffectiveIndex = String(currentIndex || '').trim()
        || deriveIndexFromTitle(currentPureTitle)
        || '';
    const newEffectiveIndex = isIndexed
        ? finalIndex
        : (deriveIndexFromTitle(newPureTitle) || '');
    const indexChanged = oldEffectiveIndex !== newEffectiveIndex;

    const mdSectionIndex = isIndexed
        ? finalIndex
        : (deriveIndexFromTitle(newPureTitle) || '');

    const fullTitle = composeFullTitle(finalIndex, newSectionTypeObj, newPureTitle);
    const newFolderName = composeFolderName(finalIndex, newSectionTypeObj, newPureTitle);
    const newFolderPath = path.join(parentDir, newFolderName);

    if (fs.existsSync(newFolderPath) && newFolderName !== oldFolderName) {
        throw new Error(translate(nls_ts.plugin.section.rename.error.folderexists, newFolderName));
    }

    console.log(
        `[Rename] isIndexed=${isIndexed} finalIndex=${JSON.stringify(finalIndex)} ` +
        `mdSectionIndex=${JSON.stringify(mdSectionIndex)} ` +
        `oldFolder=${oldFolderName} newFolder=${newFolderName}`
    );

    // --- утилита: безусловно привести sectionIndex в index.md к нужному значению ---
    const applyMdSectionIndex = (folderPath) => {
        const mdPath = path.join(folderPath, 'index.md');
        if (!fs.existsSync(mdPath)) {
            console.warn(`[Rename] index.md не найден: ${mdPath}`);
            return;
        }
        const content = fs.readFileSync(mdPath, 'utf8');
        const updated = setSectionIndex(content, mdSectionIndex);
        if (updated === null) {
            console.warn(`[Rename] setSectionIndex вернул null для ${mdPath} — frontmatter не распознан`);
            return;
        }
        if (updated !== content) {
            fs.writeFileSync(mdPath, updated, 'utf8');
            console.log(`[Rename] sectionIndex="${mdSectionIndex}" записан в ${mdPath}`);
        }
    };

    let finalFolderName = oldFolderName;

    try {
        if (indexChanged) {
            TocYamlEntryMoveByIndex(
                parentDir, oldFolderName, fullTitle, newFolderName, newEffectiveIndex,
            );
        } else {
            TocYamlEntryUpdateOrAppend(
                parentDir, oldFolderName, fullTitle, finalFolderName,
                newSectionTypeObj.value, finalIndex,
            );
        }

        if (newFolderName !== oldFolderName) {
            finalFolderName = DiplodocSectionPatch(
                oldFolderPath,
                newPureTitle,
                newSectionTypeObj,
                finalIndex
            );
            finalFolderName = path.basename(finalFolderName);
        } else {
            DiplodocSectionRefresh(
                oldFolderPath,
                newPureTitle,
                newSectionTypeObj.name,
                newSectionTypeObj.value,
                finalIndex
            );
        }

        // «магия» — всегда, для неиндексируемых типов с числовым префиксом
        if (!isIndexed && mdSectionIndex) {
            applyMdSectionIndex(path.join(parentDir, finalFolderName));
        }

        const projectRoot = getLanguageRoot(parentDir);
        const effectiveOldPath = oldFolderPath;
        const effectiveNewPath = path.join(parentDir, finalFolderName);
        await updateLinksAfterRename(effectiveOldPath, effectiveNewPath, projectRoot, '**удалено**');
        if (indexChanged) {
            const reindexWarnings = reindexDirectory(parentDir, {
                sortOrder: 'ascending',
                sortKind: 'nonIndexedBottom',
                pageCascade: 'own',
                fixBrokenIndices: false,
            });
            for (const w of reindexWarnings) ui.warn(w.message);
        }
        ui.info(
            translate(nls_ts.plugin.section.rename.info.success, oldFolderName, finalFolderName)
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[Rename] Критическая ошибка:', err);
        throw new Error(translate(nls_ts.plugin.section.rename.error.critical, msg));
    }
}

module.exports = { run };