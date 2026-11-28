// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection } = require('../utils/path.directory.js');
const { parse, stringify } = require('../utils/frontmatter.utils.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

/**
 * @param {string} input
 */
function parseContexts(input) {
    if (!input || typeof input !== 'string') return [];
    return input
        .split(/[\s,]+/)
        .map(s => s.trim())
        .filter(s => s.length > 0);
}

/**
 * @param {string[]} currentContexts
 */
async function promptNewContext(currentContexts) {
    const vscode = require('vscode');
    const input = await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.context.update.new.prompt),
        placeHolder: translate(nls_ts.plugin.context.update.new.placeholder),
        validateInput: v =>
            parseContexts(v).length === 0 ? translate(nls_ts.plugin.context.update.new.error.empty) : null,
    });
    return input ? parseContexts(input) : [];
}

/**
 * @param {string[]} currentContexts
 */
async function promptContextAction(currentContexts) {
    const vscode = require('vscode');
    const options = [
        {
            label: translate(nls_ts.plugin.context.update.new.addnewcontext),
            action: 'add',
        },
        ...currentContexts.map(ctx => ({
            label: ctx,
            action: 'edit',
            value: ctx,
        })),
    ];
    return await vscode.window.showQuickPick(options, {
        placeHolder: translate(nls_ts.plugin.context.update.new.actionplaceholder),
    });
}

async function promptAddContext() {
    const vscode = require('vscode');
    const input = await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.context.update.new.add.inputprompt),
        placeHolder: translate(nls_ts.plugin.context.update.new.add.inputplaceholder),
    });
    return input ? parseContexts(input) : [];
}

/**
 * @param {string} oldValue
 */
async function promptEditContext(oldValue) {
    const vscode = require('vscode');
    const newInput = await vscode.window.showInputBox({
        prompt: translate(nls_ts.plugin.context.update.change.inputprompt, oldValue),
        value: oldValue,
        validateInput: v =>
            parseContexts(v).length === 0
                ? translate(nls_ts.plugin.context.update.change.error.validation)
                : null,
    });
    return newInput !== undefined ? parseContexts(newInput) : null;
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('context.update: uri is required');
    }

    const sectionPath = uri.fsPath;
    if (!isDiplodocSection(sectionPath)) {
        ui.warn(translate(nls_ts.plugin.context.update.error.incorrectSection));
        return;
    }

    const indexMdPath = path.join(sectionPath, 'index.md');
    let currentContexts = [];
    if (fs.existsSync(indexMdPath)) {
        const content = fs.readFileSync(indexMdPath, 'utf8');
        const { data } = parse(content);
        currentContexts = parseContexts(data.context || '');
    }

    let finalContexts = [...currentContexts];

    if (currentContexts.length === 0) {
        finalContexts = await promptNewContext(currentContexts);
        if (finalContexts.length === 0) return;
    } else {
        const selected = await promptContextAction(currentContexts);
        if (!selected) return;

        if (selected.action === 'add') {
            const newOnes = await promptAddContext();
            for (const item of newOnes) {
                if (!finalContexts.includes(item)) {
                    finalContexts.push(item);
                }
            }
        } else {
            const oldValue = selected.value;
            if (!oldValue) return;
            const newParsed = await promptEditContext(oldValue);
            if (newParsed === null) return;
            finalContexts = finalContexts.filter(c => c !== oldValue);
            for (const item of newParsed) {
                if (!finalContexts.includes(item)) {
                    finalContexts.push(item);
                }
            }
        }
    }

    if (finalContexts.length === 0) return;

    const finalString = finalContexts.join(', ');

    try {
        let content = fs.readFileSync(indexMdPath, 'utf8');
        const { data, content: body } = parse(content);
        data.context = finalString;
        const updatedContent = stringify(data, body);
        fs.writeFileSync(indexMdPath, updatedContent, 'utf8');
        ui.info(translate(nls_ts.plugin.context.update.info.success, finalString));
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(translate(nls_ts.plugin.context.update.error.critical, msg));
    }
}

module.exports = { run };