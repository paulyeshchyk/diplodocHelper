'use strict';
const vscode = require('vscode');
const { run: gostInsertRun, toPickerEntry } = require('../plugins/gosts/gost.insert.js');

/**
 * @param {string} langDir
 * @param {string} lang
 */
async function promptAndAddGost(langDir, lang, defaultCode = '') {
    const code = await vscode.window.showInputBox({
        prompt: 'Обозначение (напр. ГОСТ 11371-78)',
        value: defaultCode,
        ignoreFocusOut: true,
    });
    if (!code || !code.trim()) return null;

    const title = await vscode.window.showInputBox({
        prompt: 'Название (напр. Шайба)',
        ignoreFocusOut: true,
    });
    if (!title || !title.trim()) return null;

    const date = await vscode.window.showInputBox({ prompt: 'Дата введения', ignoreFocusOut: true });
    const status = await vscode.window.showInputBox({ prompt: 'Статус (Действующий, Заменён...)', ignoreFocusOut: true });
    const description = await vscode.window.showInputBox({ prompt: 'Дополнительная информация', ignoreFocusOut: true });

    return {
        code: code.trim(),
        title: title.trim(),
        date: date ? date.trim() : '',
        status: status ? status.trim() : '',
        description: description ? description.trim() : '',
    };
}

async function ux_gost_insert() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('Команда доступна только в редакторе.');
        return;
    }

    const docPath = editor.document.uri.fsPath;
    const selection = editor.selection;
    const selectedText = editor.document.getText(selection).trim();

    try {
        const result = await gostInsertRun({
            filePath: docPath,
            languageId: editor.document.languageId,
            selectedText,
            uiMode: 'vscode',
            ui: {
                pickGost: async ({ entries, selectedText: sel }) => {
                    const baseItems = entries;

                    const buildAddItem = (/** @type {string} */ query) => ({
                        label: `$(add) Добавить «${query || 'новый'}»`,
                        description: `Создать новую запись в справочнике ГОСТ «${query || 'новый'}»`,
                        detail: 'Нажмите Enter, чтобы заполнить форму',
                        alwaysShow: true,
                        isAdd: true,
                        query: query,
                    });

                    const computeItems = (/** @type {string} */ rawQuery) => {
                        const q = (rawQuery || '').trim();
                        if (!q) return baseItems.slice();
                        const qLower = q.toLowerCase();
                        const matched = baseItems.filter(it =>
                            it.label.toLowerCase().includes(qLower) ||
                            (it.description && it.description.toLowerCase().includes(qLower)) ||
                            (it.detail && it.detail.toLowerCase().includes(qLower))
                        );
                        const exactIdx = matched.findIndex(it => it.label.toLowerCase() === qLower);
                        if (exactIdx > 0) {
                            const [exact] = matched.splice(exactIdx, 1);
                            matched.unshift(exact);
                        }
                        if (matched.length === 0) return [buildAddItem(q)];
                        return matched;
                    };

                    const quickPick = vscode.window.createQuickPick();
                    quickPick.placeholder = 'Выберите ГОСТ или введите номер для добавления';
                    quickPick.matchOnDescription = true;
                    quickPick.matchOnDetail = true;
                    quickPick.items = computeItems(sel);
                    quickPick.onDidChangeValue(value => {
                        quickPick.items = computeItems(value);
                    });
                    if (sel) quickPick.value = sel;

                    let settled = false;
                    const pickResult = await new Promise(resolve => {
                        quickPick.onDidAccept(() => {
                            if (settled) return;
                            settled = true;
                            const picked = quickPick.selectedItems[0] || null;
                            const query = quickPick.value.trim();
                            quickPick.dispose();
                            resolve({ picked, query });
                        });
                        quickPick.onDidHide(() => {
                            if (settled) return;
                            settled = true;
                            quickPick.dispose();
                            resolve({ picked: null, query: '' });
                        });
                        quickPick.show();
                    });

                    return pickResult;
                },
                promptNewGost: async (defaults) =>
                    promptAndAddGost('', '', defaults?.code || ''),
            },
        });

        if (!result) return;

        await editor.edit(eb => {
            if (!selection.isEmpty) {
                eb.replace(selection, result.link);
            } else {
                eb.insert(selection.active, result.link);
            }
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

module.exports = { ux_gost_insert, promptAndAddGost };