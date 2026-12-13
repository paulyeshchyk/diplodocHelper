// src/commands/diplodoc-helper.section.DragNDrop.js
'use strict';

const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

const { getSectionMetadata } = require('../plugins/utils/frontmatter.section.metadata');
const { getLanguageRoot } = require('../plugins/utils/path.directory');
const { TocYamlFileLoad } = require('../plugins/utils/yaml.toc.file');

/**
 * @typedef {{
 *   sourcePath: string,
 *   targetPath: string,
 *   position: 'inside'|'before'|'after',
 * }} DragNDropParams
 */

/**
 * @param {DragNDropParams} params
 */
async function ux_section_dragndrop(params) {
    if (!params || typeof params !== 'object') {
        vscode.window.showErrorMessage('dragNDropSection: не переданы параметры');
        return;
    }
    const { sourcePath, targetPath, position } = params;

    if (!sourcePath || !targetPath) {
        vscode.window.showErrorMessage('dragNDropSection: не указаны source/target');
        return;
    }
    if (!['inside', 'before', 'after'].includes(position)) {
        vscode.window.showErrorMessage(`dragNDropSection: неизвестная позиция "${position}"`);
        return;
    }

    const srcAbs = path.resolve(sourcePath);
    const tgtAbs = path.resolve(targetPath);
    if (srcAbs === tgtAbs) return;
    if (tgtAbs.startsWith(srcAbs + path.sep)) {
        vscode.window.showWarningMessage('Нельзя переместить раздел внутрь самого себя');
        return;
    }

    // cross-language запрещён (как в moveSection)
    const srcLang = getLanguageRoot(srcAbs);
    const tgtLang = getLanguageRoot(tgtAbs);
    if (path.resolve(srcLang) !== path.resolve(tgtLang)) {
        vscode.window.showWarningMessage('Перемещение между языками не поддерживается');
        return;
    }

    const indexMdPath = path.join(srcAbs, 'index.md');
    if (!fs.existsSync(indexMdPath)) {
        vscode.window.showWarningMessage('Исходный раздел не найден');
        return;
    }
    const meta = getSectionMetadata(fs.readFileSync(indexMdPath, 'utf8'));
    const currentIndex = String(meta.sectionIndex || '').trim();

    const resolved = resolveMovePosition(srcAbs, tgtAbs, position);
    if (!resolved) {
        vscode.window.showWarningMessage('Не удалось определить позицию вставки');
        return;
    }

    try {
        const { sectionMoveModule } = require('../plugins/section/section.move.module.ts');
        const impl = await sectionMoveModule.load();
        await impl.run({
            uri: { fsPath: srcAbs },
            targetDir: resolved.targetDir,
            position: resolved.position,
            newIndex: currentIndex,   // для drag-n-drop не спрашиваем
            uiMode: 'vscode',
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const stack = err instanceof Error ? err.stack : 'no stack';
        console.error('[dragNDrop] error:', err, stack);
        vscode.window.showErrorMessage(msg);
    }
}

/**
 * Конвертирует (target, position) из drag-n-drop в формат moveSection.
 * @param {string} sourcePath
 * @param {string} targetPath
 * @param {'inside'|'before'|'after'} position
 * @returns {{ targetDir: string, position: { position: string, afterName?: string } } | null}
 */
function resolveMovePosition(sourcePath, targetPath, position) {
    const targetName = path.basename(targetPath);

    if (position === 'inside') {
        // бросили «на ноду» → внутрь, в конец
        return {
            targetDir: targetPath,
            position: { position: 'end' },
        };
    }

    const parentDir = path.dirname(targetPath);

    if (position === 'after') {
        return {
            targetDir: parentDir,
            position: { position: 'after', afterName: targetName },
        };
    }

    // 'before' — перед target. Если target первый — 'start';
    // иначе — 'after' предыдущего sibling.
    const prev = findPreviousSibling(parentDir, targetName);
    if (prev === null) {
        return { targetDir: parentDir, position: { position: 'start' } };
    }
    return {
        targetDir: parentDir,
        position: { position: 'after', afterName: prev },
    };
}

/**
 * @param {string} parentDir
 * @param {string} folderName
 * @returns {string | null} имя предыдущего sibling или null, если target первый
 */
function findPreviousSibling(parentDir, folderName) {
    const tocPath = path.join(parentDir, 'toc.yaml');
    if (!fs.existsSync(tocPath)) return null;
    try {
        const doc = TocYamlFileLoad(tocPath);
        const items = Array.isArray(doc?.items) ? doc.items : [];
        const idx = items.findIndex(it => {
            const href = it?.href || '';
            return href.split('/')[0] === folderName;
        });
        if (idx <= 0) return null;
        const prevHref = items[idx - 1]?.href || '';
        const prevName = prevHref.split('/')[0];
        return prevName || null;
    } catch {
        return null;
    }
}

module.exports = { ux_section_dragndrop };