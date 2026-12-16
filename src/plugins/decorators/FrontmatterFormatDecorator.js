// src/plugins/decorators/FrontmatterFormatDecorator.js

'use strict';

const vscode = require('vscode');
const { FrontmatterScanner } = require('./FrontmatterScanner.js');
const { DEFAULT_FRONTMATTER_CONFIG } = require('./DEFAULT_FRONTMATTER_CONFIG.js');
const { FrontmatterLinter } = require('./FrontmatterLinter.js');

const IGNORE_GLOB = '**/{node_modules,.git}/**';

class FrontmatterFormatDecorator {
  /**
   * @param {FrontmatterConfig} [config]
   */
  constructor(config = DEFAULT_FRONTMATTER_CONFIG) {
    this.scanner = new FrontmatterScanner(config);
    this.linter = new FrontmatterLinter(this.scanner);
    this.disposed = false;

    this.diagnostics = vscode.languages.createDiagnosticCollection(
      'markdown-format',
    );

    this.disposables = [
      vscode.workspace.onDidOpenTextDocument(
        document => this.update(document),
      ),
      vscode.workspace.onDidChangeTextDocument(
        event => this.update(event.document),
      ),
      vscode.workspace.onDidCloseTextDocument(
        document => this.diagnostics.delete(document.uri),
      ),
    ];

    for (const document of vscode.workspace.textDocuments) {
      this.update(document);
    }
  }

  /**
   * Live update for an open document.
   * @param {vscode.TextDocument} document
   * @returns {void}
   */
  update(document) {
    if (this.disposed) return;
    if (document.languageId !== 'markdown') return;

    const diagnostics = this.linter.lint(document);
    this.diagnostics.set(document.uri, diagnostics);
  }

  /**
   * Lints a single entry identified by URI.
   *
   * The URI may point to a file or to a directory.
   *  - file: its diagnostics are updated in place;
   *  - directory: all `.md` files under it are scanned.
   *
   * @param {vscode.Uri} uri
   * @returns {Promise<{ ok: boolean; issues: number }>}
   */
  async scanUri(uri) {
    if (this.disposed) {
      return { ok: false, issues: 0 };
    }

    let stat;
    try {
      stat = await vscode.workspace.fs.stat(uri);
    } catch (error) {
      console.error(
        `[Frontmatter] не удалось получить stat для ${uri.fsPath}:`,
        error,
      );
      return { ok: false, issues: 0 };
    }

    // stat.type is a bitmask (File=1, Directory=2, SymbolicLink=64, ...).
    if (stat.type & vscode.FileType.Directory) {
      return this.scanFolder(uri);
    }

    if (!(stat.type & vscode.FileType.File)) {
      // Neither a regular file nor a directory (e.g. broken symlink, device node).
      console.warn(`[Frontmatter] пропуск ${uri.fsPath}: не файл и не папка`);
      return { ok: false, issues: 0 };
    }

    return this._scanFile(uri);
  }

  /**
   * Lints one file. Uses the in-memory buffer if the file is open.
   *
   * @param {vscode.Uri} uri
   * @returns {Promise<{ ok: boolean; issues: number }>}
   */
  async _scanFile(uri) {
    if (this.disposed) {
      return { ok: false, issues: 0 };
    }

    const openDoc = vscode.workspace.textDocuments.find(
      document => document.uri.toString() === uri.toString(),
    );

    try {
      const diagnostics = openDoc
        ? this.linter.lint(openDoc)
        : this.linter.lintText(decodeText(await vscode.workspace.fs.readFile(uri)));

      if (this.disposed) {
        return { ok: false, issues: 0 };
      }

      this.diagnostics.set(uri, diagnostics);
      return { ok: true, issues: diagnostics.length };
    } catch (error) {
      console.error(`[Frontmatter] не удалось обработать ${uri.fsPath}:`, error);
      return { ok: false, issues: 0 };
    }
  }

  /**
   * Scans all Markdown files under the given folder.
   *
   * Unlike `scanWorkspace`, this does NOT clear the whole diagnostic
   * collection — only entries inside the folder are overwritten.
   *
   * @param {vscode.Uri} folderUri
   * @returns {Promise<{ ok: boolean; issues: number }>}
   */
  async scanFolder(folderUri) {
    if (this.disposed) {
      return { ok: false, issues: 0 };
    }

    const pattern = new vscode.RelativePattern(folderUri, '**/*.md');
    const files = await vscode.workspace.findFiles(pattern, IGNORE_GLOB);

    if (files.length === 0) {
      vscode.window.showInformationMessage(
        `Markdown Scanner: в папке ${folderUri.fsPath} md-файлов не найдено.`,
      );
      return { ok: true, issues: 0 };
    }

    const { scanned, issues, failed } = await this._scanFileList(files);

    const failedPart = failed > 0 ? `, ошибок чтения: ${failed}` : '';
    vscode.window.showInformationMessage(
      `Markdown Scanner: проверено ${scanned} из ${files.length} файлов${failedPart}. ` +
      `Найдено проблем: ${issues}.`,
    );

    return { ok: true, issues };
  }

  /**
   * Scans all Markdown files in the workspace.
   * @returns {Promise<void>}
   */
  async scanWorkspace() {
    const files = await vscode.workspace.findFiles(
      '**/*.md',
      IGNORE_GLOB,
    );

    if (files.length === 0) {
      vscode.window.showInformationMessage(
        'Markdown Scanner: Markdown-файлы не найдены.',
      );
      return;
    }

    if (this.disposed) return;

    this.diagnostics.clear();

    const { scanned, issues, failed } = await this._scanFileList(files);

    const failedPart = failed > 0 ? `, ошибок чтения: ${failed}` : '';
    vscode.window.showInformationMessage(
      `Markdown Scanner: проверено ${scanned} из ${files.length} файлов${failedPart}. ` +
      `Найдено проблем: ${issues}.`,
    );

    await vscode.commands.executeCommand('workbench.actions.view.problems');
  }

  /**
   * Iterates a file list with progress reporting.
   * Returns aggregate counters. Does not touch the diagnostic collection itself
   * beyond calling `_scanFile` for each URI.
   *
   * @param {vscode.Uri[]} files
   * @returns {Promise<{ scanned: number; issues: number; failed: number }>}
   */
  async _scanFileList(files) {
    let scanned = 0;
    let issues = 0;
    let failed = 0;

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'Markdown Scanner',
        cancellable: false,
      },
      async progress => {
        progress.report({ message: `0 / ${files.length}` });

        for (let i = 0; i < files.length; i++) {
          const result = await this._scanFile(files[i]);

          if (result.ok) {
            scanned++;
            issues += result.issues;
          } else {
            failed++;
          }

          progress.report({
            message: `${i + 1} / ${files.length}`,
            increment: 100 / files.length,
          });
        }
      },
    );

    return { scanned, issues, failed };
  }

  /**
   * @returns {void}
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    this.diagnostics.dispose();
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    this.disposables = [];
  }
}

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function decodeText(bytes) {
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

module.exports = { FrontmatterFormatDecorator };