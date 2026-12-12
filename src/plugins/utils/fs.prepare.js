// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');

/**
 * Дешёвый preflight: проверка прав (read/write) по всему дереву.
 * Локи НЕ проверяются — на Windows надёжно нельзя.
 * @param {string} rootPath
 * @returns {{path:string, reason:string}[]}
 */
function preflightPermissions(rootPath) {
    const issues = [];
    if (!fs.existsSync(rootPath)) return issues;

    const stack = [rootPath];
    while (stack.length) {
        const dir = stack.pop();
        try {
            fs.accessSync(dir, fs.constants.W_OK | fs.constants.R_OK);
        } catch (e) {
            issues.push({ path: dir, reason: e.code || String(e) });
            continue;
        }
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch (e) {
            issues.push({ path: dir, reason: e.code || String(e) });
            continue;
        }
        for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                stack.push(full);
                continue;
            }
            // удаление файла требует W_OK на родителе, чтения — на файле
            try {
                fs.accessSync(dir, fs.constants.W_OK);
            } catch (e) {
                issues.push({ path: full, reason: `parent not writable: ${e.code}` });
                continue;
            }
            try {
                fs.accessSync(full, fs.constants.R_OK);
            } catch (e) {
                issues.push({ path: full, reason: `not readable: ${e.code}` });
            }
        }
    }
    return issues;
}

/**
 * Атомарно переименовывает путь в «корзину».
 * @param {string} targetPath
 * @returns {string} путь корзины
 */
function renameToTrash(targetPath) {
    const name = path.basename(targetPath);
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const trashName = `${name}.diplodoc-trash-${ts}`;
    const trashPath = path.join(path.dirname(targetPath), trashName);
    fs.renameSync(targetPath, trashPath);
    return trashPath;
}

module.exports = { preflightPermissions, renameToTrash };