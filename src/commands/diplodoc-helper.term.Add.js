// @ts-nocheck
// src/commands/diplodoc-helper.term.Add.js
'use strict';
const vscode = require('vscode');
const { nls_ts, translate } = require('../nls_ts.js');
const { QuickPick_Build_DictionaryItems } = require('../plugins/utils/quickpick/QuickPick_Build_DictionaryItems.ts');
const { QuickPick_Pick_From_List } = require('../plugins/utils/quickpick/QuickPick_Pick_From_List.ts');
const { TERM_WORD_RE } = require('../plugins/terms/term.markup.js');
const { run: termAddRun } = require('../plugins/terms/term.add.js');

/**
 * @param {vscode.TextDocument} document
 * @param {vscode.Position} position
 */
function getTermWordRange(document, position) {
    return document.getWordRangeAtPosition(position, TERM_WORD_RE);
}

/**
 * @param {{ mode: string; }} argument
 */
async function ux_term_add(argument) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.term.add.error.noEditor));
        return;
    }
    if (!['markdown', 'yaml'].includes(editor.document.languageId)) {
        vscode.window.showErrorMessage(translate(nls_ts.plugin.term.add.error.notMarkdown));
        return;
    }

    const doc = editor.document;
    const selection = editor.selection;
    const wordRange = getTermWordRange(doc, selection.active);

    try {
        await termAddRun({
            filePath: doc.uri.fsPath,
            text: doc.getText(),
            cursorOffset: doc.offsetAt(selection.active),
            selectionStart: selection.isEmpty ? undefined : doc.offsetAt(selection.start),
            selectionEnd: selection.isEmpty ? undefined : doc.offsetAt(selection.end),
            wordStart: wordRange ? doc.offsetAt(wordRange.start) : undefined,
            wordEnd: wordRange ? doc.offsetAt(wordRange.end) : undefined,
            languageId: doc.languageId,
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

                pickTerm: async ({ entries, target }) =>
                    QuickPick_Pick_From_List.pick({
                        placeholder: translate(nls_ts.plugin.term.add.pick.placeholder, target.lookup),
                        initialValue: target.lookup,
                        computeItems: query =>
                            QuickPick_Build_DictionaryItems.build({
                                entries,
                                query,
                                alreadyWrapped: target.alreadyWrapped,
                                removeMarkupLabel: translate(nls_ts.plugin.term.add.pick.removeMarkup),
                                createLabel: q => translate(nls_ts.plugin.term.add.pick.createNew, q),
                            }),
                    }),

                inputDefinition: async term =>
                    vscode.window.showInputBox({
                        prompt: translate(nls_ts.plugin.term.add.definition.prompt, term),
                        placeHolder: translate(nls_ts.plugin.term.add.definition.placeholder),
                        validateInput: v =>
                            !v || v.trim().length === 0
                                ? translate(nls_ts.plugin.term.add.definition.error.empty)
                                : null,
                    }),

                inputCategory: async () =>
                    vscode.window.showInputBox({
                        prompt: translate(nls_ts.plugin.term.add.category.prompt),
                        placeHolder: translate(nls_ts.plugin.term.add.category.placeholder),
                    }),
            },
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(msg);
    }
}

/**
 * @param {string} definition
 */
async function ux_term_show_full(definition) {
    vscode.window.showInformationMessage(definition);
}

module.exports = { ux_term_add, ux_term_show_full };