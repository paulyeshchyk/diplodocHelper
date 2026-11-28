// @ts-nocheck

/**
 * UI-порт для ModuleDef: сообщения без прямого vscode в бизнес-логике.
 *
 * @typedef {'console' | 'vscode' | 'both'} ModuleUiMode
 * @typedef {{ info: (message: string) => void, warn: (message: string) => void, error: (message: string) => void }} ModuleUi
 */

'use strict';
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
    let vscodeApi = null;
    if (toVscode) {
        try {
            vscodeApi = require('vscode');
        } catch {
            vscodeApi = null;
        }
    }
    return {
        /**
         * @param {string} message
         */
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
        /**
         * @param {string} message
         */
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
        /**
         * @param {string} message
         */
        error(message) {
            if (typeof ov.error === 'function') {
                ov.error(message);
                return;
            }
            if (toConsole || !vscodeApi) {
                console.error(message);
            }
            if (vscodeApi && toVscode) {
                vscodeApi.window.showErrorMessage(message);
            }
        },
        /**
         * @param {string} text
         */
        async writeClipboard(text) {
            if (typeof ov.writeClipboard === 'function') {
                return ov.writeClipboard(text);
            }
            if (vscodeApi && toVscode) {
                await vscodeApi.env.clipboard.writeText(text);
                return;
            }
            if (toConsole) {
                console.log('[clipboard:write]', text);
            }
        },
        async readClipboard() {
            if (typeof ov.readClipboard === 'function') {
                return ov.readClipboard();
            }
            if (vscodeApi && toVscode) {
                return await vscodeApi.env.clipboard.readText();
            }
            return '';
        },
    };
}

function resolveModuleUi(opts) {
    const o = opts || {};
    if (o.ui && typeof o.ui === 'object') {
        return createModuleUi('console', o.ui);
    }
    const mode = o.uiMode;
    return createModuleUi(mode || 'console');
}

module.exports = {
    createModuleUi,
    resolveModuleUi,
};