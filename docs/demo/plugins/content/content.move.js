// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { getLanguageRoot } = require('../utils/path.directory.js');
const { findFiles } = require('../../commands/diplodoc-helper.files');
const {
    commitMovedAssets,
    rollbackMovedAssets,
    moveFigureAssets,
    adaptFragmentWithRemap,
    computeInDocumentRemapEdits,
} = require('./figure.moveAssets');
const {
    validateFigureIntegrity,
    getFiguresFullyInside,
} = require('./figure.validate');
const { resolveModuleUi } = require('../utils/module-ui.js');

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const callbacks = options.ui || {};

    const sourcePath = options.sourcePath;
    const fullText = options.fullText;
    const selectionStart = Number(options.selectionStart || 0);
    const selectionEnd = Number(options.selectionEnd || 0);
    const rawContent = options.rawContent || '';

    if (!sourcePath) throw new Error('content.move: sourcePath is required');
    if (selectionEnd <= selectionStart) {
        throw new Error('content.move: empty selection');
    }
    if (!rawContent.trim()) {
        throw new Error('content.move: empty content');
    }

    // 1. Валидация figure-целостности
    const integrity = validateFigureIntegrity(fullText, selectionStart, selectionEnd);
    if (!integrity.ok) {
        throw new Error(integrity.reason);
    }

    // 2. Выбор цели (UI-колбэк)
    if (typeof callbacks.pickTarget !== 'function') {
        throw new Error('content.move: ui.pickTarget callback is required');
    }
    const targetPath = await callbacks.pickTarget(sourcePath);
    if (!targetPath) return { action: 'cancelled' };

    if (path.resolve(targetPath) === path.resolve(sourcePath)) {
        ui.warn('Источник и цель совпадают — операция отменена.');
        return { action: 'cancelled' };
    }

    // 3. Режим вставки
    const wasTargetOpen = typeof callbacks.isDocumentAlreadyOpen === 'function'
        ? callbacks.isDocumentAlreadyOpen(targetPath)
        : false;

    let insertMode = { label: 'В конец файла', id: 'end' };
    if (typeof callbacks.pickInsertMode === 'function') {
        const picked = await callbacks.pickInsertMode(wasTargetOpen);
        if (!picked) return { action: 'cancelled' };
        insertMode = picked;
    }

    // 4. Перенос ассетов
    const figures = getFiguresFullyInside(fullText, selectionStart, selectionEnd);
    const figureBodies = figures.map(f => f.body).join('\n');

    const assetResult = await moveFigureAssets(figureBodies, sourcePath, targetPath, {
        mode: 'copy',
    });

    if (assetResult.warnings.length) {
        ui.warn(assetResult.warnings.join('\n'));
    }

    // 5. Адаптация фрагмента
    const { content: adapted, adaptedCount } = adaptFragmentWithRemap(
        rawContent,
        sourcePath,
        targetPath,
        assetResult.pathRemap,
    );

    // 6. Правки для оставшихся ссылок в source (вне выделения)
    const sourceRemainingEdits = computeInDocumentRemapEdits(
        fullText,
        sourcePath,
        assetResult.pathRemap,
        selectionStart,
        selectionEnd,
    );

    // 7. Применяем правки к source (удаление выделения + remap)
    if (typeof callbacks.applySourceEdits !== 'function') {
        throw new Error('content.move: ui.applySourceEdits callback is required');
    }

    // Передаём все правки вместе с удалением выделения
    const allSourceEdits = [
        { start: selectionStart, end: selectionEnd, replacement: '' },
        ...sourceRemainingEdits,
    ];

    const sourceEdited = await callbacks.applySourceEdits(allSourceEdits);
    if (!sourceEdited) {
        await rollbackMovedAssets(assetResult);
        throw new Error('Не удалось обновить исходный файл.');
    }

    // 8. Применяем правки к target
    if (typeof callbacks.applyTargetEdits !== 'function') {
        // Откат source
        await rollbackMovedAssets(assetResult);
        throw new Error('content.move: ui.applyTargetEdits callback is required');
    }

    const targetResult = await callbacks.applyTargetEdits(
        targetPath,
        adapted,
        insertMode.id,
        wasTargetOpen,
    );

    if (!targetResult || !targetResult.ok) {
        await rollbackMovedAssets(assetResult);
        throw new Error('Не удалось вставить в целевой файл. Контент возвращён.');
    }

    // 9. Фиксируем перенос (удаляем исходники ассетов)
    await commitMovedAssets(assetResult);

    // 10. Сохраняем source
    if (typeof callbacks.saveDocument === 'function') {
        await callbacks.saveDocument('source');
    }

    const totalUpdatedDocs =
        assetResult.updatedRefFiles.length + (sourceRemainingEdits.length > 0 ? 1 : 0);

    return {
        action: 'moved',
        adaptedCount,
        movedAssets: assetResult.moved.length,
        updatedRefFiles: totalUpdatedDocs,
        targetDoc: targetResult.targetDoc,
    };
}

module.exports = { run };