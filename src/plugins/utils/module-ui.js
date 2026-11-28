'use strict';

/**
 * UI-порт для ModuleDef: сообщения без прямого vscode в бизнес-логике.
 *
 * @typedef {'console' | 'vscode' | 'both'} ModuleUiMode
 * @typedef {{ info: (message: string) => void, warn: (message: string) => void }} ModuleUi
 */

/**
 * @param {ModuleUiMode} [mode='console']
 * @param {Partial<ModuleUi>} [overrides]
 * @returns {ModuleUi}
 */
function createModuleUi(mode, overrides) {
    const effectiveMode = mode || 'console';
    const ov = overrides || {};

    const toConsole = effectiveMode === 'console' || effectiveMode === 'both';
    const toVscode = effectiveMode === 'vscode' || effectiveMode === 'both';

    /** @type {null | typeof import('vscode')} */
    let vscodeApi = null;
    if (toVscode) {
        try {
            // Только при явном vscode/both. В чистом Node сюда не заходим, если mode=console.
            vscodeApi = require('vscode');
        } catch {
            // Нет extension host — откатываемся на console, чтобы CLI не падал на require.
            vscodeApi = null;
        }
    }

    return {
        info(message) {
            if (typeof ov.info === 'function') {
                ov.info(message);
                return;
            }
            if (toConsole || !vscodeApi) {
                console.log(message);
            }
            if (vscodeApi && toVscode) {
                vscodeApi.window.showInformationMessage(message);
            }
        },
        warn(message) {
            if (typeof ov.warn === 'function') {
                ov.warn(message);
                return;
            }
            if (toConsole || !vscodeApi) {
                console.warn(message);
            }
            if (vscodeApi && toVscode) {
                vscodeApi.window.showWarningMessage(message);
            }
        },
    };
}

/**
 * ui из opts: либо готовый объект, либо mode.
 * @param {Record<string, unknown>} [opts]
 * @returns {ModuleUi}
 */
function resolveModuleUi(opts) {
    const o = opts || {};
    if (o.ui && typeof o.ui === 'object') {
        return createModuleUi('console', /** @type {Partial<ModuleUi>} */(o.ui));
    }
    const mode = /** @type {ModuleUiMode|undefined} */ (o.uiMode);
    return createModuleUi(mode || 'console');
}

module.exports = {
    createModuleUi,
    resolveModuleUi,
};