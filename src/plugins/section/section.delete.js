// src/plugins/section/section.delete.js

// @ts-nocheck
'use strict';

const path = require('path');
const vscode = require('vscode');
const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection, getLanguageRoot } = require('../utils/path.directory.js');
const { TocYamlEntryRemove } = require('../utils/yaml.toc.entry.js');
const { updateLinksAfterDelete } = require('../../commands/diplodoc-helper.links.md.js');
const { findReferencesToMdSection } = require('../../commands/diplodoc-helper.file.md.js');
const { SectionDeleteMessageBuilder } = require('../../commands/vscode.message.builder.js');
const { resolveModuleUi } = require('../utils/module-ui.js');
const { reindexDirectoriesModule } = require('../../plugins/reindexer/reindexer.directories.module.ts');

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
        throw new Error('section.delete: uri is required');
    }

    const targetDir = uri.fsPath;
    const folderName = path.basename(targetDir);
    const parentDir = path.dirname(targetDir);

    if (!isDiplodocSection(targetDir)) {
        ui.warn(translate(nls_ts.plugin.section.delete.error.incorrectSection));
        return;
    }

    const projectRoot = getLanguageRoot(parentDir);

    let references = [];
    try {
        references = await findReferencesToMdSection(targetDir, projectRoot);
    } catch (err) {
        console.warn('Ошибка поиска ссылок:', err);
    }

    const message = new SectionDeleteMessageBuilder(folderName).build(references);
    const confirmLabel = translate(nls_ts.plugin.section.delete.confirmation.title);
    const compactLabel = translate(nls_ts.plugin.section.delete.confirmation.compact_title);

    const choice = await vscode.window.showWarningMessage(
        message, { modal: true }, confirmLabel, compactLabel,
    );
    if (choice !== confirmLabel && choice !== compactLabel) return;

    try {
        TocYamlEntryRemove(parentDir, folderName);
        await updateLinksAfterDelete(references, targetDir, projectRoot, '**удалено**');

        if (choice === compactLabel) {
            const impl = await reindexDirectoriesModule.load();
            await impl.run({
                rootDir: parentDir,
                uiMode: 'vscode',
                compact: true,
                sortOrder: 'none',
            });
        }

        ui.info(translate(nls_ts.plugin.section.delete.info.success, folderName));
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(translate(nls_ts.plugin.section.delete.error.critical, msg));
    }
}

module.exports = { run };