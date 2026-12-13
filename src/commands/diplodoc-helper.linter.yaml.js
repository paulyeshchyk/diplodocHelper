// src/commands/diplodoc-helper.linter.yaml.js
'use strict';

const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const { linterYamlModule } = require('../plugins/linter/linter.yaml.module.ts');
const { validateYamlFiles } = require('../plugins/linter/linter.yaml.js');

/**
 * @type {vscode.DiagnosticCollection | null}
 */
let diagnosticCollection = null;
function getCollection() {
    if (!diagnosticCollection) {
        diagnosticCollection = vscode.languages.createDiagnosticCollection('yaml-validator');
    }
    return diagnosticCollection;
}

/**
 * @param {{ fsPath: fs.PathLike; }} uri
 * @returns {string | null}
 */
function resolveRootDir(uri) {
    if (uri && uri.fsPath) {
        const st = fs.statSync(uri.fsPath);
        // @ts-ignore
        return st.isDirectory() ? uri.fsPath : path.dirname(uri.fsPath);
    }
    const ws = vscode.workspace.workspaceFolders;
    if (!ws || ws.length === 0) return null;
    return ws[0].uri.fsPath;
}

/**
 * @param {{ fsPath: fs.PathLike; }} uri
 * @param {Record<string, unknown>} opts
 */
async function runAndPublish(uri, opts) {
    /** @type {string | null} */
    const rootDir = resolveRootDir(uri);
    if (!rootDir) {
        vscode.window.showErrorMessage('Не удалось определить корень проекта.');
        return;
    }

    // 1. CLI-модуль: нормализация + список в исключении
    try {
        const impl = await linterYamlModule.load();
        await impl.run({ rootDir, uiMode: 'vscode', ...opts });
    } catch (err) {
        // YamlValidationError → показываем в Problems ниже; UI-сообщение тоже
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.length > 500) {
            vscode.window.showErrorMessage('Найдены невалидные YAML-файлы. Подробности — в панели «Проблемы».');
        } else {
            vscode.window.showErrorMessage(msg);
        }
    }

    // 2. Публикуем diagnostics (после fix состояние актуально)
    const result = validateYamlFiles(rootDir, {
        fix: false,
        // @ts-ignore
        extensions: opts.extensions,
    });
    const collection = getCollection();
    collection.clear();

    const byFile = new Map();
    for (const issue of result.issues) {
        if (!byFile.has(issue.filePath)) byFile.set(issue.filePath, []);
        byFile.get(issue.filePath).push(issue);
    }

    for (const [filePath, issues] of byFile) {
        const uriFile = vscode.Uri.file(filePath);
        const diagnostics = issues.map((/** @type {{ severity: string; details: any; reason: any; }} */ issue) => {
            // Открываем файл в редакторе, курсор в начало — ставим на 0:0
            const range = new vscode.Range(
                new vscode.Position(0, 0),
                new vscode.Position(0, 1),
            );
            const sev = issue.severity === 'warning'
                ? vscode.DiagnosticSeverity.Warning
                : vscode.DiagnosticSeverity.Error;
            const msg = issue.details
                ? `${issue.reason}\n${issue.details}`
                : issue.reason;
            const d = new vscode.Diagnostic(range, msg, sev);
            d.source = 'yaml-validator';
            return d;
        });
        collection.set(uriFile, diagnostics);
    }

    if (result.issues.length > 0) {
        vscode.commands.executeCommand('workbench.action.problems.focus');
    }
}

/**
 * @param {{ fsPath: fs.PathLike; }} uri
 */
async function ux_linter_yaml(uri) {
    await runAndPublish(uri, { fix: false });
}

/**
 * @param {{ fsPath: fs.PathLike; }} uri
 */
async function ux_fix_yaml(uri) {
    await runAndPublish(uri, { fix: true });
}

module.exports = { ux_linter_yaml, ux_fix_yaml };