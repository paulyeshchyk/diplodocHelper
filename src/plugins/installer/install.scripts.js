// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const installerConfig = require('./installer.config.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @param {string} src
 * @param {string} dest
 * @param {any[]} ignorePatterns
 */
function copyRecursiveSync(src, dest, ignorePatterns) {
    if (!src || !dest) {
        throw new Error(`Некорректные пути для копирования: src=${src}, dest=${dest}`);
    }
    const exists = fs.existsSync(src);
    const stats = fs.statSync(src);
    const isDirectory = exists && stats.isDirectory();

    if (isDirectory) {
        fs.mkdirSync(dest, { recursive: true });
        fs.readdirSync(src).forEach(childItemName => {
            const childPath = path.join(src, childItemName);
            if (ignorePatterns && ignorePatterns.some(pattern => childItemName.includes(pattern))) {
                return;
            }
            copyRecursiveSync(childPath, path.join(dest, childItemName), ignorePatterns);
        });
    } else {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
    }
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const targetDir = options.targetDir;

    if (!targetDir) {
        throw new Error('install.scripts: targetDir is required');
    }

    const extensionPath = options.extensionPath;
    if (!extensionPath) {
        throw new Error('install.scripts: extensionPath is required');
    }

    let copiedCount = 0;
    for (const item of installerConfig.items) {
        if (!item.src || !item.dest) continue;
        const srcPath = path.join(extensionPath, item.src);
        const destPath = path.join(targetDir, item.dest);

        if (!fs.existsSync(srcPath)) continue;

        copyRecursiveSync(srcPath, destPath, installerConfig.ignorePatterns);
        copiedCount++;
    }

    ui.info(`✅ Скрипты успешно установлены в: ${targetDir} (скопировано элементов: ${copiedCount})`);
    return { success: true, copiedCount, targetDir };
}

module.exports = { run };