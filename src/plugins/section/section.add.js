// src/plugins/section/section.add.js

// @ts-nocheck

'use strict';

const { nls_ts, translate } = require('../../nls_ts.js');
const { calculateNextIndex } = require('../reindexer/reindexer.md.js');
const { FrontMatterSectionTypesIndexed2 } = require('../model/frontmatter.model.js');
const { composeFullTitle } = require('../utils/frontmatter.section.title.js');
const {
    ShowSectionNameSelector,
    ShowSectionTypeSelector,
    promptSectionIndex,
} = require('../../commands/vscode.prompts.js');
const { isDiplodocSection, isLanguageRoot } = require('../utils/path.directory.js');
const { createSectionFolder } = require('../utils/diplodoc.flow.js');
const {
    IndexYamlFileCreate,
    TocYamlFileCreate,
    IndexMdFileCreate,
    TocYamlEntryPatchItems,
} = require('../utils/yaml.base.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

const { deriveIndexFromTitle } = require('../linter/linter.section-index.js');
const { TocYamlEntryInsertByIndex } = require('../utils/yaml.toc.entry');
const { reindexDirectory } = require('../reindexer/reindexer.directories.js');

/**
 * Создание раздела.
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
        throw new Error('section.add: uri is required');
    }

    const targetDir = uri.fsPath;

    if (!isDiplodocSection(targetDir) && !isLanguageRoot(targetDir)) {
        throw new Error(translate(nls_ts.plugin.section.create.error.incorrectSection));
    }

    const sectionType = await ShowSectionTypeSelector();
    if (!sectionType) {
        return;
    }

    const userSectionName = await ShowSectionNameSelector();
    if (!userSectionName) {
        return;
    }

    const hasIndex = FrontMatterSectionTypesIndexed2.includes(sectionType.name);
    const sectionIndexCalculated = calculateNextIndex(targetDir);
    const sectionIndex = hasIndex ? await promptSectionIndex(sectionIndexCalculated) : '';

    // magic: для неиндексируемых типов, но с числовым префиксом в названии,
    // пишем sectionIndex ТОЛЬКО в index.md (frontmatter), не трогая yaml/toc
    const mdSectionIndex = hasIndex
        ? sectionIndex
        : (deriveIndexFromTitle(userSectionName) || sectionIndex);

    /** @import {CreateFolderResult} from '../utils/path.directory.js' */
    /** @type {CreateFolderResult?} */
    const folderResult = createSectionFolder(
        targetDir,
        sectionType,
        userSectionName,
        sectionIndex,
        (message) => {
            throw new Error(message);
        }
    );
    if (!folderResult) {
        return;
    }

    const fullTitle = composeFullTitle(sectionIndex, sectionType, userSectionName);

    try {
        IndexMdFileCreate(
            folderResult.folderPath,
            userSectionName,
            sectionType.name,
            sectionType.value,
            mdSectionIndex          // ← патчим только здесь
        );

        IndexYamlFileCreate(
            folderResult.folderPath,
            userSectionName,
            sectionType.name,
            sectionType.value,
            sectionIndex
        );

        TocYamlFileCreate(
            folderResult.folderPath,
            userSectionName,
            sectionType.value,
            sectionIndex
        );

        const targetIndex = hasIndex
            ? sectionIndex
            : (deriveIndexFromTitle(userSectionName) || '');
        const insertResult = TocYamlEntryInsertByIndex(
            targetDir,
            fullTitle,
            folderResult.folderName,
            targetIndex,
        );
        if (insertResult.reason === 'invalid') {
            ui.warn(insertResult.warning);
        }

        // переиндексация: раздвигает соседей с конфликтующим/меньшим индексом
        const reindexWarnings = reindexDirectory(targetDir, {
            sortOrder: 'ascending',
            sortKind: 'nonIndexedBottom',
            pageCascade: 'own',
            fixBrokenIndices: false,
        });
        for (const w of reindexWarnings) {
            ui.warn(w.message);
        }

        ui.info(
            translate(nls_ts.plugin.section.create.info.success, fullTitle, sectionType.label)
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(translate(nls_ts.plugin.section.create.error.critical, msg));
    }
}

module.exports = { run };