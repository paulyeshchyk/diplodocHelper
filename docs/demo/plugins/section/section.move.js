// src/plugins/section/section.move.js

// @ts-nocheck
'use strict';

const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection, getLanguageRoot } = require('../utils/path.directory.js');
const {
    TocYamlEntryRemove,
    TocYamlEntryInsertAtPosition,
    TocYamlEntryMoveWithinSameFile,
} = require('../utils/yaml.toc.entry.js');
const { updateLinksAfterRename } = require('../../commands/diplodoc-helper.links.md.js');
const { selectTargetDirectory } = require('../../commands/vscode.quickpick.mdhierarchy.js');
const { selectInsertPosition } = require('../../commands/vscode.quickpick.mdanchor.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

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
        throw new Error('section.move: uri is required');
    }

    const sourcePath = uri.fsPath;

    if (!isDiplodocSection(sourcePath)) {
        throw new Error(translate(nls_ts.plugin.section.move.error.incorrectSection));
    }

    const sourceName = path.basename(sourcePath);
    const targetDir = await selectTargetDirectory(sourcePath);
    if (!targetDir) {
        return;
    }

    const position = await selectInsertPosition(targetDir, sourceName);
    if (!position) {
        return;
    }

    const success = await performMove(sourcePath, targetDir, position, ui);
    if (success) {
        ui.info(translate(nls_ts.plugin.section.move.info.success, sourceName));
    }
}

/**
 * @param {string} sourcePath
 * @param {string} targetDir
 * @param {{ position: string, afterName?: string }} position
 * @param {{ info: Function, warn: Function }} ui
 */
async function performMove(sourcePath, targetDir, position, ui) {
    const sourceName = path.basename(sourcePath);
    const targetPath = path.join(targetDir, sourceName);
    const oldParentDir = path.dirname(sourcePath);
    const newParentDir = targetDir;
    const isSameParent = oldParentDir === newParentDir;

    if (isSameParent && position.position === 'after' && position.afterName === sourceName) {
        ui.warn(translate(nls_ts.plugin.section.move.warning.samePosition, sourceName));
        console.log(
            `[Move] Операция отменена: попытка переместить "${sourceName}" после самого себя.`
        );
        return false;
    }

    if (!isSameParent && targetPath.startsWith(sourcePath + path.sep)) {
        throw new Error(translate(nls_ts.plugin.section.move.error.recursive));
    }

    if (!isSameParent && fs.existsSync(targetPath)) {
        throw new Error(translate(nls_ts.plugin.section.move.error.sectionexists, sourceName));
    }

    try {
        if (!isSameParent) {
            TocYamlEntryRemove(oldParentDir, sourceName);
            fs.renameSync(sourcePath, targetPath);
            const projectRoot = getLanguageRoot(targetPath);
            await updateLinksAfterRename(sourcePath, targetPath, projectRoot, '**удалено**');
            const composedTitle = await getComposedTitle(targetPath);
            TocYamlEntryInsertAtPosition(newParentDir, composedTitle, sourceName, position);
            console.log(`[Move] Раздел перенесен в другую папку: ${sourceName} -> ${newParentDir}`);
        } else {
            console.log(`[Move] Изменение позиции внутри одного родителя для: ${sourceName}`);
            const composedTitle = await getComposedTitle(sourcePath);
            TocYamlEntryMoveWithinSameFile(newParentDir, composedTitle, sourceName, position);
        }
        return true;
    } catch (err) {
        const msg = err instanceof Error ? err.message : `${err}`;
        throw new Error(translate(nls_ts.plugin.section.move.error.critical, msg));
    }
}

/**
 * @param {string} sectionPath
 */
async function getComposedTitle(sectionPath) {
    const indexPath = path.join(sectionPath, 'index.md');
    if (!fs.existsSync(indexPath)) {
        return path.basename(sectionPath);
    }
    const content = fs.readFileSync(indexPath, 'utf8');
    const titleMatch = content.match(/title:\s*(.+)/);
    return titleMatch ? titleMatch[1].trim() : path.basename(sectionPath);
}

module.exports = { run };