// @ts-nocheck
'use strict';
const fs = require('fs');
const { isDiplodocSection } = require('../utils/path.directory.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('smart.delete: uri is required');
    }

    const targetPath = uri.fsPath;

    // Делегирование: если это раздел Diplodoc, удаляем как раздел, иначе как файл
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory() && isDiplodocSection(targetPath)) {
        const { run: sectionDeleteRun } = require('../section/section.delete.js');
        return await sectionDeleteRun(opts);
    } else {
        const { run: fileDeleteRun } = require('../file/file.delete.js');
        return await fileDeleteRun(opts);
    }
}

module.exports = { run };