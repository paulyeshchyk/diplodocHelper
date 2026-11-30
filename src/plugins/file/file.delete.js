// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { updateLinksAfterDelete } = require('../../commands/diplodoc-helper.links.md.js');
const { buildMdFileReferences } = require('../../commands/diplodoc-helper.file.md.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;
    const stubText = options.stubText || '**удалено**';

    if (!uri || !uri.fsPath) {
        throw new Error('file.delete: uri is required');
    }

    const deletedPath = uri.fsPath;
    const targetName = path.basename(deletedPath);
    const projectRoot = getLanguageRoot(deletedPath);
    const isDirectory = fs.statSync(deletedPath).isDirectory();

    // 1. Поиск ссылок
    const references = await buildMdFileReferences(deletedPath, projectRoot);

    // 2. Обновление ссылок и удаление
    await updateLinksAfterDelete(references, deletedPath, projectRoot, stubText);

    ui.info(isDirectory
        ? `Папка "${targetName}" успешно удалена.`
        : `Файл "${targetName}" успешно удалён.`
    );

    return { success: true, referencesCount: references.length };
}

module.exports = { run };