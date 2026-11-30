// @ts-nocheck
'use strict';
const fs = require('fs');
const path = require('path');
const { nls_ts, translate } = require('../../nls_ts.js');
const { isDiplodocSection } = require('../utils/path.directory.js');
const { parse, stringify, remove } = require('../utils/frontmatter.utils.js');
const { resolveModuleUi } = require('../utils/module-ui.js');

function readContexts(indexMdPath) {
    try {
        const content = fs.readFileSync(indexMdPath, 'utf8');
        const { data } = parse(content);
        const current = data.context || '';
        return current
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
    } catch {
        return [];
    }
}

async function promptContextToDelete(contexts) {
    const vscode = require('vscode');
    if (contexts.length === 1) {
        return contexts[0];
    }
    return await vscode.window.showQuickPick(contexts, {
        placeHolder: translate(nls_ts.plugin.context.delete.dialog.placeholder),
    });
}

async function confirmDelete(toDelete) {
    const vscode = require('vscode');
    const confirm = await vscode.window.showWarningMessage(
        translate(nls_ts.plugin.context.delete.confirm.prompt, toDelete),
        { modal: true },
        translate(nls_ts.plugin.context.delete.confirm.button)
    );
    return confirm === translate(nls_ts.plugin.context.delete.confirm.button);
}

async function run(opts) {
    const options = opts || {};
    const ui = resolveModuleUi(options);
    const uri = options.uri;

    if (!uri || !uri.fsPath) {
        throw new Error('context.delete: uri is required');
    }

    const sectionPath = uri.fsPath;
    if (!isDiplodocSection(sectionPath)) {
        return;
    }

    const indexMdPath = path.join(sectionPath, 'index.md');
    if (!fs.existsSync(indexMdPath)) return;

    let contexts = readContexts(indexMdPath);
    if (contexts.length === 0) return;

    const toDelete = await promptContextToDelete(contexts);
    if (!toDelete) return;

    const confirmed = await confirmDelete(toDelete);
    if (!confirmed) return;

    try {
        let content = fs.readFileSync(indexMdPath, 'utf8');
        const { data, content: body } = parse(content);
        const remaining = contexts.filter(c => c !== toDelete);
        if (remaining.length === 0) {
            content = remove(content, 'context');
        } else {
            data.context = remaining.join(', ');
            content = stringify(data, body);
        }
        fs.writeFileSync(indexMdPath, content, 'utf8');
        ui.info(translate(nls_ts.plugin.context.delete.info.success, toDelete));
    } catch (err) {
        const msg = err instanceof Error ? err.message : `${err}`;
        throw new Error(translate(nls_ts.plugin.context.delete.error.critical, msg));
    }
}

module.exports = { run };