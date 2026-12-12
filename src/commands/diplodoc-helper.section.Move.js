// src/commands/diplodoc-helper.section.Move.js

'use strict';

const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

const { sectionMoveModule } = require('../plugins/section/section.move.module.ts');
const { selectTargetDirectory } = require('./vscode.quickpick.mdhierarchy.js');
const { selectInsertPosition } = require('./vscode.quickpick.mdanchor.js');
const { getSectionMetadata } = require('../plugins/utils/frontmatter.section.metadata');

/**
 * @param {{ fsPath: string }} uri
 */
async function ux_section_move(uri) {
    try {
        if (!uri || !uri.fsPath) return;

        const sourcePath = uri.fsPath;
        const sourceName = path.basename(sourcePath);
        const oldParentDir = path.dirname(sourcePath);

        // 1. Куда
        const targetDir = await selectTargetDirectory(sourcePath);
        if (!targetDir) return;

        // 2. Куда именно внутри
        const position = await selectInsertPosition(targetDir, sourceName);
        if (!position) return;

        // 3. Для cross-parent — новый индекс (дефолт = текущий)
        const isSameParent = oldParentDir === targetDir;
        let newIndex;
        if (!isSameParent) {
            const currentIndex = readCurrentIndex(sourcePath);
            const typeName = readCurrentType(sourcePath);
            newIndex = await promptNewIndex(currentIndex, typeName);
            if (newIndex === null) return;   // Esc = отмена
        }

        // 4. Выполнить через модуль
        const impl = await sectionMoveModule.load();
        await impl.run({
            uri,
            targetDir,
            position,
            newIndex,
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

/**
 * @param {string} sectionPath
 */
function readCurrentIndex(sectionPath) {
    const indexPath = path.join(sectionPath, 'index.md');
    if (!fs.existsSync(indexPath)) return '';
    try {
        const meta = getSectionMetadata(fs.readFileSync(indexPath, 'utf8'));
        return String(meta.sectionIndex || '').trim();
    } catch {
        return '';
    }
}

/**
 * @param {string} sectionPath
 */
function readCurrentType(sectionPath) {
    const indexPath = path.join(sectionPath, 'index.md');
    if (!fs.existsSync(indexPath)) return '';
    try {
        const meta = getSectionMetadata(fs.readFileSync(indexPath, 'utf8'));
        return String(meta.sectionType || '').trim();
    } catch {
        return '';
    }
}

/**
 * @param {string} currentIndex
 * @param {string} typeName
 */
async function promptNewIndex(currentIndex, typeName) {
    const label = currentIndex ? ` (Enter — оставить ${currentIndex})` : '';
    const v = await vscode.window.showInputBox({
        prompt: `Новый индекс для ${typeName || 'элемента'}${label}`,
        value: currentIndex || '',
        validateInput: input => {
            const s = String(input || '').trim();
            if (!s) return 'Индекс не может быть пустым';
            if (!/^\d+(\.\d+)*$/.test(s)) return 'Только цифры и точки';
            return null;
        },
    });
    return v === undefined ? null : v.trim();
}

module.exports = { ux_section_move };