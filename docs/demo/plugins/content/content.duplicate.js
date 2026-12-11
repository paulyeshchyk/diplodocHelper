// @ts-nocheck
'use strict';
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const {
    duplicateLocalAssets,
    rollbackDuplicatedAssets,
    adaptFragmentWithRemap,
} = require('./figure.moveAssets');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @typedef {Object} ContentDuplicateOptions
 * @property {string} sourcePath
 * @property {string} rawContent
 * @property {Object} [ui]
 * @property {(sourcePath: string) => Promise<string | null>} [ui.pickTarget]
 * @property {(wasTargetOpen: boolean) => Promise<{label: string, id: string} | null>} [ui.pickInsertMode]
 * @property {(targetPath: string) => boolean} [ui.isDocumentAlreadyOpen]
 * @property {(targetPath: string, text: string, insertMode: string, wasTargetOpen: boolean) => Promise<{ok: boolean}>} [ui.applyTargetEdits]
 * @property {(doc: any) => Promise<boolean>} [ui.saveDocument]
 * @property {string} [uiMode]
 */

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const callbacks = options.ui || {};

    const sourcePath = options.sourcePath;
    const rawContent = options.rawContent || '';

    if (!sourcePath) throw new Error('content.duplicate: sourcePath is required');
    if (!rawContent.trim()) {
        throw new Error(translate(nls_ts.plugin.content.duplicate.error.emptySelection));
    }

    // 1. Выбор цели
    if (typeof callbacks.pickTarget !== 'function') {
        throw new Error('content.duplicate: ui.pickTarget callback is required');
    }
    const targetPath = await callbacks.pickTarget(sourcePath);
    if (!targetPath) return { action: 'cancelled' };

    if (path.resolve(targetPath) === path.resolve(sourcePath)) {
        ui.warn(translate(nls_ts.plugin.content.duplicate.error.sameSourceAndTarget));
        return { action: 'cancelled' };
    }

    // 2. Режим вставки
    const wasTargetOpen = typeof callbacks.isDocumentAlreadyOpen === 'function'
        ? callbacks.isDocumentAlreadyOpen(targetPath)
        : false;

    let insertMode = { label: 'В конец файла', id: 'end' };
    if (wasTargetOpen && typeof callbacks.pickInsertMode === 'function') {
        const picked = await callbacks.pickInsertMode(wasTargetOpen);
        if (!picked) return { action: 'cancelled' };
        insertMode = picked;
    }

    // 3. Дублирование ассетов
    const dupResult = await duplicateLocalAssets(rawContent, sourcePath, targetPath);

    if (dupResult.warnings.length) {
        ui.warn(dupResult.warnings.join('\n'));
    }

    // 4. Адаптация фрагмента
    const { content: adapted, adaptedCount } = adaptFragmentWithRemap(
        rawContent,
        sourcePath,
        targetPath,
        dupResult.pathRemap,
    );

    // 5. Вставка в target
    if (typeof callbacks.applyTargetEdits !== 'function') {
        await rollbackDuplicatedAssets(dupResult);
        throw new Error('content.duplicate: ui.applyTargetEdits callback is required');
    }

    const targetResult = await callbacks.applyTargetEdits(
        targetPath,
        adapted,
        insertMode.id,
        wasTargetOpen,
    );

    if (!targetResult.ok) {
        await rollbackDuplicatedAssets(dupResult);
        throw new Error(translate(nls_ts.plugin.content.duplicate.error.targetEditFailed));
    }

    // 6. Сохранение
    if (typeof callbacks.saveDocument === 'function') {
        await callbacks.saveDocument('target');
    }

    const summary = {
        action: 'duplicated',
        adaptedCount,
        copiedAssets: dupResult.copied.length,
    };

    ui.info(
        translate(nls_ts.plugin.content.duplicate.info.success, adaptedCount, dupResult.copied.length)
    );

    return summary;
}

module.exports = { run };