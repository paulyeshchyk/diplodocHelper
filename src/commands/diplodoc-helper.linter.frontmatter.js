// src/commands/diplodoc-helper.linter.frontmatter.js

const vscode = require('vscode');

/** @type {import('../plugins/decorators/FrontmatterFormatDecorator').FrontmatterFormatDecorator | null} */
let decorator = null;

/**
 * @param {import('../plugins/decorators/FrontmatterFormatDecorator').FrontmatterFormatDecorator} instance
 */
function setDecorator(instance) {
  decorator = instance;
}

/**
 * Команда `diplodoc-helper.linter.frontmatter`.
 *
 * При вызове из палитры аргументов нет — сканируем воркспейс.
 * При вызове из контекстного меню/проводника приходит URI —
 * линтим только этот файл.
 *
 * @param {vscode.Uri | undefined} uri
 * @returns {Promise<void>}
 */
async function ux_frontmatter_lint(uri) {
  if (!decorator) {
    vscode.window.showErrorMessage(
      'Markdown Scanner: декоратор не инициализирован.',
    );
    return;
  }

  if (uri instanceof vscode.Uri) {
    await decorator.scanUri(uri);
  } else {
    await decorator.scanWorkspace();
  }
}

module.exports = { ux_frontmatter_lint, setDecorator };