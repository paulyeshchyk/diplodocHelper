// @ts-nocheck
'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { QuickPick_Build_DictionaryItems } = require('../plugins/utils/quickpick/QuickPick_Build_DictionaryItems.ts');
const { QuickPick_Pick_From_List } = require('../plugins/utils/quickpick/QuickPick_Pick_From_List.ts');
const {
    buildAbbrMarkup,
    unwrapAbbrMarkup,
    ABBR_WORD_RE,
} = require('../plugins/abbrs/abbr.markup.js');
const { run: abbrAddRun } = require('../plugins/abbrs/abbr.add.js');

/**
 * @param {vscode.TextDocument} document
 * @param {vscode.Position} position
 */
function getAbbrWordRange(document, position) {
    return document.getWordRangeAtPosition(position, ABBR_WORD_RE);
}

/**
 * legacy-экспорт: обёртка диапазона в <abbr>
 * @param {{ document: { getText: (arg0: any) => string; }; edit: (arg0: (eb: any) => any) => any; }} editor
 * @param {any} range
 * @param {string} visibleText
 * @param {string | undefined} lookupAbbr
 */
async function wrapInAbbr(editor, range, visibleText, lookupAbbr) {
    const finalText = buildAbbrMarkup(visibleText, lookupAbbr);
    if (!finalText) return;
    if (editor.document.getText(range).trim() === finalText) return;
    await editor.edit(eb => eb.replace(range, finalText));
}

/**
 * legacy-экспорт: снятие разметки <abbr>
 * @param {{ document: { getText: (arg0: any) => string; }; edit: (arg0: (eb: any) => any) => any; }} editor
 * @param {any} range
 */
async function unwrapAbbr(editor, range) {
    const inner = unwrapAbbrMarkup(editor.document.getText(range));
    if (inner === null) return;
    await editor.edit(eb => eb.replace(range, inner));
}

/**
 * @param {{ mode: string; }} argument
 */
async function ux_abbr_add(argument) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.abbr.add.error.noEditor));
        return;
    }
    if (!['markdown', 'yaml'].includes(editor.document.languageId)) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.abbr.add.error.notMarkdown));
        return;
    }

    const doc = editor.document;
    const selection = editor.selection;
    const wordRange = getAbbrWordRange(doc, selection.active);

    try {
        await abbrAddRun({
            filePath: doc.uri.fsPath,
            text: doc.getText(),
            cursorOffset: doc.offsetAt(selection.active),
            selectionStart: selection.isEmpty ? undefined : doc.offsetAt(selection.start),
            selectionEnd: selection.isEmpty ? undefined : doc.offsetAt(selection.end),
            wordStart: wordRange ? doc.offsetAt(wordRange.start) : undefined,
            wordEnd: wordRange ? doc.offsetAt(wordRange.end) : undefined,
            mode: argument && argument.mode === 'create' ? 'create' : undefined,
            uiMode: 'vscode',

            applyEdits: async edits => {
                return await editor.edit(eb => {
                    for (const e of edits) {
                        eb.replace(
                            new vscode.Range(doc.positionAt(e.start), doc.positionAt(e.end)),
                            e.replacement
                        );
                    }
                });
            },

            ui: {
                saveDocument: async () => (doc.isDirty ? await doc.save() : true),

                pickAbbr: async ({ entries, target }) =>
                    QuickPick_Pick_From_List.pick({
                        placeholder: translate(nls_ts.plugin.abbr.add.pick.placeholder, target.lookup),
                        initialValue: target.lookup,
                        computeItems: query =>
                            QuickPick_Build_DictionaryItems.build({
                                entries,
                                query,
                                alreadyWrapped: target.alreadyWrapped,
                                removeMarkupLabel: translate(nls_ts.plugin.abbr.add.pick.removeMarkup),
                                createLabel: q => translate(nls_ts.plugin.abbr.add.pick.createNew, q),
                            }),
                    }),

                inputFull: async term =>
                    vscode.window.showInputBox({
                        prompt: translate(nls_ts.plugin.abbr.add.full.prompt, term),
                        placeHolder: translate(nls_ts.plugin.abbr.add.full.placeholder),
                        validateInput: v =>
                            !v || v.trim().length === 0
                                ? translate(nls_ts.plugin.abbr.add.full.error.empty)
                                : null,
                    }),

                inputCategory: async () =>
                    vscode.window.showInputBox({
                        prompt: translate(nls_ts.plugin.abbr.add.category.prompt),
                        placeHolder: translate(nls_ts.plugin.abbr.add.category.placeholder),
                    }),
            },
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

/**
 * @param {string} full
 */
async function ux_abbr_show_full(full) {
    vscode.window.showInformationMessage(full);
}

module.exports = { ux_abbr_add, ux_abbr_show_full, wrapInAbbr, unwrapAbbr };