// @ts-nocheck
// src/commands/diplodoc-helper.linter.section-index.js
'use strict';

const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { linterSectionIndexModule } = require('../plugins/linter/linter.section-index.module.ts');
const { lintSectionIndex } = require('../plugins/linter/linter.section-index.js');

let diagnosticCollection = null;
function getDiagnosticCollection() {
  if (!diagnosticCollection) {
    diagnosticCollection = vscode.languages.createDiagnosticCollection('sectionIndex');
  }
  return diagnosticCollection;
}

function resolveRootDir(uri) {
  if (uri && uri.fsPath) {
    const stats = fs.statSync(uri.fsPath);
    return stats.isDirectory() ? uri.fsPath : path.dirname(uri.fsPath);
  }
  const ws = vscode.workspace.workspaceFolders;
  if (!ws || ws.length === 0) return null;
  return ws[0].uri.fsPath;
}

async function runAndPublish(uri, opts) {
  const rootDir = resolveRootDir(uri);
  if (!rootDir) {
    vscode.window.showErrorMessage('Не удалось определить корень проекта.');
    return;
  }

  // 1) CLI-модуль: сообщения + логика (единый источник правды)
  try {
    const impl = await linterSectionIndexModule.load();
    await impl.run({ rootDir, uiMode: 'vscode', ...opts });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Ошибка линтера sectionIndex: ${msg}`);
    return;
  }

  // 2) Публикуем диагностики (повторный вызов — дёшево и детерминированно)
  const result = lintSectionIndex(rootDir, { fix: false, types: opts.types });
  if (!result.success) {
    getDiagnosticCollection().clear();
    return;
  }

  const collection = getDiagnosticCollection();
  collection.clear();

  const byFile = new Map();
  for (const issue of result.issues) {
    if (!byFile.has(issue.filePath)) byFile.set(issue.filePath, []);
    byFile.get(issue.filePath).push(issue);
  }

  for (const [filePath, issues] of byFile) {
    const uriFile = vscode.Uri.file(filePath);
    const diagnostics = issues.map(issue => {
      const start = new vscode.Position(issue.line, issue.character);
      const endChar = issue.endCharacter != null
        ? Math.max(issue.endCharacter, issue.character + 1)
        : issue.character + 1;
      const end = new vscode.Position(issue.line, endChar);
      const severity =
        issue.severity === 'error'
          ? vscode.DiagnosticSeverity.Error
          : vscode.DiagnosticSeverity.Warning;
      const diag = new vscode.Diagnostic(new vscode.Range(start, end), issue.message, severity);
      diag.source = 'section-index-linter';
      return diag;
    });
    collection.set(uriFile, diagnostics);
  }

  if (result.totalIssues > 0) {
    vscode.commands.executeCommand('workbench.action.problems.focus');
  }
}

async function ux_linter_section_index(uri) {
  await runAndPublish(uri, { fix: false });
}

async function ux_fix_section_index(uri) {
  await runAndPublish(uri, { fix: true });
}

module.exports = { ux_linter_section_index, ux_fix_section_index };