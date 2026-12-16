// src/plugins/decorators/FrontmatterLinter.js

'use strict';
const vscode = require('vscode');

/**
 * @param {string} severity
 * @returns {number} vscode.DiagnosticSeverity value
 */
function getSeverity(severity) {
  // Вычисляем на момент вызова, а не при загрузке модуля:
  // так тесты, импортирующие extension.js, не требуют полного мока vscode.
  const map = {
    error: vscode.DiagnosticSeverity.Error,
    warning: vscode.DiagnosticSeverity.Warning,
    information: vscode.DiagnosticSeverity.Information,
    hint: vscode.DiagnosticSeverity.Hint,
  };
  // @ts-ignore
  return map[severity] ?? vscode.DiagnosticSeverity.Warning;
}

const DIAGNOSTIC_SOURCE = 'Frontmatter';

/**
 * Converts scanner errors into VS Code diagnostics.
 *
 * Works with both open `vscode.TextDocument`s and raw
 * text snapshots read from disk.
 */
class FrontmatterLinter {
  /**
   * @param {import('./FrontmatterScanner').FrontmatterScanner} scanner
   */
  constructor(scanner) {
    this.scanner = scanner;
  }

  /**
   * Lints an open document.
   * @param {vscode.TextDocument} document
   * @returns {vscode.Diagnostic[]}
   */
  lint(document) {
    const errors = this.scanner.scan(document.getText());
    return errors.map(error => {
      const range = new vscode.Range(
        document.positionAt(error.start),
        document.positionAt(error.end),
      );
      return this.toDiagnostic(range, error);
    });
  }

  /**
   * Lints a raw text snapshot (file read from disk).
   * @param {string} text
   * @returns {vscode.Diagnostic[]}
   */
  lintText(text) {
    const errors = this.scanner.scan(text);
    return errors.map(error => {
      const range = new vscode.Range(
        offsetToPosition(text, error.start),
        offsetToPosition(text, error.end),
      );
      return this.toDiagnostic(range, error);
    });
  }

  /**
   * Lints files on disk without opening them in the editor.
   * @param {vscode.Uri[]} uris
   * @param {Object} [options]
   * @param {() => boolean} [options.isCancelled]
   * @param {(done: number, total: number) => void} [options.onProgress]
   * @returns {Promise<Map<vscode.Uri, vscode.Diagnostic[]>>}
   */
  async lintFiles(uris, options = {}) {
    const { isCancelled = () => false, onProgress } = options;
    const results = new Map();
    let done = 0;

    for (const uri of uris) {
      if (isCancelled()) break;

      try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const text = new TextDecoder('utf-8').decode(bytes);
        results.set(uri, this.lintText(text));
      } catch (error) {
        console.error(`FrontmatterLinter: failed to read ${uri.fsPath}:`, error);
        results.set(uri, []);
      }

      done++;
      onProgress?.(done, uris.length);
    }

    return results;
  }

  /**
   * @param {vscode.Range} range
   * @param {{message: string, severity: string, code: string}} error
   * @returns {vscode.Diagnostic}
   */
  toDiagnostic(range, error) {
    const diagnostic = new vscode.Diagnostic(
      range,
      error.message,
      getSeverity(error.severity),
    );
    diagnostic.code = error.code;
    diagnostic.source = DIAGNOSTIC_SOURCE;
    return diagnostic;
  }
}

/**
 * Converts a character offset into a `vscode.Position`.
 * @param {string} text
 * @param {number} offset
 * @returns {vscode.Position}
 */
function offsetToPosition(text, offset) {
  const clamped = Math.max(0, Math.min(offset, text.length));
  const before = text.slice(0, clamped);
  const lines = before.split(/\r\n|\r|\n/);
  return new vscode.Position(lines.length - 1, lines[lines.length - 1].length);
}

module.exports = { FrontmatterLinter };